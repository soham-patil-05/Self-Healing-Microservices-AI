import axios from 'axios';
import {
  SERVICE_NAMES,
  appendAuditLog,
  getDashboardSnapshot,
  getMetricHistoryWindow,
  pushEvent,
  store
} from '../../store.js';
import { getServiceLogs } from '../../monitor/logCollector.js';
import { restartContainer } from '../../monitor/dockerClient.js';
import { clearChaosForService, getChaosRecord } from '../../chaos/controller.js';
import scaleModule from '../../recovery/actions/scale.js';
import { broadcastDashboardSnapshot } from '../../api/websocket.js';

const SERVICE_PORTS = {
  'payment-service': 3001,
  'auth-service': 3002,
  'inventory-service': 3003,
  'notification-service': 3004
};

const READ_ONLY_TOOL_NAMES = [
  'get_all_services_status',
  'get_service_metrics',
  'get_service_logs',
  'get_service_health',
  'get_incident_history'
];

function validateServiceName(serviceName) {
  if (!SERVICE_NAMES.includes(serviceName)) {
    throw new Error(`Unknown service: ${serviceName}`);
  }
}

async function getLiveLogs(serviceName, limit = 50) {
  const port = SERVICE_PORTS[serviceName];
  if (!port) {
    return [];
  }

  try {
    const response = await axios.get(`http://localhost:${port}/logs`, { timeout: 3000 });
    const logs = Array.isArray(response.data?.logs) ? response.data.logs : [];
    return logs.slice(-limit).reverse().map((log) => ({ serviceName, ...log }));
  } catch {
    return [];
  }
}

function mergeLogs(bufferedLogs, liveLogs, limit = 50, filterLevel = 'ALL') {
  const deduped = new Map();

  for (const log of [...bufferedLogs, ...liveLogs]) {
    const key = [log.timestamp, log.level, log.message].join('::');
    if (!deduped.has(key)) {
      deduped.set(key, log);
    }
  }

  return Array.from(deduped.values())
    .filter((log) => filterLevel === 'ALL' || log.level === filterLevel)
    .sort((left, right) => new Date(right.timestamp) - new Date(left.timestamp))
    .slice(0, limit);
}

function summarizeTrend(values = []) {
  if (values.length < 2) {
    return 'STABLE';
  }

  const first = values[0];
  const last = values[values.length - 1];
  if (last > first + 5) {
    return 'RISING';
  }
  if (last < first - 5) {
    return 'FALLING';
  }
  return 'STABLE';
}

async function getAllServicesStatus() {
  const snapshot = getDashboardSnapshot();
  const services = Object.values(snapshot.services);

  return {
    timestamp: new Date().toISOString(),
    healthyCount: services.filter((service) => service.status === 'HEALTHY').length,
    totalCount: services.length,
    services
  };
}

async function getServiceMetrics({ serviceName, windowSeconds = 120 }) {
  validateServiceName(serviceName);
  const snapshot = getDashboardSnapshot();
  const current = snapshot.services[serviceName];
  const history = getMetricHistoryWindow(serviceName, windowSeconds);

  return {
    serviceName,
    current,
    trend: {
      errorRate: summarizeTrend(history.map((point) => point.errorRate)),
      latency: summarizeTrend(history.map((point) => point.responseTime)),
      cpu: summarizeTrend(history.map((point) => point.cpuPercent)),
      memory: summarizeTrend(history.map((point) => point.memoryPercent))
    },
    history,
    windowSeconds
  };
}

async function getServiceLogsTool({ serviceName, lines = 50, filterLevel = 'ALL' }) {
  validateServiceName(serviceName);
  const bufferedLogs = getServiceLogs(serviceName, lines, filterLevel === 'ALL' ? null : filterLevel);
  const liveLogs = await getLiveLogs(serviceName, lines);
  const logs = mergeLogs(bufferedLogs, liveLogs, lines, filterLevel);

  return {
    serviceName,
    totalLines: logs.length,
    filterApplied: filterLevel,
    logs
  };
}

async function getServiceHealth({ serviceName }) {
  validateServiceName(serviceName);
  const port = SERVICE_PORTS[serviceName];

  try {
    const response = await axios.get(`http://localhost:${port}/health`, { timeout: 3000 });
    return {
      serviceName,
      reachable: true,
      httpStatus: response.status,
      ...response.data
    };
  } catch (error) {
    return {
      serviceName,
      reachable: false,
      httpStatus: error.response?.status || null,
      status: 'UNREACHABLE',
      error: error.response?.data?.error || error.message
    };
  }
}

async function getIncidentHistory({ serviceName, limit = 5 }) {
  validateServiceName(serviceName);

  const recentIncidents = store.recoveryLog
    .filter((entry) => entry.serviceName === serviceName)
    .slice(0, limit)
    .map((entry) => ({
      incidentId: entry.incidentId,
      executedAt: entry.executedAt,
      action: entry.action,
      result: entry.result,
      resolutionTimeSeconds: entry.resolutionTimeSeconds,
      detail: entry.detail,
      aiConfidence: entry.aiConfidence
    }));

  return {
    serviceName,
    totalPastIncidents: recentIncidents.length,
    recentIncidents
  };
}

async function restartContainerTool({ serviceName, reason }) {
  validateServiceName(serviceName);
  appendAuditLog({
    action: 'RESTART',
    service: serviceName,
    initiator: 'AI_AGENT',
    reason
  });

  const chaosRecord = getChaosRecord(serviceName);
  const result = chaosRecord?.currentMode && chaosRecord.currentMode !== 'NONE'
    ? await clearChaosForService(serviceName, 'agent-restart')
    : await restartContainer(serviceName);
  pushEvent('RECOVERY', `Agent requested restart for ${serviceName}`, serviceName, { reason });
  broadcastDashboardSnapshot('agent-restart');
  return result;
}

async function rollbackServiceTool({ serviceName, reason }) {
  validateServiceName(serviceName);
  appendAuditLog({
    action: 'ROLLBACK',
    service: serviceName,
    initiator: 'AI_AGENT',
    reason
  });

  const result = await clearChaosForService(serviceName, 'agent-rollback');
  pushEvent('RECOVERY', `Agent requested rollback for ${serviceName}`, serviceName, { reason });
  broadcastDashboardSnapshot('agent-rollback');
  return result;
}

async function scaleServiceTool({ serviceName, replicas = 2, reason }) {
  validateServiceName(serviceName);
  appendAuditLog({
    action: `SCALE_TO_${replicas}`,
    service: serviceName,
    initiator: 'AI_AGENT',
    reason
  });

  const result = await (scaleModule.scaleAction || scaleModule.execute)({
    serviceName
  });
  pushEvent('RECOVERY', `Agent requested scale for ${serviceName}`, serviceName, { reason, replicas });
  broadcastDashboardSnapshot('agent-scale');
  return {
    ...result,
    targetReplicas: replicas
  };
}

async function sendAlertTool({ serviceName, severity, message, suggestedAction = null }) {
  const alert = {
    id: `alert-${Date.now()}`,
    serviceName,
    severity,
    message,
    suggestedAction,
    timestamp: new Date()
  };

  store.alerts.unshift(alert);
  if (store.alerts.length > 100) {
    store.alerts.pop();
  }

  pushEvent('ALERT', message, serviceName, { severity, suggestedAction, source: 'AI_AGENT' });
  broadcastDashboardSnapshot('agent-alert');
  return {
    sent: true,
    alertId: alert.id
  };
}

const TOOL_HANDLERS = {
  get_all_services_status: getAllServicesStatus,
  get_service_metrics: getServiceMetrics,
  get_service_logs: getServiceLogsTool,
  get_service_health: getServiceHealth,
  get_incident_history: getIncidentHistory,
  restart_container: restartContainerTool,
  rollback_service: rollbackServiceTool,
  scale_service: scaleServiceTool,
  send_alert: sendAlertTool
};

const TOOL_SCHEMAS = [
  {
    name: 'get_all_services_status',
    description: 'Get a system-wide health summary for all services.',
    input: {}
  },
  {
    name: 'get_service_metrics',
    description: 'Get current and recent metrics for a service.',
    input: {
      serviceName: 'One of the known service names',
      windowSeconds: 'Metric history window in seconds'
    }
  },
  {
    name: 'get_service_logs',
    description: 'Get recent logs for a service.',
    input: {
      serviceName: 'One of the known service names',
      lines: 'How many log lines to fetch',
      filterLevel: 'ALL, ERROR, WARN, or INFO'
    }
  },
  {
    name: 'get_service_health',
    description: 'Check the health endpoint of a service.',
    input: {
      serviceName: 'One of the known service names'
    }
  },
  {
    name: 'get_incident_history',
    description: 'Get recent resolved incidents for a service.',
    input: {
      serviceName: 'One of the known service names',
      limit: 'How many past incidents to return'
    }
  },
  {
    name: 'restart_container',
    description: 'Restart a service container.',
    input: {
      serviceName: 'One of the known service names',
      reason: 'Why the restart is needed'
    }
  },
  {
    name: 'rollback_service',
    description: 'Rollback a chaos-injected service back to NONE.',
    input: {
      serviceName: 'One of the known service names',
      reason: 'Why the rollback is needed'
    }
  },
  {
    name: 'scale_service',
    description: 'Scale a service to more replicas.',
    input: {
      serviceName: 'One of the known service names',
      replicas: 'Target replica count',
      reason: 'Why scaling is needed'
    }
  },
  {
    name: 'send_alert',
    description: 'Create a dashboard alert for human follow-up.',
    input: {
      serviceName: 'Affected service',
      severity: 'LOW, MEDIUM, HIGH, or CRITICAL',
      message: 'Alert message',
      suggestedAction: 'Optional suggested human action'
    }
  }
];

export function getAvailableTools() {
  const agentCanAct = process.env.AI_AGENT_CAN_ACT === 'true';
  return TOOL_SCHEMAS.filter((tool) => agentCanAct || READ_ONLY_TOOL_NAMES.includes(tool.name));
}

export async function executeTool(toolName, input = {}) {
  const handler = TOOL_HANDLERS[toolName];
  if (!handler) {
    throw new Error(`Unknown tool: ${toolName}`);
  }

  if (process.env.AI_AGENT_CAN_ACT !== 'true' && !READ_ONLY_TOOL_NAMES.includes(toolName)) {
    throw new Error(`Tool ${toolName} is disabled while AI_AGENT_CAN_ACT is false`);
  }

  return handler(input);
}

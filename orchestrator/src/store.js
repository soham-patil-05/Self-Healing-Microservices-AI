import dotenv from 'dotenv';
import { getProviderSnapshot } from './ai/providers/registry.js';
import { getStatusMap as getProviderHealthStatus } from './ai/router/providerHealth.js';

dotenv.config();

export const SERVICE_NAMES = [
  'payment-service',
  'auth-service',
  'inventory-service',
  'notification-service'
];

function createInitialService(name) {
  return {
    name,
    status: 'unknown',
    lastCheck: null,
    metrics: null,
    healthData: null,
    containerInfo: null,
    containerStats: null
  };
}

export const store = {
  services: Object.fromEntries(SERVICE_NAMES.map((name) => [name, createInitialService(name)])),
  metricHistory: new Map(SERVICE_NAMES.map((name) => [name, []])),
  incidents: new Map(),
  recoveryLog: [],
  alerts: [],
  logBuffer: [],
  events: [],
  llmCalls: [],
  agentRuns: new Map(),
  auditLog: [],
  chaosState: new Map(
    SERVICE_NAMES.map((serviceName) => [
      serviceName,
      {
        serviceName,
        currentMode: 'NONE',
        pendingMode: 'NONE',
        locked: false,
        transitioning: false,
        activeIncidentId: null,
        source: 'initial',
        lastUpdatedAt: null,
        lastInjectedAt: null,
        lastResolvedAt: null
      }
    ])
  ),
  recoveryMode: process.env.RECOVERY_MODE || 'SUGGEST',
  aiModel: process.env.AI_ROUTING_LABEL || 'multi-llm-router'
};

function toIsoString(value) {
  if (!value) {
    return null;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  return new Date(value).toISOString();
}

function asNumber(value, fallback = 0) {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
}

function getPrimaryFailure(incident) {
  return incident.failures?.[0] || null;
}

export function pushEvent(type, message, service = null, metadata = {}) {
  const event = {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    message,
    service,
    metadata,
    timestamp: new Date().toISOString()
  };

  store.events.unshift(event);
  if (store.events.length > 200) {
    store.events.pop();
  }

  return event;
}

export function recordMetricHistory(serviceName, point) {
  const current = store.metricHistory.get(serviceName) || [];
  const next = [...current.slice(-119), point];
  store.metricHistory.set(serviceName, next);
  return next;
}

export function getMetricHistoryWindow(serviceName, windowSeconds = 60) {
  const cutoff = Date.now() - (windowSeconds * 1000);
  return (store.metricHistory.get(serviceName) || []).filter(
    (point) => new Date(point.timestamp).getTime() >= cutoff
  );
}

export function recordLLMCall(entry) {
  const normalizedEntry = {
    id: `llm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    ...entry
  };

  store.llmCalls.unshift(normalizedEntry);
  if (store.llmCalls.length > 50) {
    store.llmCalls.pop();
  }

  return normalizedEntry;
}

export function upsertAgentRun(agentRun) {
  store.agentRuns.set(agentRun.incidentId, agentRun);
  return agentRun;
}

export function appendAuditLog(entry) {
  const normalizedEntry = {
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    ...entry
  };

  store.auditLog.unshift(normalizedEntry);
  if (store.auditLog.length > 100) {
    store.auditLog.pop();
  }

  return normalizedEntry;
}

export function normalizeService(serviceName, serviceData = {}) {
  const metrics = serviceData.metrics || {};
  const healthData = serviceData.healthData || {};
  const containerInfo = serviceData.containerInfo || {};
  const containerStats = serviceData.containerStats || {};
  const chaosRecord = store.chaosState.get(serviceName) || {};
  const healthStatus = serviceData.status || 'unknown';
  const reachable = healthStatus === 'healthy';

  let status = 'UNREACHABLE';
  if (reachable) {
    const isDegraded = asNumber(metrics.errorRate) >= 20
      || asNumber(metrics.avgLatency) >= 2000
      || asNumber(containerStats.cpuPercent ?? metrics.cpuPercent) >= 85
      || asNumber(containerStats.memoryPercent ?? metrics.memoryPercent) >= 90;

    status = isDegraded ? 'DEGRADED' : 'HEALTHY';
  } else if (healthStatus === 'unknown') {
    status = 'UNREACHABLE';
  }

  return {
    serviceName,
    status,
    healthStatus,
    errorRate: asNumber(metrics.errorRate),
    responseTime: asNumber(metrics.avgLatency),
    cpuPercent: asNumber(containerStats.cpuPercent ?? metrics.cpuPercent),
    memoryPercent: asNumber(containerStats.memoryPercent ?? metrics.memoryPercent),
    requestCount: asNumber(metrics.requestCount),
    errorCount: asNumber(metrics.errorCount),
    uptime: asNumber(healthData.uptime),
    reachable,
    chaosMode: chaosRecord.pendingMode && chaosRecord.pendingMode !== 'NONE'
      ? chaosRecord.pendingMode
      : chaosRecord.currentMode || metrics.chaosMode || 'NONE',
    chaosLocked: Boolean(chaosRecord.locked || chaosRecord.transitioning),
    chaosSource: chaosRecord.source || null,
    timestamp: toIsoString(metrics.timestamp || serviceData.lastCheck || healthData.timestamp || new Date()),
    lastCheck: toIsoString(serviceData.lastCheck),
    containerId: containerInfo.id ? String(containerInfo.id).slice(0, 12) : null,
    containerName: containerInfo.name || null,
    chaosUpdatedAt: chaosRecord.lastUpdatedAt || null
  };
}

function mapIncidentStatus(status, resolutionResult) {
  if (resolutionResult === 'FAILED' || status === 'RECOVERY_FAILED') {
    return 'RECOVERY_FAILED';
  }

  switch (status) {
    case 'DETECTED':
      return 'DETECTED';
    case 'ANALYZING':
      return 'ANALYZING';
    case 'AWAITING_ACTION':
      return 'AWAITING_RECOVERY';
    case 'EXECUTING':
      return 'RECOVERING';
    case 'RESOLVED':
      return 'RESOLVED';
    default:
      return status || 'DETECTED';
  }
}

export function normalizeAnalysis(incident) {
  if (!incident?.aiAnalysis) {
    return null;
  }

  const primaryFailure = getPrimaryFailure(incident);
  const aiAnalysis = incident.aiAnalysis;

  return {
    id: aiAnalysis.id || `analysis-${incident.id}`,
    incidentId: incident.id,
    serviceName: incident.serviceName,
    failureType: primaryFailure?.type || 'UNKNOWN',
    rootCause: aiAnalysis.rootCause,
    recommendedAction: aiAnalysis.recommendedAction || incident.recommendedAction?.action || 'ALERT_ONLY',
    confidence: aiAnalysis.confidence || incident.recommendedAction?.confidence || 'LOW',
    actionReason: aiAnalysis.actionReason || incident.recommendedAction?.reason || '',
    humanSummary: aiAnalysis.humanSummary || incident.failureSummary || '',
    prompt: aiAnalysis.prompt || null,
    timestamp: toIsoString(aiAnalysis.timestamp || incident.detectedAt),
    analysisTime: asNumber(aiAnalysis.analysisTime),
    source: incident.recommendedAction?.source || 'AI',
    routingMeta: aiAnalysis.routingMeta || null,
    usedConsensus: Boolean(aiAnalysis.usedConsensus),
    agreementPercent: asNumber(aiAnalysis.agreementPercent, null),
    individualResponses: aiAnalysis.individualResponses || [],
    investigationSteps: aiAnalysis.investigationSteps || [],
    recoveryVerified: aiAnalysis.recoveryVerified ?? null
  };
}

export function normalizeIncident(incident) {
  const primaryFailure = getPrimaryFailure(incident);
  const resolutionResult = incident.resolution?.result;

  return {
    id: incident.id,
    serviceName: incident.serviceName,
    detectedAt: toIsoString(incident.detectedAt),
    resolvedAt: toIsoString(incident.resolvedAt),
    failureType: primaryFailure?.type || 'UNKNOWN',
    severity: incident.severity || primaryFailure?.severity || 'MEDIUM',
    detail: incident.failureSummary || primaryFailure?.message || 'Incident detected',
    status: mapIncidentStatus(incident.status, resolutionResult),
    metrics: {
      errorRate: asNumber(incident.metrics?.errorRate),
      responseTime: asNumber(incident.metrics?.avgLatency),
      cpuPercent: asNumber(incident.metrics?.cpuPercent),
      memoryPercent: asNumber(incident.metrics?.memoryPercent),
      requestCount: asNumber(incident.metrics?.requestCount)
    },
    aiAnalysis: normalizeAnalysis(incident),
    recommendedAction: incident.recommendedAction || null,
    appliedAction: incident.appliedAction
      ? {
          ...incident.appliedAction,
          executedAt: toIsoString(incident.appliedAction.executedAt)
        }
      : null,
    resolution: incident.resolution
      ? {
          ...incident.resolution,
          executedAt: toIsoString(incident.resolution.executedAt)
        }
      : null,
    resolutionTimeSeconds: asNumber(incident.resolutionTimeSeconds, null)
  };
}

function normalizeRecoveryEntry(entry) {
  return {
    ...entry,
    executedAt: toIsoString(entry.executedAt)
  };
}

function normalizeAlert(alert) {
  return {
    ...alert,
    timestamp: toIsoString(alert.timestamp)
  };
}

export function getNormalizedServices() {
  return Object.fromEntries(
    SERVICE_NAMES.map((name) => [name, normalizeService(name, store.services[name])])
  );
}

export function getNormalizedIncidents() {
  return Array.from(store.incidents.values())
    .sort((a, b) => new Date(b.detectedAt) - new Date(a.detectedAt))
    .map(normalizeIncident);
}

export function getDashboardSnapshot() {
  const incidents = getNormalizedIncidents();
  const agentRuns = Array.from(store.agentRuns.values()).sort(
    (left, right) => new Date(right.startedAt) - new Date(left.startedAt)
  );

  return {
    services: getNormalizedServices(),
    incidents,
    recoveries: store.recoveryLog.map(normalizeRecoveryEntry),
    alerts: store.alerts.map(normalizeAlert),
    events: store.events.slice(0, 50),
    analyses: incidents
      .map((incident) => incident.aiAnalysis)
      .filter(Boolean)
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)),
    healingMode: store.recoveryMode,
    aiModel: store.aiModel,
    serviceNames: SERVICE_NAMES,
    chaosState: Object.fromEntries(
      SERVICE_NAMES.map((serviceName) => [serviceName, store.chaosState.get(serviceName)])
    ),
    providerStats: getProviderHealthStatus(),
    providerRegistry: getProviderSnapshot(),
    recentLlmCalls: store.llmCalls,
    agentRuns,
    auditLog: store.auditLog,
    timestamp: new Date().toISOString()
  };
}

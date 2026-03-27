import { store, pushEvent } from '../store.js';
import {
  analyzeMetrics,
  requiresAIAnalysis,
  calculateSeverity,
  formatFailureSummary,
  getFallbackAction
} from './ruleEngine.js';
import { getRecentErrors, getLogContext } from '../monitor/logCollector.js';
import { analyzeIncident } from '../ai/analyzer.js';
import { broadcastDashboardSnapshot } from '../api/websocket.js';
import { registerIncidentForService, releaseIncidentForService } from '../chaos/controller.js';

const activeIncidents = new Map();

function generateIncidentId() {
  return `inc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function hasActiveIncident(serviceName) {
  return activeIncidents.has(serviceName);
}

async function maybeAutoApplyRecovery(incidentId) {
  const incident = store.incidents.get(incidentId);
  if (!incident?.recommendedAction) {
    return;
  }

  if (store.recoveryMode !== 'AUTO' || incident.recommendedAction.confidence !== 'HIGH') {
    return;
  }

  const { applyRecoveryAction } = await import('../recovery/actionEngine.js');
  await applyRecoveryAction(incidentId);
}

export function detectAnomalies() {
  for (const [serviceName, serviceData] of Object.entries(store.services)) {
    if (hasActiveIncident(serviceName)) {
      continue;
    }

    const failures = analyzeMetrics(serviceName, serviceData.metrics, serviceData.status);
    if (failures.length > 0) {
      createIncident(serviceName, serviceData, failures);
    }
  }
}

function createIncident(serviceName, serviceData, failures) {
  const incidentId = generateIncidentId();
  const severity = calculateSeverity(failures);
  const needsAI = requiresAIAnalysis(failures);

  const incident = {
    id: incidentId,
    serviceName,
    detectedAt: new Date(),
    status: 'DETECTED',
    severity,
    failures,
    failureSummary: formatFailureSummary(failures),
    metrics: serviceData.metrics,
    containerInfo: serviceData.containerInfo,
    recentErrors: getRecentErrors(serviceName, 5).slice(0, 10).map((log) => log.message),
    logContext: getLogContext(serviceName, new Date(), 30).slice(-20),
    aiAnalysis: null,
    recommendedAction: null,
    appliedAction: null,
    resolution: null
  };

  store.incidents.set(incidentId, incident);
  activeIncidents.set(serviceName, incidentId);
  registerIncidentForService(serviceName, incidentId);

  const alert = {
    id: `alert-${Date.now()}`,
    type: 'INCIDENT_CREATED',
    incidentId,
    serviceName,
    severity,
    message: incident.failureSummary,
    timestamp: new Date()
  };

  store.alerts.unshift(alert);
  if (store.alerts.length > 100) {
    store.alerts.pop();
  }

  pushEvent('DETECTION', incident.failureSummary, serviceName, { incidentId, severity });

  if (needsAI) {
    incident.status = 'ANALYZING';
    store.incidents.set(incidentId, incident);
    pushEvent('AI', `Analyzing ${serviceName} with ${store.aiModel}`, serviceName, { incidentId });
    broadcastDashboardSnapshot('incident-analyzing');

    analyzeIncident(incidentId).catch((error) => {
      console.error('AI analysis error:', error.message);
    });
  } else {
    const fallbackAction = getFallbackAction(failures[0].type);

    incident.recommendedAction = {
      action: fallbackAction,
      source: 'RULE_ENGINE',
      confidence: 'HIGH',
      reason: `Clear-cut failure type: ${failures[0].type}`
    };
    incident.status = 'AWAITING_ACTION';
    store.incidents.set(incidentId, incident);

    pushEvent('AI', `Recommended ${fallbackAction} for ${serviceName}`, serviceName, {
      incidentId,
      action: fallbackAction,
      source: 'RULE_ENGINE'
    });
    broadcastDashboardSnapshot('incident-awaiting-action');

    maybeAutoApplyRecovery(incidentId).catch((error) => {
      console.error('Auto recovery failed:', error.message);
    });
  }

  return incident;
}

export function resolveIncident(incidentId, resolution) {
  const incident = store.incidents.get(incidentId);
  if (!incident) {
    return;
  }

  incident.status = resolution.result === 'FAILED' ? 'RECOVERY_FAILED' : 'RESOLVED';
  incident.resolvedAt = new Date();
  incident.resolution = resolution;
  incident.resolutionTimeSeconds = Math.floor((incident.resolvedAt - incident.detectedAt) / 1000);

  activeIncidents.delete(incident.serviceName);
  releaseIncidentForService(incident.serviceName, incidentId);

  const logEntry = {
    id: `log-${Date.now()}`,
    incidentId,
    serviceName: incident.serviceName,
    action: resolution.action,
    executedAt: resolution.executedAt,
    result: resolution.result,
    resolutionTimeSeconds: incident.resolutionTimeSeconds,
    detail: resolution.detail,
    aiRootCause: incident.aiAnalysis?.rootCause || 'N/A',
    aiConfidence: incident.aiAnalysis?.confidence || incident.recommendedAction?.confidence || 'N/A'
  };

  store.recoveryLog.unshift(logEntry);
  if (store.recoveryLog.length > 100) {
    store.recoveryLog.pop();
  }

  store.incidents.set(incidentId, incident);

  const eventMessage = resolution.result === 'FAILED'
    ? `${incident.serviceName} recovery failed: ${resolution.detail}`
    : `${incident.serviceName} recovered via ${resolution.action}`;

  pushEvent('RECOVERY', eventMessage, incident.serviceName, {
    incidentId,
    result: resolution.result,
    action: resolution.action
  });
  broadcastDashboardSnapshot('incident-resolved');
}

export function getIncident(incidentId) {
  return store.incidents.get(incidentId);
}

export function getAllIncidents() {
  return Array.from(store.incidents.values());
}

export function getActiveIncidents() {
  return Array.from(store.incidents.values()).filter(
    (incident) => !['RESOLVED', 'RECOVERY_FAILED'].includes(incident.status)
  );
}

export function cleanupOldIncidents() {
  const cutoff = Date.now() - (60 * 60 * 1000);

  for (const [id, incident] of store.incidents.entries()) {
    if (
      ['RESOLVED', 'RECOVERY_FAILED'].includes(incident.status)
      && incident.resolvedAt
      && new Date(incident.resolvedAt).getTime() < cutoff
    ) {
      store.incidents.delete(id);
    }
  }
}

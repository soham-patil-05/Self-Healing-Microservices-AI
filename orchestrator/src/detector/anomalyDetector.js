import { store } from '../store.js';
import {
  analyzeMetrics,
  requiresAIAnalysis,
  calculateSeverity,
  formatFailureSummary,
  getFallbackAction
} from './ruleEngine.js';
import { getRecentErrors, getLogContext } from '../monitor/logCollector.js';
import { wss } from '../index.js';
import { analyzeIncident } from '../ai/analyzer.js';


// Track active incidents to prevent duplicates
const activeIncidents = new Map();

/**
 * Generate unique incident ID
 */
function generateIncidentId() {
  return `inc-${Date.now().toString(36)}-${Math.random().toString(36).substr(2, 5)}`;
}

/**
 * Check if an incident already exists for a service
 */
function hasActiveIncident(serviceName) {
  return activeIncidents.has(serviceName);
}

/**
 * Run anomaly detection on all services
 * Called periodically by the monitoring loop
 */
export function detectAnomalies() {
  for (const [serviceName, serviceData] of Object.entries(store.services)) {
    // Skip if already has active incident
    if (hasActiveIncident(serviceName)) {
      continue;
    }

    // Analyze metrics
    const failures = analyzeMetrics(serviceName, serviceData.metrics, serviceData.status);

    // If failures detected, create incident
    if (failures.length > 0) {
      createIncident(serviceName, serviceData, failures);
    }
  }
}

/**
 * Create a new incident
 */
function createIncident(serviceName, serviceData, failures) {
  const incidentId = generateIncidentId();
  const severity = calculateSeverity(failures);
  const needsAI = requiresAIAnalysis(failures);

  // Gather context
  const recentErrors = getRecentErrors(serviceName, 5);
  const logContext = getLogContext(serviceName, new Date(), 30);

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
    recentErrors: recentErrors.slice(0, 10).map((log) => log.message),
    logContext: logContext.slice(-20),
    aiAnalysis: null,
    recommendedAction: null,
    appliedAction: null,
    resolution: null
  };

  // Store incident
  store.incidents.set(incidentId, incident);
  activeIncidents.set(serviceName, incidentId);

  console.log(`🚨 INCIDENT CREATED: ${incidentId} - ${serviceName} - ${severity}`);
  console.log(`   Failures: ${incident.failureSummary}`);

  // Create alert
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

  // Broadcast to frontend
  broadcastToFrontend('incident-created', incident);
  broadcastToFrontend('alert', alert);

  // Trigger AI analysis if needed
  if (needsAI) {
    // This will be implemented in AI integration phase
    console.log('   🤖 Triggering AI analysis...');
    incident.status = 'ANALYZING';

    // Import and call AI analyzer (we'll implement this next)
    analyzeIncident(incidentId).catch(err => {
       console.error('AI analysis error:', err);
     });    
  } else {
    // Use fallback action immediately
    const fallbackAction = getFallbackAction(failures[0].type);
    incident.recommendedAction = {
      action: fallbackAction,
      source: 'RULE_ENGINE',
      confidence: 'HIGH',
      reason: `Clear-cut failure type: ${failures[0].type}`
    };
    incident.status = 'AWAITING_ACTION';
  }

  store.incidents.set(incidentId, incident);
  broadcastToFrontend('incident-updated', incident);

  return incident;
}

/**
 * Mark incident as resolved
 */
export function resolveIncident(incidentId, resolution) {
  const incident = store.incidents.get(incidentId);
  if (!incident) {
    return;
  }

  incident.status = 'RESOLVED';
  incident.resolvedAt = new Date();
  incident.resolution = resolution;
  incident.resolutionTimeSeconds = Math.floor((incident.resolvedAt - incident.detectedAt) / 1000);

  // Remove from active incidents
  activeIncidents.delete(incident.serviceName);

  // Add to recovery log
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
    aiConfidence: incident.aiAnalysis?.confidence || 'N/A'
  };

  store.recoveryLog.unshift(logEntry);
  if (store.recoveryLog.length > 100) {
    store.recoveryLog.pop();
  }

  console.log(
    `✅ INCIDENT RESOLVED: ${incidentId} - ${resolution.action} - ${resolution.result} (${incident.resolutionTimeSeconds}s)`
  );

  // Broadcast
  broadcastToFrontend('incident-resolved', incident);
  broadcastToFrontend('recovery-log-updated', logEntry);

  store.incidents.set(incidentId, incident);
}

/**
 * Get incident by ID
 */
export function getIncident(incidentId) {
  return store.incidents.get(incidentId);
}

/**
 * Get all incidents
 */
export function getAllIncidents() {
  return Array.from(store.incidents.values());
}

/**
 * Get active incidents only
 */
export function getActiveIncidents() {
  return Array.from(store.incidents.values()).filter((incident) => incident.status !== 'RESOLVED');
}

/**
 * Broadcast to frontend via WebSocket
 */
function broadcastToFrontend(type, data) {
  if (!wss) {
    return;
  }

  const message = JSON.stringify({ type, data, timestamp: new Date() });

  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.send(message);
    }
  });
}

/**
 * Clean up old resolved incidents (run periodically)
 */
export function cleanupOldIncidents() {
  const ONE_HOUR = 60 * 60 * 1000;
  const cutoff = Date.now() - ONE_HOUR;

  for (const [id, incident] of store.incidents.entries()) {
    if (incident.status === 'RESOLVED' && incident.resolvedAt < cutoff) {
      store.incidents.delete(id);
    }
  }
}

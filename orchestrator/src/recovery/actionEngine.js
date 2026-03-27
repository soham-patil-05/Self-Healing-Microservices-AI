import { store, pushEvent } from '../store.js';
import { resolveIncident } from '../detector/anomalyDetector.js';
import { broadcastDashboardSnapshot } from '../api/websocket.js';
import { clearChaosForService, getChaosRecord } from '../chaos/controller.js';
import restartModule from './actions/restart.js';
import rollbackModule from './actions/rollback.js';
import scaleModule from './actions/scale.js';
import alertOnlyModule from './actions/alertOnly.js';

function getActionHandler(action) {
  switch (action) {
    case 'RESTART':
      return restartModule.restartAction || restartModule.execute;
    case 'ROLLBACK':
      return rollbackModule.rollbackAction || rollbackModule.execute;
    case 'SCALE_UP':
      return scaleModule.scaleAction || scaleModule.execute;
    case 'INCREASE_TIMEOUT':
      return alertOnlyModule.alertOnlyAction || alertOnlyModule.execute;
    case 'ALERT_ONLY':
      return alertOnlyModule.alertOnlyAction || alertOnlyModule.execute;
    default:
      return null;
  }
}

export async function applyRecoveryAction(incidentId, force = false) {
  const incident = store.incidents.get(incidentId);
  if (!incident) {
    return { success: false, error: 'Incident not found' };
  }

  if (!incident.recommendedAction) {
    return { success: false, error: 'No recommended action' };
  }

  const { action, confidence } = incident.recommendedAction;
  const shouldAutoApply = (store.recoveryMode === 'AUTO' && confidence === 'HIGH') || force;

  if (!shouldAutoApply) {
    return {
      success: false,
      reason: 'SUGGEST_MODE',
      message: 'Action requires manual approval'
    };
  }

  incident.status = 'EXECUTING';
  incident.appliedAction = {
    action,
    executedAt: new Date(),
    mode: force ? 'MANUAL_OVERRIDE' : store.recoveryMode
  };
  store.incidents.set(incidentId, incident);

  pushEvent('RECOVERY', `Executing ${action} on ${incident.serviceName}`, incident.serviceName, {
    incidentId,
    action,
    mode: incident.appliedAction.mode
  });
  broadcastDashboardSnapshot('recovery-executing');

  const startedAt = Date.now();

  try {
    const handler = getActionHandler(action);
    if (!handler) {
      throw new Error(`Unknown action: ${action}`);
    }

    const result = await handler(incident);
    const chaosRecord = getChaosRecord(incident.serviceName);

    if (chaosRecord.currentMode !== 'NONE' || chaosRecord.pendingMode !== 'NONE' || chaosRecord.locked) {
      const reconcileResult = await clearChaosForService(incident.serviceName, 'apply-recovery');
      if (!reconcileResult.success) {
        throw new Error(reconcileResult.error || `Failed to clear chaos mode for ${incident.serviceName}`);
      }
    }

    resolveIncident(incidentId, {
      action,
      executedAt: new Date(),
      result: result.success ? 'SUCCESS' : 'FAILED',
      detail: result.message || result.detail,
      executionTime: result.executionTime || Date.now() - startedAt
    });

    return result;
  } catch (error) {
    resolveIncident(incidentId, {
      action,
      executedAt: new Date(),
      result: 'FAILED',
      detail: error.message,
      executionTime: Date.now() - startedAt
    });

    return { success: false, error: error.message };
  }
}

export function getRecoveryMode() {
  return store.recoveryMode;
}

export function setRecoveryMode(mode) {
  if (!['SUGGEST', 'AUTO'].includes(mode)) {
    throw new Error('Invalid mode. Use SUGGEST or AUTO');
  }

  store.recoveryMode = mode;
  process.env.RECOVERY_MODE = mode;
  return store.recoveryMode;
}

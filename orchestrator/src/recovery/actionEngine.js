import { store } from '../store.js';
import { resolveIncident } from '../detector/anomalyDetector.js';
import restartModule from './actions/restart.js';
import rollbackModule from './actions/rollback.js';
import scaleModule from './actions/scale.js';
import alertOnlyModule from './actions/alertOnly.js';

let recoveryMode = process.env.RECOVERY_MODE || 'SUGGEST';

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

/**
 * Apply recovery action to an incident
 * @param {string} incidentId - Incident ID
 * @param {boolean} force - Force execution even in SUGGEST mode
 */
export async function applyRecoveryAction(incidentId, force = false) {
  const incident = store.incidents.get(incidentId);
  if (!incident) {
    return { success: false, error: 'Incident not found' };
  }

  if (!incident.recommendedAction) {
    return { success: false, error: 'No recommended action' };
  }

  const { action, confidence } = incident.recommendedAction;

  // Check if we should auto-apply
  const shouldAutoApply = (recoveryMode === 'AUTO' && confidence === 'HIGH') || force;

  if (!shouldAutoApply && !force) {
    console.log(`⏸️  SUGGEST mode: Waiting for manual approval for ${incidentId}`);
    return {
      success: false,
      reason: 'SUGGEST_MODE',
      message: 'Action requires manual approval'
    };
  }

  console.log(`🔧 Executing ${action} for ${incidentId}...`);
  incident.status = 'EXECUTING';
  incident.appliedAction = {
    action,
    executedAt: new Date(),
    mode: force ? 'MANUAL_OVERRIDE' : recoveryMode
  };
  store.incidents.set(incidentId, incident);

  const startedAt = Date.now();

  try {
    // Route to appropriate action handler
    const handler = getActionHandler(action);
    if (!handler) {
      throw new Error(`Unknown action: ${action}`);
    }

    const result = await handler(incident);

    // Resolve incident
    resolveIncident(incidentId, {
      action,
      executedAt: new Date(),
      result: result.success ? 'SUCCESS' : 'FAILED',
      detail: result.message || result.detail,
      executionTime: result.executionTime || Date.now() - startedAt
    });

    return result;
  } catch (error) {
    console.error('❌ Action execution failed:', error.message);

    // Resolve as failed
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

/**
 * Get recovery mode
 */
export function getRecoveryMode() {
  return recoveryMode;
}

/**
 * Set recovery mode (for testing / manual override)
 */
export function setRecoveryMode(mode) {
  if (!['SUGGEST', 'AUTO'].includes(mode)) {
    throw new Error('Invalid mode. Use SUGGEST or AUTO');
  }

  recoveryMode = mode;
  process.env.RECOVERY_MODE = mode;
  console.log(`Recovery mode set to: ${mode}`);
}

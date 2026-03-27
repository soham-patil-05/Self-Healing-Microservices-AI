import { store } from '../../store.js';

/**
 * Execute ALERT_ONLY action
 * Creates alert for human operators but takes no automated action
 */
export async function alertOnlyAction(incident) {
  const { serviceName } = incident;
  const startTime = Date.now();

  try {
    console.log(`🚨 Creating alert for ${serviceName} (no automated action)`);

    const manualAlert = {
      id: `alert-${Date.now()}`,
      type: 'MANUAL_INTERVENTION_REQUIRED',
      incidentId: incident.id,
      serviceName,
      severity: incident.severity || 'HIGH',
      message: `Manual intervention required for ${serviceName}`,
      timestamp: new Date()
    };

    store.alerts.unshift(manualAlert);
    if (store.alerts.length > 100) {
      store.alerts.pop();
    }

    const executionTime = Date.now() - startTime;

    console.log(`✅ Alert created for ${serviceName} - awaiting human intervention`);

    return {
      success: true,
      message: `Alert created for ${serviceName}. Manual intervention required.`,
      executionTime,
      details: {
        action: 'ALERT_ONLY',
        serviceName,
        reason: 'Low confidence or complex failure - requires human judgment'
      }
    };
  } catch (error) {
    const executionTime = Date.now() - startTime;
    console.error('❌ Alert creation failed:', error.message);

    return {
      success: false,
      message: `Alert creation failed: ${error.message}`,
      executionTime,
      error: error.message
    };
  }
}

// Backward-compatible aliases for mixed import styles.
export const execute = alertOnlyAction;
export default { alertOnlyAction, execute };

import { getChaosRecord } from '../../chaos/controller.js';

export async function rollbackAction(incident) {
  const { serviceName } = incident;
  const startTime = Date.now();

  try {
    const chaosRecord = getChaosRecord(serviceName);
    const executionTime = Date.now() - startTime;

    if (chaosRecord.currentMode !== 'NONE' || chaosRecord.pendingMode !== 'NONE') {
      return {
        success: true,
        message: `Rollback approved for ${serviceName}; orchestrator will restart it with NONE chaos mode`,
        executionTime,
        details: {
          action: 'ROLLBACK',
          serviceName,
          chaosMode: chaosRecord.currentMode
        }
      };
    }

    return {
      success: true,
      message: `Rollback acknowledged for ${serviceName}`,
      executionTime,
      details: {
        action: 'ROLLBACK',
        serviceName,
        note: 'No active chaos mode was present'
      }
    };
  } catch (error) {
    const executionTime = Date.now() - startTime;
    return {
      success: false,
      message: `Rollback failed: ${error.message}`,
      executionTime,
      error: error.message
    };
  }
}

export const execute = rollbackAction;
export default { rollbackAction, execute };

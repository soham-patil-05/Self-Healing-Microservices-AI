import { getChaosRecord } from '../../chaos/controller.js';
import { restartContainer } from '../../monitor/dockerClient.js';

export async function restartAction(incident) {
  const { serviceName } = incident;
  const startTime = Date.now();

  try {
    const chaosRecord = getChaosRecord(serviceName);

    if (chaosRecord.currentMode !== 'NONE' || chaosRecord.pendingMode !== 'NONE') {
      return {
        success: true,
        message: `Restart approved for ${serviceName}; orchestrator will recreate it with NONE chaos mode`,
        executionTime: Date.now() - startTime,
        details: {
          action: 'RESTART',
          serviceName,
          chaosMode: chaosRecord.currentMode
        }
      };
    }

    const restartResult = await restartContainer(serviceName);
    if (!restartResult.success) {
      throw new Error(restartResult.error);
    }

    await new Promise((resolve) => setTimeout(resolve, 5000));

    return {
      success: true,
      message: `Container ${serviceName} restarted successfully`,
      executionTime: Date.now() - startTime,
      details: {
        action: 'RESTART',
        serviceName
      }
    };
  } catch (error) {
    return {
      success: false,
      message: `Restart failed: ${error.message}`,
      executionTime: Date.now() - startTime,
      error: error.message
    };
  }
}

export const execute = restartAction;
export default { restartAction, execute };

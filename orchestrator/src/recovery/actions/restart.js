import { restartContainer } from '../../monitor/dockerClient.js';

/**
 * Execute RESTART action
 * Restarts the Docker container for the affected service
 */
export async function restartAction(incident) {
  const { serviceName } = incident;
  const startTime = Date.now();

  try {
    console.log(`🔄 Restarting ${serviceName}...`);

    // Restart container via Docker API
    const restartResult = await restartContainer(serviceName);

    if (!restartResult.success) {
      throw new Error(restartResult.error);
    }

    // Wait for container to stabilize (5 seconds)
    await new Promise((resolve) => setTimeout(resolve, 5000));

    // TODO: Could add health check verification here

    const executionTime = Date.now() - startTime;

    console.log(`✅ ${serviceName} restarted successfully (${executionTime}ms)`);

    return {
      success: true,
      message: `Container ${serviceName} restarted successfully`,
      executionTime,
      details: {
        action: 'RESTART',
        containerName: serviceName,
        waitTime: 5000
      }
    };
  } catch (error) {
    const executionTime = Date.now() - startTime;
    console.error(`❌ Restart failed for ${serviceName}:`, error.message);

    return {
      success: false,
      message: `Restart failed: ${error.message}`,
      executionTime,
      error: error.message
    };
  }
}

// Backward-compatible aliases for mixed import styles.
export const execute = restartAction;
export default { restartAction, execute };

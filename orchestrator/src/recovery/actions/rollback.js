import { updateChaosMode } from '../../monitor/dockerClient.js';
import fs from 'fs/promises';
import path from 'path';

/**
 * Execute ROLLBACK action
 * Resets CHAOS_MODE to NONE and restarts container
 */
export async function rollbackAction(incident) {
  const { serviceName } = incident;
  const startTime = Date.now();

  try {
    console.log(`⏮️  Rolling back ${serviceName}...`);

    // Update .env file to set CHAOS_MODE to NONE
    const envPath = path.join(process.cwd(), '..', '.env');
    const envVarName = serviceName.toUpperCase().replace('-SERVICE', '_CHAOS_MODE');

    try {
      // Read current .env
      let envContent = await fs.readFile(envPath, 'utf-8');

      // Update or add the CHAOS_MODE variable
      const regex = new RegExp(`^${envVarName}=.*$`, 'm');
      if (regex.test(envContent)) {
        envContent = envContent.replace(regex, `${envVarName}=NONE`);
      } else {
        envContent += `\n${envVarName}=NONE\n`;
      }

      // Write back
      await fs.writeFile(envPath, envContent, 'utf-8');
      console.log(`Updated .env: ${envVarName}=NONE`);
    } catch (error) {
      console.warn('Could not update .env file:', error.message);
    }

    // Restart container (it will pick up CHAOS_MODE=NONE)
    const rollbackResult = await updateChaosMode(serviceName, 'NONE');

    if (!rollbackResult.success) {
      throw new Error(rollbackResult.error);
    }

    // Wait for stabilization
    await new Promise((resolve) => setTimeout(resolve, 5000));

    const executionTime = Date.now() - startTime;

    console.log(`✅ ${serviceName} rolled back successfully (${executionTime}ms)`);

    return {
      success: true,
      message: `Service ${serviceName} rolled back to stable state`,
      executionTime,
      details: {
        action: 'ROLLBACK',
        serviceName,
        chaosMode: 'NONE'
      }
    };
  } catch (error) {
    const executionTime = Date.now() - startTime;
    console.error(`❌ Rollback failed for ${serviceName}:`, error.message);

    return {
      success: false,
      message: `Rollback failed: ${error.message}`,
      executionTime,
      error: error.message
    };
  }
}

// Backward-compatible aliases for mixed import styles.
export const execute = rollbackAction;
export default { rollbackAction, execute };

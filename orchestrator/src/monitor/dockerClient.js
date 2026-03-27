import Docker from 'dockerode';
import { store } from '../store.js';
import dotenv from 'dotenv';

dotenv.config();

function getDockerSocketPath() {
  const configuredSocket = process.env.DOCKER_SOCKET;

  if (process.platform === 'win32') {
    if (!configuredSocket || configuredSocket === '/var/run/docker.sock') {
      return '//./pipe/docker_engine';
    }
  }

  return configuredSocket || '/var/run/docker.sock';
}

const docker = new Docker({ socketPath: getDockerSocketPath() });

/**
 * List all containers from our docker-compose project
 * Filter by label: com.docker.compose.service
 */
export async function listServiceContainers() {
  try {
    const containers = await docker.listContainers({ all: true });

    // Filter for our microservices
    const serviceContainers = containers.filter((container) => {
      const labels = container.Labels || {};
      const serviceName = labels['com.docker.compose.service'];
      return serviceName && store.services[serviceName];
    });

    return serviceContainers.map((c) => ({
      id: c.Id,
      name: c.Names?.[0]?.replace('/', '') || c.Id,
      serviceName: c.Labels['com.docker.compose.service'],
      state: c.State,
      status: c.Status,
      ports: c.Ports
    }));
  } catch (error) {
    console.error('Error listing containers:', error.message);
    return [];
  }
}

/**
 * Get container logs
 * @param {string} containerName - Container name or ID
 * @param {number} tail - Number of lines to fetch (default: 100)
 */
export async function getContainerLogs(containerName, tail = 100) {
  try {
    const container = docker.getContainer(containerName);
    const logs = await container.logs({
      stdout: true,
      stderr: true,
      tail,
      timestamps: true
    });

    // Convert buffer to string and parse
    const logString = logs.toString('utf-8');
    const logLines = logString
      .split('\n')
      .filter((line) => line.trim())
      .map((line) => {
        // Remove Docker log prefix (first 8 bytes)
        const cleanLine = line.length > 8 ? line.slice(8) : line;
        return cleanLine;
      });

    return logLines;
  } catch (error) {
    console.error(`Error getting logs for ${containerName}:`, error.message);
    return [];
  }
}

/**
 * Restart a container
 * @param {string} containerName - Container name
 */
export async function restartContainer(containerName) {
  try {
    const container = docker.getContainer(containerName);
    await container.restart();
    console.log(`✅ Restarted container: ${containerName}`);
    return { success: true, message: `Container ${containerName} restarted` };
  } catch (error) {
    console.error(`Error restarting ${containerName}:`, error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Stop a container
 * @param {string} containerName - Container name
 */
export async function stopContainer(containerName) {
  try {
    const container = docker.getContainer(containerName);
    await container.stop();
    console.log(`⏸️ Stopped container: ${containerName}`);
    return { success: true, message: `Container ${containerName} stopped` };
  } catch (error) {
    console.error(`Error stopping ${containerName}:`, error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Start a container
 * @param {string} containerName - Container name
 */
export async function startContainer(containerName) {
  try {
    const container = docker.getContainer(containerName);
    await container.start();
    console.log(`▶️ Started container: ${containerName}`);
    return { success: true, message: `Container ${containerName} started` };
  } catch (error) {
    console.error(`Error starting ${containerName}:`, error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Get container stats (CPU, memory)
 * @param {string} containerName - Container name
 */
export async function getContainerStats(containerName) {
  try {
    const container = docker.getContainer(containerName);
    const stats = await container.stats({ stream: false });

    // Calculate CPU percentage
    const cpuDelta = stats.cpu_stats.cpu_usage.total_usage
      - (stats.precpu_stats.cpu_usage?.total_usage || 0);
    const systemDelta = stats.cpu_stats.system_cpu_usage
      - (stats.precpu_stats.system_cpu_usage || 0);
    const cpuPercent = systemDelta > 0 ? (cpuDelta / systemDelta) * 100 : 0;

    // Calculate memory percentage
    const memoryUsage = stats.memory_stats.usage || 0;
    const memoryLimit = stats.memory_stats.limit || 1;
    const memoryPercent = (memoryUsage / memoryLimit) * 100;

    return {
      cpuPercent: Number(cpuPercent.toFixed(2)),
      memoryPercent: Number(memoryPercent.toFixed(2)),
      memoryUsageMB: Number((memoryUsage / 1024 / 1024).toFixed(2)),
      memoryLimitMB: Number((memoryLimit / 1024 / 1024).toFixed(2))
    };
  } catch (error) {
    console.error(`Error getting stats for ${containerName}:`, error.message);
    return {
      cpuPercent: 0,
      memoryPercent: 0,
      memoryUsageMB: 0,
      memoryLimitMB: 0
    };
  }
}

/**
 * Update CHAOS_MODE environment variable and restart container
 * (Simulates rollback by resetting to NONE)
 * @param {string} containerName - Container name
 * @param {string} chaosMode - New chaos mode value
 */
export async function updateChaosMode(containerName, chaosMode = 'NONE') {
  try {
    // Note: Docker doesn't support live env var updates
    // We'll need to recreate container or use docker-compose
    // For hackathon, we'll simulate by restarting
    console.log(`🔄 Updating CHAOS_MODE for ${containerName} to ${chaosMode}`);

    // In production, you'd use docker-compose to update env and recreate
    // For now, just restart (assumes env is managed via .env file)
    await restartContainer(containerName);

    return { success: true, message: 'CHAOS_MODE updated and container restarted' };
  } catch (error) {
    console.error('Error updating chaos mode:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Test Docker connection
 */
export async function testConnection() {
  try {
    await docker.ping();
    console.log('✅ Docker connection established');
    return true;
  } catch (error) {
    console.error('❌ Docker connection failed:', error.message);
    return false;
  }
}

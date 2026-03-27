import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import Docker from 'dockerode';
import dotenv from 'dotenv';
import { store } from '../store.js';

dotenv.config();

const execFileAsync = promisify(execFile);

function getDockerSocketPath() {
  const configuredSocket = process.env.DOCKER_SOCKET;

  if (process.platform === 'win32') {
    if (!configuredSocket || configuredSocket === '/var/run/docker.sock') {
      return '//./pipe/docker_engine';
    }
  }

  return configuredSocket || '/var/run/docker.sock';
}

function getComposeWorkingDirectory() {
  const parentDir = path.resolve(process.cwd(), '..');
  return fs.existsSync(path.join(parentDir, 'docker-compose.yml')) ? parentDir : process.cwd();
}

function getChaosEnvVarName(serviceName) {
  return serviceName.toUpperCase().replace('-SERVICE', '_CHAOS_MODE');
}

const docker = new Docker({ socketPath: getDockerSocketPath() });

export async function listServiceContainers() {
  try {
    const containers = await docker.listContainers({ all: true });

    const serviceContainers = containers.filter((container) => {
      const labels = container.Labels || {};
      const serviceName = labels['com.docker.compose.service'];
      return serviceName && store.services[serviceName];
    });

    return serviceContainers.map((container) => ({
      id: container.Id,
      name: container.Names?.[0]?.replace('/', '') || container.Id,
      serviceName: container.Labels['com.docker.compose.service'],
      state: container.State,
      status: container.Status,
      ports: container.Ports
    }));
  } catch (error) {
    console.error('Error listing containers:', error.message);
    return [];
  }
}

export async function getContainerLogs(containerName, tail = 100) {
  try {
    const container = docker.getContainer(containerName);
    const logs = await container.logs({
      stdout: true,
      stderr: true,
      tail,
      timestamps: true
    });

    return logs
      .toString('utf-8')
      .split('\n')
      .filter((line) => line.trim())
      .map((line) => (line.length > 8 ? line.slice(8) : line));
  } catch (error) {
    console.error(`Error getting logs for ${containerName}:`, error.message);
    return [];
  }
}

export async function restartContainer(containerName) {
  try {
    const container = docker.getContainer(containerName);
    await container.restart();
    return { success: true, message: `Container ${containerName} restarted` };
  } catch (error) {
    console.error(`Error restarting ${containerName}:`, error.message);
    return { success: false, error: error.message };
  }
}

export async function stopContainer(containerName) {
  try {
    const container = docker.getContainer(containerName);
    await container.stop();
    return { success: true, message: `Container ${containerName} stopped` };
  } catch (error) {
    console.error(`Error stopping ${containerName}:`, error.message);
    return { success: false, error: error.message };
  }
}

export async function startContainer(containerName) {
  try {
    const container = docker.getContainer(containerName);
    await container.start();
    return { success: true, message: `Container ${containerName} started` };
  } catch (error) {
    console.error(`Error starting ${containerName}:`, error.message);
    return { success: false, error: error.message };
  }
}

export async function getContainerStats(containerName) {
  try {
    const container = docker.getContainer(containerName);
    const stats = await container.stats({ stream: false });

    const cpuDelta = stats.cpu_stats.cpu_usage.total_usage
      - (stats.precpu_stats.cpu_usage?.total_usage || 0);
    const systemDelta = stats.cpu_stats.system_cpu_usage
      - (stats.precpu_stats.system_cpu_usage || 0);
    const cpuPercent = systemDelta > 0 ? (cpuDelta / systemDelta) * 100 : 0;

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

export async function recreateServiceWithChaosMode(serviceName, chaosMode = 'NONE') {
  const envVarName = getChaosEnvVarName(serviceName);

  try {
    const { stdout, stderr } = await execFileAsync(
      'docker',
      ['compose', 'up', '-d', '--no-deps', '--force-recreate', serviceName],
      {
        cwd: getComposeWorkingDirectory(),
        env: {
          ...process.env,
          [envVarName]: chaosMode
        },
        windowsHide: true
      }
    );

    if (stderr?.trim()) {
      console.warn(stderr.trim());
    }

    await new Promise((resolve) => setTimeout(resolve, 5000));

    return {
      success: true,
      message: `Recreated ${serviceName} with ${envVarName}=${chaosMode}`,
      stdout: stdout?.trim() || ''
    };
  } catch (error) {
    const details = error.stderr?.trim() || error.stdout?.trim() || error.message;
    console.error(`Error recreating ${serviceName}:`, details);
    throw new Error(details);
  }
}

export async function updateChaosMode(serviceName, chaosMode = 'NONE') {
  return recreateServiceWithChaosMode(serviceName, chaosMode);
}

export async function testConnection() {
  try {
    await docker.ping();
    return true;
  } catch (error) {
    console.error('Docker connection failed:', error.message);
    return false;
  }
}

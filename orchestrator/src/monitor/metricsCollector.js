import axios from 'axios';
import dotenv from 'dotenv';
import { store, recordMetricHistory } from '../store.js';
import { listServiceContainers, getContainerStats } from './dockerClient.js';
import { detectAnomalies } from '../detector/anomalyDetector.js';
import { broadcastDashboardSnapshot } from '../api/websocket.js';

dotenv.config();

const POLLING_INTERVAL = parseInt(process.env.POLLING_INTERVAL, 10) || 5000;

const SERVICE_PORTS = {
  'payment-service': 3001,
  'auth-service': 3002,
  'inventory-service': 3003,
  'notification-service': 3004
};

async function pollHealth(port) {
  try {
    const response = await axios.get(`http://localhost:${port}/health`, { timeout: 3000 });
    return {
      status: 'healthy',
      data: response.data,
      timestamp: new Date()
    };
  } catch (error) {
    return {
      status: 'unhealthy',
      error: error.response?.data?.error || error.message,
      timestamp: new Date()
    };
  }
}

async function pollMetrics(port) {
  try {
    const response = await axios.get(`http://localhost:${port}/metrics`, { timeout: 3000 });
    return {
      success: true,
      metrics: response.data,
      timestamp: new Date()
    };
  } catch (error) {
    return {
      success: false,
      error: error.message,
      timestamp: new Date()
    };
  }
}

async function pollAllServices() {
  const containers = await listServiceContainers();

  for (const [serviceName, serviceData] of Object.entries(store.services)) {
    const port = SERVICE_PORTS[serviceName];
    if (!port) {
      continue;
    }

    const health = await pollHealth(port);
    const metrics = await pollMetrics(port);
    const containerInfo = containers.find((container) => container.serviceName === serviceName) || null;
    const containerStats = containerInfo ? await getContainerStats(containerInfo.name) : null;

    store.services[serviceName] = {
      ...serviceData,
      status: health.status,
      lastCheck: health.timestamp,
      healthData: health.data || null,
      metrics: metrics.success ? metrics.metrics : null,
      containerInfo,
      containerStats
    };

    recordMetricHistory(serviceName, {
      timestamp: health.timestamp.toISOString(),
      status: health.status,
      errorRate: metrics.success ? Number(metrics.metrics?.errorRate || 0) : 0,
      responseTime: metrics.success ? Number(metrics.metrics?.avgLatency || 0) : 0,
      cpuPercent: Number(containerStats?.cpuPercent ?? metrics.metrics?.cpuPercent ?? 0),
      memoryPercent: Number(containerStats?.memoryPercent ?? metrics.metrics?.memoryPercent ?? 0),
      requestCount: metrics.success ? Number(metrics.metrics?.requestCount || 0) : 0,
      errorCount: metrics.success ? Number(metrics.metrics?.errorCount || 0) : 0
    });
  }

  detectAnomalies();
  broadcastDashboardSnapshot('services-polled');
}

export function startMonitoring() {
  pollAllServices();
  const intervalId = setInterval(pollAllServices, POLLING_INTERVAL);

  process.on('SIGINT', () => {
    clearInterval(intervalId);
  });

  return intervalId;
}

export function getCurrentStatus() {
  return store.services;
}

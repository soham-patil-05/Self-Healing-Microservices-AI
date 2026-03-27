import axios from 'axios';
import { store, broadcastUpdate } from '../store.js';
import { wss } from '../index.js';
import { listServiceContainers, getContainerStats } from './dockerClient.js';
import { detectAnomalies } from '../detector/anomalyDetector.js';
import dotenv from 'dotenv';

dotenv.config();

const POLLING_INTERVAL = parseInt(process.env.POLLING_INTERVAL) || 5000;

const SERVICE_PORTS = {
  'payment-service': 3001,
  'auth-service': 3002,
  'inventory-service': 3003,
  'notification-service': 3004
};

/**
 * Poll a single service's health endpoint
 */
async function pollHealth(serviceName, port) {
  try {
    const response = await axios.get(`http://localhost:${port}/health`, {
      timeout: 3000
    });

    return {
      status: 'healthy',
      data: response.data,
      timestamp: new Date()
    };
  } catch (error) {
    if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
      return {
        status: 'unhealthy',
        error: 'Service unreachable',
        timestamp: new Date()
      };
    }

    // HTTP error (4xx, 5xx)
    return {
      status: 'unhealthy',
      error: error.response?.data?.error || error.message,
      timestamp: new Date()
    };
  }
}

/**
 * Poll a single service's metrics endpoint
 */
async function pollMetrics(serviceName, port) {
  try {
    const response = await axios.get(`http://localhost:${port}/metrics`, {
      timeout: 3000
    });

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

/**
 * Poll all services
 */
async function pollAllServices() {
  console.log('📊 Polling all services...');

  // Get container info from Docker
  const containers = await listServiceContainers();

  // Poll each service
  for (const [serviceName, serviceData] of Object.entries(store.services)) {
    const port = SERVICE_PORTS[serviceName];
    if (!port) {
      continue;
    }

    // Get health
    const health = await pollHealth(serviceName, port);

    // Get metrics
    const metrics = await pollMetrics(serviceName, port);

    // Get container stats
    const container = containers.find((c) => c.serviceName === serviceName);
    let containerStats = null;
    if (container) {
      containerStats = await getContainerStats(container.name);
    }

    // Update store
    store.services[serviceName] = {
      ...serviceData,
      status: health.status,
      lastCheck: health.timestamp,
      healthData: health.data,
      metrics: metrics.success ? metrics.metrics : null,
      containerInfo: container || null,
      containerStats
    };
  }

  // Run anomaly detection after metrics/state updates
  try {
    detectAnomalies();
  } catch (error) {
    console.error('Error running anomaly detection:', error.message);
  }

  // Broadcast to frontend
  broadcastUpdate('services-update', store.services);
  broadcastToFrontend('services-update', store.services);
}

/**
 * Broadcast updates to all connected WebSocket clients
 */
function broadcastToFrontend(type, data) {
  if (!wss) {
    return;
  }

  const message = JSON.stringify({ type, data, timestamp: new Date() });

  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      // OPEN
      client.send(message);
    }
  });
}

/**
 * Start the polling loop
 */
export function startMonitoring() {
  console.log(`🚀 Starting metrics collection (interval: ${POLLING_INTERVAL}ms)`);

  // Initial poll
  pollAllServices();

  // Set up interval
  const intervalId = setInterval(pollAllServices, POLLING_INTERVAL);

  // Handle graceful shutdown
  process.on('SIGINT', () => {
    console.log('Stopping metrics collection...');
    clearInterval(intervalId);
  });

  return intervalId;
}

/**
 * Get current service status (for API endpoints)
 */
export function getCurrentStatus() {
  return store.services;
}

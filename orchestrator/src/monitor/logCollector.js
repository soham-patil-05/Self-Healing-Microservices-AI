import { Kafka } from 'kafkajs';
import { store } from '../store.js';
import { wss } from '../index.js';
import dotenv from 'dotenv';

dotenv.config();

const kafka = new Kafka({
  clientId: 'orchestrator',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092']
});

const consumer = kafka.consumer({
  groupId: process.env.KAFKA_GROUP_ID || 'orchestrator-group'
});

// Circular buffer for logs (max 1000 entries)
const LOG_BUFFER_SIZE = 1000;

/**
 * Process incoming log message from Kafka
 */
function processLogMessage(message) {
  try {
    const logEntry = JSON.parse(message.value.toString());

    // Add to buffer
    store.logBuffer.push({
      ...logEntry,
      kafkaTimestamp: new Date(parseInt(message.timestamp, 10)),
      offset: message.offset,
      partition: message.partition
    });

    // Maintain buffer size
    if (store.logBuffer.length > LOG_BUFFER_SIZE) {
      store.logBuffer.shift();
    }

    // Check for error logs (trigger alerts)
    if (logEntry.level === 'ERROR') {
      const alert = {
        id: `alert-${Date.now()}`,
        serviceName: logEntry.serviceName,
        severity: 'HIGH',
        message: logEntry.message,
        timestamp: new Date(),
        metadata: logEntry.metadata
      };

      store.alerts.unshift(alert);

      // Keep only last 100 alerts
      if (store.alerts.length > 100) {
        store.alerts.pop();
      }

      // Broadcast alert to frontend
      broadcastToFrontend('alert', alert);
    }
  } catch (error) {
    console.error('Error processing log message:', error);
  }
}

/**
 * Start Kafka consumer
 */
export async function startLogCollection() {
  try {
    console.log('🔌 Connecting to Kafka...');
    await consumer.connect();

    console.log('📥 Subscribing to service-logs topic...');
    await consumer.subscribe({
      topic: process.env.KAFKA_TOPIC || 'service-logs',
      fromBeginning: false
    });

    console.log('✅ Kafka consumer ready');

    await consumer.run({
      eachMessage: async ({ topic, partition, message }) => {
        const kafkaMessage = {
          ...message,
          partition,
          topic
        };
        processLogMessage(kafkaMessage);
      }
    });
  } catch (error) {
    console.error('❌ Kafka consumer error:', error);
    // Retry after 10 seconds
    setTimeout(startLogCollection, 10000);
  }
}

/**
 * Get logs for a specific service
 * @param {string} serviceName - Service name
 * @param {number} limit - Max number of logs (default: 50)
 * @param {string} level - Filter by log level (optional)
 */
export function getServiceLogs(serviceName, limit = 50, level = null) {
  let logs = store.logBuffer.filter((log) => log.serviceName === serviceName);

  if (level) {
    logs = logs.filter((log) => log.level === level);
  }

  // Return most recent logs
  return logs.slice(-limit).reverse();
}

/**
 * Get error logs for a service in the last N minutes
 * @param {string} serviceName - Service name
 * @param {number} minutes - Time window in minutes (default: 5)
 */
export function getRecentErrors(serviceName, minutes = 5) {
  const cutoffTime = new Date(Date.now() - minutes * 60 * 1000);

  return store.logBuffer.filter(
    (log) =>
      log.serviceName === serviceName
      && log.level === 'ERROR'
      && new Date(log.timestamp) > cutoffTime
  );
}

/**
 * Get log context around a specific timestamp
 * Useful for AI analysis - provides logs before and after an incident
 */
export function getLogContext(serviceName, timestamp, windowSeconds = 30) {
  const targetTime = new Date(timestamp);
  const startTime = new Date(targetTime.getTime() - windowSeconds * 1000);
  const endTime = new Date(targetTime.getTime() + windowSeconds * 1000);

  return store.logBuffer
    .filter(
      (log) =>
        log.serviceName === serviceName
        && new Date(log.timestamp) >= startTime
        && new Date(log.timestamp) <= endTime
    )
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
}

/**
 * Search logs by pattern
 * @param {string} serviceName - Service name
 * @param {string} pattern - Search pattern (regex supported)
 * @param {number} limit - Max results
 */
export function searchLogs(serviceName, pattern, limit = 50) {
  const regex = new RegExp(pattern, 'i');

  return store.logBuffer
    .filter((log) => log.serviceName === serviceName && regex.test(log.message))
    .slice(-limit)
    .reverse();
}

/**
 * Broadcast to frontend via WebSocket
 */
function broadcastToFrontend(type, data) {
  if (!wss) {
    return;
  }

  const message = JSON.stringify({ type, data, timestamp: new Date() });

  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.send(message);
    }
  });
}

/**
 * Stop Kafka consumer (cleanup)
 */
export async function stopLogCollection() {
  try {
    await consumer.disconnect();
    console.log('Kafka consumer disconnected');
  } catch (error) {
    console.error('Error disconnecting Kafka consumer:', error);
  }
}

// Handle graceful shutdown
process.on('SIGINT', async () => {
  await stopLogCollection();
});

import dotenv from 'dotenv';
import { Kafka } from 'kafkajs';
import { store, pushEvent } from '../store.js';
import { broadcast, broadcastDashboardSnapshot } from '../api/websocket.js';

dotenv.config();

const kafka = new Kafka({
  clientId: 'orchestrator',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092']
});

const consumer = kafka.consumer({
  groupId: process.env.KAFKA_GROUP_ID || 'orchestrator-group'
});

const LOG_BUFFER_SIZE = 1000;

function normalizeLogEntry(logEntry, message) {
  return {
    ...logEntry,
    kafkaTimestamp: new Date(parseInt(message.timestamp, 10)).toISOString(),
    offset: message.offset,
    partition: message.partition
  };
}

function processLogMessage(message) {
  try {
    const logEntry = JSON.parse(message.value.toString());
    const normalizedEntry = normalizeLogEntry(logEntry, message);

    store.logBuffer.push(normalizedEntry);

    if (store.logBuffer.length > LOG_BUFFER_SIZE) {
      store.logBuffer.shift();
    }

    broadcast('service-log', normalizedEntry, 'log-received');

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
      if (store.alerts.length > 100) {
        store.alerts.pop();
      }

      pushEvent('ALERT', logEntry.message, logEntry.serviceName, logEntry.metadata || {});
      broadcastDashboardSnapshot('error-log-received');

      import('../detector/anomalyDetector.js')
        .then(({ detectAnomalies }) => {
          detectAnomalies();
        })
        .catch((error) => {
          console.error('Error triggering anomaly detection from log stream:', error.message);
        });
    }
  } catch (error) {
    console.error('Error processing log message:', error.message);
  }
}

export async function startLogCollection() {
  try {
    await consumer.connect();
    await consumer.subscribe({
      topic: process.env.KAFKA_TOPIC || 'service-logs',
      fromBeginning: false
    });

    await consumer.run({
      eachMessage: async ({ topic, partition, message }) => {
        processLogMessage({
          ...message,
          topic,
          partition
        });
      }
    });
  } catch (error) {
    console.error('Kafka consumer error:', error.message);
    setTimeout(startLogCollection, 10000);
  }
}

export function getServiceLogs(serviceName, limit = 50, level = null) {
  let logs = store.logBuffer.filter((log) => log.serviceName === serviceName);

  if (level) {
    logs = logs.filter((log) => log.level === level);
  }

  return logs.slice(-limit).reverse();
}

export function getRecentErrors(serviceName, minutes = 5) {
  const cutoffTime = new Date(Date.now() - minutes * 60 * 1000);

  return store.logBuffer.filter(
    (log) =>
      log.serviceName === serviceName
      && log.level === 'ERROR'
      && new Date(log.timestamp) > cutoffTime
  );
}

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

export function searchLogs(serviceName, pattern, limit = 50) {
  const regex = new RegExp(pattern, 'i');

  return store.logBuffer
    .filter((log) => log.serviceName === serviceName && regex.test(log.message))
    .slice(-limit)
    .reverse();
}

export async function stopLogCollection() {
  try {
    await consumer.disconnect();
  } catch (error) {
    console.error('Error disconnecting Kafka consumer:', error.message);
  }
}

process.on('SIGINT', async () => {
  await stopLogCollection();
});

const express = require('express');
const { Kafka } = require('kafkajs');
const winston = require('winston');
const {
  getChaosMode,
  shouldFailRequest,
  getInjectedLatency,
  getInjectedMetrics,
  simulateCrash
} = require('./simulator');

const SERVICE_NAME = process.env.SERVICE_NAME || 'inventory-service';
const PORT = Number(process.env.PORT || 3003);
const KAFKA_BROKER = process.env.KAFKA_BROKER || 'kafka:9092';
const KAFKA_TOPIC = process.env.KAFKA_TOPIC || 'service-logs';

const app = express();
app.use(express.json());

const metrics = {
  requestCount: 0,
  errorCount: 0,
  totalLatency: 0,
  lastHealthCheck: new Date(),
  cpuPercent: 0,
  memoryPercent: 0,
  errorRate: 0,
  avgLatency: 0
};

const logBuffer = [];
const LOG_BUFFER_MAX = 500;

const stockStore = new Map();

const consoleLogger = winston.createLogger({
  level: 'debug',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [new winston.transports.Console()]
});

const kafka = new Kafka({
  clientId: `${SERVICE_NAME}-client`,
  brokers: [KAFKA_BROKER]
});

const producer = kafka.producer();
let kafkaConnected = false;

function pushLogToBuffer(entry) {
  logBuffer.push(entry);
  if (logBuffer.length > LOG_BUFFER_MAX) {
    logBuffer.shift();
  }
}

function logEvent(level, message, metadata = {}) {
  const normalizedLevel = String(level || 'INFO').toUpperCase();

  const payload = {
    serviceName: SERVICE_NAME,
    timestamp: new Date().toISOString(),
    level: normalizedLevel,
    message,
    metadata
  };

  pushLogToBuffer(payload);

  const winstonLevel = normalizedLevel === 'ERROR'
    ? 'error'
    : normalizedLevel === 'WARN'
      ? 'warn'
      : normalizedLevel === 'DEBUG'
        ? 'debug'
        : 'info';

  consoleLogger.log({
    level: winstonLevel,
    message,
    serviceName: SERVICE_NAME,
    metadata
  });

  if (!kafkaConnected) {
    return;
  }

  try {
    producer
      .send({
        topic: KAFKA_TOPIC,
        messages: [{ value: JSON.stringify(payload) }]
      })
      .catch((error) => {
        consoleLogger.warn('Kafka log send failed', {
          serviceName: SERVICE_NAME,
          error: error.message
        });
      });
  } catch (error) {
    consoleLogger.warn('Kafka send invocation failed', {
      serviceName: SERVICE_NAME,
      error: error.message
    });
  }
}

function updateBaseMetricsFromCounters() {
  const calculatedErrorRate = ((metrics.errorCount / metrics.requestCount) * 100) || 0;
  const calculatedAvgLatency = (metrics.totalLatency / metrics.requestCount) || 0;

  metrics.errorRate = Number(calculatedErrorRate.toFixed(2));
  metrics.avgLatency = Number(calculatedAvgLatency.toFixed(2));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomQuantity() {
  return Math.floor(Math.random() * 101);
}

function getOrCreateStock(productId) {
  if (!stockStore.has(productId)) {
    stockStore.set(productId, {
      productId,
      quantity: randomQuantity(),
      lastUpdated: new Date().toISOString()
    });
  }
  return stockStore.get(productId);
}

async function applyRequestChaos(mode) {
  const injectedLatency = getInjectedLatency(mode);
  if (injectedLatency > 0) {
    await sleep(injectedLatency);
  }

  return shouldFailRequest(mode, 0.35);
}

app.get('/health', (req, res) => {
  const mode = getChaosMode();
  metrics.lastHealthCheck = new Date();

  if (simulateCrash(mode)) {
    logEvent('INFO', 'Health check failed: CRASH mode active', { mode });
    return res.status(500).json({
      status: 'unhealthy',
      error: 'Service crashed'
    });
  }

  logEvent('INFO', 'Health check passed', { mode });
  return res.status(200).json({
    status: 'healthy',
    service: SERVICE_NAME,
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

app.get('/metrics', (req, res) => {
  const mode = getChaosMode();

  updateBaseMetricsFromCounters();

  const injected = getInjectedMetrics(mode);
  metrics.cpuPercent = injected.cpuPercent;
  metrics.memoryPercent = injected.memoryPercent;

  if (mode === 'HIGH_LATENCY') {
    metrics.avgLatency = Number((2500 + Math.random() * 500).toFixed(2));
  }

  if (mode === 'HIGH_ERROR_RATE') {
    metrics.errorRate = Number((35 + Math.random() * 5).toFixed(2));
  }

  if (mode === 'CPU_SPIKE') {
    metrics.cpuPercent = Math.floor(90 + Math.random() * 6);
  }

  if (mode === 'MEMORY_SPIKE') {
    metrics.memoryPercent = Math.floor(92 + Math.random() * 7);
  }

  logEvent('DEBUG', 'Metrics fetched', {
    mode,
    requestCount: metrics.requestCount,
    errorCount: metrics.errorCount,
    trackedProducts: stockStore.size
  });

  return res.status(200).json({
    ...metrics,
    service: SERVICE_NAME,
    chaosMode: mode,
    trackedProducts: stockStore.size,
    timestamp: new Date().toISOString()
  });
});

app.get('/logs', (req, res) => {
  const last50 = logBuffer.slice(-50).map((entry) => ({
    timestamp: entry.timestamp,
    level: entry.level,
    message: entry.message
  }));

  return res.status(200).json({
    service: SERVICE_NAME,
    count: last50.length,
    logs: last50
  });
});

app.get('/stock/:productId', async (req, res) => {
  const mode = getChaosMode();
  const start = Date.now();
  const { productId } = req.params;

  if (simulateCrash(mode)) {
    metrics.requestCount += 1;
    metrics.errorCount += 1;
    updateBaseMetricsFromCounters();

    logEvent('ERROR', 'Stock lookup failed because service is in CRASH mode', {
      mode,
      productId
    });

    return res.status(500).json({
      success: false,
      error: 'Service crashed',
      service: SERVICE_NAME
    });
  }

  try {
    metrics.requestCount += 1;

    const failed = await applyRequestChaos(mode);
    const latency = Date.now() - start;
    metrics.totalLatency += latency;

    if (failed) {
      metrics.errorCount += 1;
      updateBaseMetricsFromCounters();

      logEvent('ERROR', 'Stock lookup failed due to injected error', {
        mode,
        productId,
        latency
      });

      return res.status(500).json({
        success: false,
        error: 'Stock lookup failed',
        service: SERVICE_NAME,
        latency
      });
    }

    const stock = getOrCreateStock(productId);
    updateBaseMetricsFromCounters();

    logEvent('INFO', 'Stock fetched', {
      mode,
      productId,
      quantity: stock.quantity,
      latency
    });

    return res.status(200).json(stock);
  } catch (error) {
    metrics.errorCount += 1;
    updateBaseMetricsFromCounters();

    logEvent('ERROR', 'Unexpected error in stock lookup', {
      mode,
      productId,
      error: error.message
    });

    return res.status(500).json({
      success: false,
      error: 'Internal server error',
      service: SERVICE_NAME
    });
  }
});

app.post('/update-stock', async (req, res) => {
  const mode = getChaosMode();
  const start = Date.now();
  const { productId, quantity } = req.body || {};

  if (simulateCrash(mode)) {
    metrics.requestCount += 1;
    metrics.errorCount += 1;
    updateBaseMetricsFromCounters();

    logEvent('ERROR', 'Stock update failed because service is in CRASH mode', {
      mode,
      productId: productId || null
    });

    return res.status(500).json({
      success: false,
      error: 'Service crashed',
      service: SERVICE_NAME
    });
  }

  if (!productId || !Number.isFinite(quantity) || quantity < 0) {
    metrics.requestCount += 1;
    metrics.errorCount += 1;
    updateBaseMetricsFromCounters();

    logEvent('WARN', 'Stock update validation failed', {
      mode,
      productId: productId || null,
      quantity
    });

    return res.status(400).json({
      success: false,
      error: 'Invalid productId or quantity',
      service: SERVICE_NAME
    });
  }

  try {
    metrics.requestCount += 1;

    const failed = await applyRequestChaos(mode);
    const latency = Date.now() - start;
    metrics.totalLatency += latency;

    if (failed) {
      metrics.errorCount += 1;
      updateBaseMetricsFromCounters();

      logEvent('ERROR', 'Stock update failed due to injected error', {
        mode,
        productId,
        quantity,
        latency
      });

      return res.status(500).json({
        success: false,
        error: 'Failed to update stock',
        service: SERVICE_NAME,
        latency
      });
    }

    const updated = {
      productId,
      quantity,
      lastUpdated: new Date().toISOString()
    };
    stockStore.set(productId, updated);
    updateBaseMetricsFromCounters();

    logEvent('INFO', 'Stock updated', {
      mode,
      productId,
      quantity,
      latency
    });

    return res.status(200).json(updated);
  } catch (error) {
    metrics.errorCount += 1;
    updateBaseMetricsFromCounters();

    logEvent('ERROR', 'Unexpected error in stock update', {
      mode,
      productId: productId || null,
      error: error.message
    });

    return res.status(500).json({
      success: false,
      error: 'Internal server error',
      service: SERVICE_NAME
    });
  }
});

let server;

async function startServer() {
  try {
    await producer.connect();
    kafkaConnected = true;
    consoleLogger.info('Kafka producer connected', { serviceName: SERVICE_NAME });
  } catch (error) {
    kafkaConnected = false;
    consoleLogger.warn('Kafka producer connection failed, continuing without Kafka', {
      serviceName: SERVICE_NAME,
      error: error.message
    });
  }

  server = app.listen(PORT, () => {
    logEvent('INFO', 'Inventory service started', {
      port: PORT,
      kafkaBroker: KAFKA_BROKER,
      kafkaTopic: KAFKA_TOPIC,
      chaosMode: getChaosMode()
    });
  });
}

async function shutdown() {
  logEvent('WARN', 'Received SIGTERM, shutting down service', {});

  if (server) {
    server.close(() => {
      consoleLogger.info('HTTP server closed', { serviceName: SERVICE_NAME });
    });
  }

  if (kafkaConnected) {
    try {
      await producer.disconnect();
      consoleLogger.info('Kafka producer disconnected', { serviceName: SERVICE_NAME });
    } catch (error) {
      consoleLogger.warn('Error while disconnecting Kafka producer', {
        serviceName: SERVICE_NAME,
        error: error.message
      });
    }
  }

  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

startServer();

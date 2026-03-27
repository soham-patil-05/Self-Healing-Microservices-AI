const express = require('express');
const simulator = require('./simulator');

const app = express();
app.use(express.json());

const PORT        = process.env.PORT        || 3001;
const SERVICE_NAME = process.env.SERVICE_NAME || 'payment-service';

let requestCount = 0;
let errorCount   = 0;
const startTime  = Date.now();

// Middleware: apply latency injection based on CHAOS_MODE
app.use((req, res, next) => {
  const delay = simulator.getState().responseDelay;
  if (delay > 0) return setTimeout(next, delay);
  next();
});

// Simulated business endpoint
app.get('/process', (req, res) => {
  requestCount++;
  const { shouldError } = simulator.getState();
  if (shouldError) {
    errorCount++;
    return res.status(500).json({ error: 'Internal service error', service: SERVICE_NAME });
  }
  res.json({ success: true, service: SERVICE_NAME });
});

// Health check
app.get('/health', (req, res) => {
  const { status } = simulator.getState();
  res.status(status === 'CRASHED' ? 500 : 200).json({
    status,
    service: SERVICE_NAME,
    uptime: Math.floor((Date.now() - startTime) / 1000),
  });
});

// Metrics — consumed by orchestrator every 5 seconds
app.get('/metrics', (req, res) => {
  const state = simulator.getState();
  const total  = requestCount || 1;
  res.json({
    serviceName:   SERVICE_NAME,
    status:        state.status,
    errorRate:     parseFloat(((errorCount / total) * 100).toFixed(2)),
    responseTime:  state.responseDelay,
    cpuPercent:    state.cpuPercent,
    memoryPercent: state.memoryPercent,
    requestCount,
    timestamp:     new Date().toISOString(),
  });
});

// Logs — recent log lines (orchestrator can also fetch via Docker API)
app.get('/logs', (req, res) => {
  res.json({ logs: simulator.getLogs() });
});

// Runtime failure injection — called by orchestrator's /api/inject-failure endpoint
app.post('/inject', (req, res) => {
  const { mode } = req.body;
  simulator.applyMode(mode);
  res.json({ ok: true, mode, service: SERVICE_NAME });
});

app.listen(PORT, () => {
  console.log(`[${SERVICE_NAME}] started on port ${PORT} | CHAOS_MODE=${process.env.CHAOS_MODE}`);
  simulator.applyMode(process.env.CHAOS_MODE || 'NONE');
});

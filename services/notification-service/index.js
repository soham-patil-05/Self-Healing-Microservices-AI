const express = require('express');
const simulator = require('./simulator');

const app = express();
app.use(express.json());

const PORT        = process.env.PORT        || 3004;
const SERVICE_NAME = process.env.SERVICE_NAME || 'notification-service';

let requestCount = 0;
let errorCount   = 0;
const startTime  = Date.now();

app.use((req, res, next) => {
  const delay = simulator.getState().responseDelay;
  if (delay > 0) return setTimeout(next, delay);
  next();
});

app.get('/process', (req, res) => {
  requestCount++;
  const { shouldError } = simulator.getState();
  if (shouldError) {
    errorCount++;
    return res.status(500).json({ error: 'Internal service error', service: SERVICE_NAME });
  }
  res.json({ success: true, service: SERVICE_NAME });
});

app.get('/health', (req, res) => {
  const { status } = simulator.getState();
  res.status(status === 'CRASHED' ? 500 : 200).json({
    status,
    service: SERVICE_NAME,
    uptime: Math.floor((Date.now() - startTime) / 1000),
  });
});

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

app.get('/logs', (req, res) => {
  res.json({ logs: simulator.getLogs() });
});

app.post('/inject', (req, res) => {
  const { mode } = req.body;
  simulator.applyMode(mode);
  res.json({ ok: true, mode, service: SERVICE_NAME });
});

app.listen(PORT, () => {
  console.log(`[${SERVICE_NAME}] started on port ${PORT} | CHAOS_MODE=${process.env.CHAOS_MODE}`);
  simulator.applyMode(process.env.CHAOS_MODE || 'NONE');
});

import express from 'express';
import dotenv from 'dotenv';
import { WebSocketServer } from 'ws';
import http from 'http';

dotenv.config();

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

app.use(express.json());

// Import modules (we'll create these next)
import { startMonitoring } from './monitor/metricsCollector.js';
import { startLogCollection } from './monitor/logCollector.js';
import { getServiceLogs } from './monitor/logCollector.js';
import { getAllIncidents } from './detector/anomalyDetector.js';
import apiRoutes from './api/routes.js';

// WebSocket connection handling
wss.on('connection', (ws) => {
  console.log('Frontend client connected');

  ws.on('close', () => {
    console.log('Frontend client disconnected');
  });
});

// API routes
app.use('/api', apiRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date() });
});

app.get('/api/debug/store', (req, res) => {
  res.json(store.services);
});

app.get('/api/debug/logs/:service', (req, res) => {
  const logs = getServiceLogs(req.params.service, 20);
  res.json(logs);
});

app.get('/api/incidents', (req, res) => {
  res.json(Array.from(store.incidents.values()));
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`🚀 Orchestrator running on http://localhost:${PORT}`);
  console.log(`📡 WebSocket server ready on ws://localhost:${PORT}/ws`);

  // Start monitoring (uncomment when modules ready)
  startMonitoring();
  startLogCollection();
});

// Export wss for other modules to broadcast updates
export { wss };

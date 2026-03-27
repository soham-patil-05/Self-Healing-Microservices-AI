import dotenv from 'dotenv';
import express from 'express';
import http from 'http';
import apiRoutes from './api/routes.js';
import { initWebSocket } from './api/websocket.js';
import { startMonitoring } from './monitor/metricsCollector.js';
import { startLogCollection } from './monitor/logCollector.js';
import { startChaosController } from './chaos/controller.js';

dotenv.config();

const app = express();
const server = http.createServer(app);

app.use(express.json());
app.use('/api', apiRoutes);

app.get('/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

initWebSocket(server);

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`Orchestrator running on http://localhost:${PORT}`);
  console.log(`WebSocket server ready on ws://localhost:${PORT}/ws`);

  startMonitoring();
  startLogCollection();
  startChaosController();
});

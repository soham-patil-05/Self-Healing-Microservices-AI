const express      = require('express');
const store        = require('../store');
const actionEngine = require('../recovery/actionEngine');
const docker       = require('../monitor/dockerClient');

const router = express.Router();

// Current metrics snapshot for all services
router.get('/status', (req, res) => {
  res.json({
    services:   store.metrics,
    incidents:  store.incidents,
    recoveries: store.recoveries,
  });
});

// Trigger a failure on a container (demo / testing)
router.post('/inject-failure', async (req, res) => {
  const { serviceName, mode } = req.body;
  const ports = { 'payment-service': 3001, 'auth-service': 3002,
                  'inventory-service': 3003, 'notification-service': 3004 };
  const port  = ports[serviceName];
  if (!port) return res.status(400).json({ error: 'Unknown service' });

  // Send to service's /inject endpoint (in-process, immediate)
  await fetch(`http://localhost:${port}/inject`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode }),
  });

  res.json({ ok: true, serviceName, mode });
});

// Apply AI-recommended fix (called when user clicks "Apply Fix" in dashboard)
router.post('/apply-fix/:incidentId', async (req, res) => {
  const incident = store.incidents.find(i => i.id === req.params.incidentId);
  if (!incident) return res.status(404).json({ error: 'Incident not found' });
  if (!incident.aiAnalysis) return res.status(400).json({ error: 'AI analysis not ready yet' });

  const result = await actionEngine.executeAction(incident, incident.aiAnalysis);
  res.json(result);
});

// Reset all services to healthy
router.post('/reset-all', async (req, res) => {
  const services = ['payment-service', 'auth-service', 'inventory-service', 'notification-service'];
  const ports    = [3001, 3002, 3003, 3004];
  await Promise.all(
    services.map((name, i) =>
      fetch(`http://localhost:${ports[i]}/inject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'NONE' }),
      }).catch(() => {}) // ignore if service is down
    )
  );
  res.json({ ok: true, reset: services });
});

function startServer(port) {
  const app = require('express')();
  const http = require('http').createServer(app);
  app.use(require('cors')());
  app.use(express.json());
  app.use('/api', router);
  require('./websocket').init(http);
  http.listen(port);
}

module.exports = { startServer };

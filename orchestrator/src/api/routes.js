import express from 'express';
import axios from 'axios';
import fs from 'fs/promises';
import path from 'path';
import { store, getDashboardSnapshot, getNormalizedIncidents, pushEvent } from '../store.js';
import { getIncident } from '../detector/anomalyDetector.js';
import { applyRecoveryAction, getRecoveryMode, setRecoveryMode } from '../recovery/actionEngine.js';
import { getServiceLogs } from '../monitor/logCollector.js';
import { broadcastDashboardSnapshot } from './websocket.js';

const router = express.Router();

const SERVICE_PORTS = {
  'payment-service': 3001,
  'auth-service': 3002,
  'inventory-service': 3003,
  'notification-service': 3004
};

async function updateChaosModes(nextModes) {
  const envPath = path.join(process.cwd(), '..', '.env');
  let envContent = await fs.readFile(envPath, 'utf-8');

  for (const [serviceName, mode] of Object.entries(nextModes)) {
    const envVarName = serviceName.toUpperCase().replace('-SERVICE', '_CHAOS_MODE');
    const regex = new RegExp(`^${envVarName}=.*$`, 'm');

    if (regex.test(envContent)) {
      envContent = envContent.replace(regex, `${envVarName}=${mode}`);
    } else {
      envContent += `\n${envVarName}=${mode}`;
    }
  }

  await fs.writeFile(envPath, envContent.endsWith('\n') ? envContent : `${envContent}\n`, 'utf-8');
}

async function getLiveServiceLogs(serviceName, limit) {
  const port = SERVICE_PORTS[serviceName];
  if (!port) {
    return [];
  }

  try {
    const response = await axios.get(`http://localhost:${port}/logs`, { timeout: 3000 });
    const logs = Array.isArray(response.data?.logs) ? response.data.logs : [];
    return logs.slice(-limit).reverse();
  } catch (error) {
    return [];
  }
}

router.get('/dashboard', (req, res) => {
  res.json(getDashboardSnapshot());
});

router.get('/status', (req, res) => {
  const snapshot = getDashboardSnapshot();
  res.json({
    services: snapshot.services,
    recoveryMode: snapshot.healingMode,
    timestamp: snapshot.timestamp
  });
});

router.get('/incidents', (req, res) => {
  let incidents = getNormalizedIncidents();

  if (req.query.status) {
    incidents = incidents.filter((incident) => incident.status === req.query.status);
  }

  res.json(incidents);
});

router.get('/incidents/:id', (req, res) => {
  const incident = getIncident(req.params.id);

  if (!incident) {
    return res.status(404).json({ error: 'Incident not found' });
  }

  const normalizedIncident = getNormalizedIncidents().find((item) => item.id === incident.id);
  return res.json(normalizedIncident);
});

router.post('/apply-fix/:id', async (req, res) => {
  const incidentId = req.params.id;
  const incident = getIncident(incidentId);

  if (!incident) {
    return res.status(404).json({ error: 'Incident not found' });
  }

  if (incident.status === 'RESOLVED' || incident.status === 'RECOVERY_FAILED') {
    return res.status(400).json({ error: 'Incident is no longer actionable' });
  }

  try {
    const result = await applyRecoveryAction(incidentId, true);
    return res.json({
      success: true,
      message: 'Recovery action executed',
      incident: getNormalizedIncidents().find((item) => item.id === incidentId),
      result
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.get('/recovery-log', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 50;

  res.json({
    log: store.recoveryLog.slice(0, limit).map((entry) => ({
      ...entry,
      executedAt: new Date(entry.executedAt).toISOString()
    })),
    total: store.recoveryLog.length
  });
});

router.get('/alerts', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 100;

  res.json({
    alerts: store.alerts.slice(0, limit).map((alert) => ({
      ...alert,
      timestamp: new Date(alert.timestamp).toISOString()
    })),
    total: store.alerts.length
  });
});

router.get('/logs/:service', async (req, res) => {
  const { service } = req.params;
  const limit = parseInt(req.query.limit, 10) || 50;
  const level = req.query.level || null;

  let logs = getServiceLogs(service, limit, level);

  if (logs.length === 0) {
    logs = await getLiveServiceLogs(service, limit);
  }

  return res.json({
    service,
    logs,
    count: logs.length
  });
});

router.get('/recovery-mode', (req, res) => {
  res.json({ mode: getRecoveryMode() });
});

router.post('/recovery-mode', async (req, res) => {
  const { mode } = req.body || {};

  try {
    setRecoveryMode(mode);

     if (mode === 'AUTO') {
      const pendingIncidentIds = Array.from(store.incidents.values())
        .filter(
          (incident) =>
            incident.status === 'AWAITING_ACTION'
            && incident.recommendedAction?.confidence === 'HIGH'
        )
        .map((incident) => incident.id);

      await Promise.allSettled(pendingIncidentIds.map((incidentId) => applyRecoveryAction(incidentId)));
    }

    pushEvent('RECOVERY', `Recovery mode changed to ${mode}`);
    broadcastDashboardSnapshot('recovery-mode-changed');

    return res.json({
      success: true,
      mode: getRecoveryMode()
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

router.post('/inject-failure', async (req, res) => {
  const { serviceName, mode } = req.body || {};

  if (!serviceName || !mode) {
    return res.status(400).json({ error: 'Missing serviceName or mode' });
  }

  const validModes = ['NONE', 'CRASH', 'HIGH_LATENCY', 'HIGH_ERROR_RATE', 'CPU_SPIKE', 'MEMORY_SPIKE'];
  if (!validModes.includes(mode)) {
    return res.status(400).json({ error: 'Invalid mode', validModes });
  }

  try {
    await updateChaosModes({ [serviceName]: mode });
    pushEvent('DETECTION', `Chaos mode set to ${mode} for ${serviceName}`, serviceName, { mode });
    broadcastDashboardSnapshot('failure-injected');

    return res.json({
      success: true,
      message: `Chaos mode set to ${mode} for ${serviceName}`,
      note: `Restart the service for changes to take effect: docker compose up -d ${serviceName}`
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.post('/reset-all', async (req, res) => {
  try {
    await updateChaosModes(
      Object.fromEntries(Object.keys(SERVICE_PORTS).map((serviceName) => [serviceName, 'NONE']))
    );
    pushEvent('RECOVERY', 'Reset all service chaos modes to NONE');
    broadcastDashboardSnapshot('reset-all');

    return res.json({
      success: true,
      message: 'All chaos modes reset to NONE',
      note: 'Restart the affected services for changes to take effect.'
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

export default router;

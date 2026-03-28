import express from 'express';
import axios from 'axios';
import { store, getDashboardSnapshot, getNormalizedIncidents, pushEvent } from '../store.js';
import { getIncident } from '../detector/anomalyDetector.js';
import { applyRecoveryAction, getRecoveryMode, setRecoveryMode } from '../recovery/actionEngine.js';
import { getServiceLogs } from '../monitor/logCollector.js';
import {
  CHAOS_MODES,
  clearChaosForService,
  injectChaosIntoService,
  isKnownServiceName,
  resetAllChaosModes
} from '../chaos/controller.js';
import { broadcastDashboardSnapshot } from './websocket.js';

const router = express.Router();

const SERVICE_PORTS = {
  'payment-service': 3001,
  'auth-service': 3002,
  'inventory-service': 3003,
  'notification-service': 3004
};

async function getLiveServiceLogs(serviceName, limit) {
  const port = SERVICE_PORTS[serviceName];
  if (!port) {
    return [];
  }

  try {
    const response = await axios.get(`http://localhost:${port}/logs`, { timeout: 3000 });
    const logs = Array.isArray(response.data?.logs) ? response.data.logs : [];
    return logs.slice(-limit).reverse().map((log) => ({
      serviceName,
      ...log
    }));
  } catch (error) {
    return [];
  }
}

function mergeLogs(bufferedLogs, liveLogs, limit, level = null) {
  const merged = [...bufferedLogs, ...liveLogs];
  const deduped = new Map();

  for (const log of merged) {
    const key = [log.timestamp, log.level, log.message].join('::');
    if (!deduped.has(key)) {
      deduped.set(key, log);
    }
  }

  return Array.from(deduped.values())
    .filter((log) => !level || log.level === level)
    .sort((left, right) => new Date(right.timestamp) - new Date(left.timestamp))
    .slice(0, limit);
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

  return res.json(getNormalizedIncidents().find((item) => item.id === incident.id));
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

  const bufferedLogs = getServiceLogs(service, limit, level);
  const liveLogs = await getLiveServiceLogs(service, limit);
  const logs = mergeLogs(bufferedLogs, liveLogs, limit, level);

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

  if (!isKnownServiceName(serviceName)) {
    return res.status(400).json({ error: `Unknown service: ${serviceName}` });
  }

  if (!CHAOS_MODES.includes(mode)) {
    return res.status(400).json({ error: 'Invalid mode', validModes: CHAOS_MODES });
  }

  const result = await injectChaosIntoService(serviceName, mode, 'manual');
  if (!result.success) {
    return res.status(result.reason === 'SERVICE_LOCKED' ? 409 : 500).json(result);
  }

  return res.json({
    success: true,
    message: `Injected ${result.chaosMode} into ${result.serviceName}`,
    serviceName: result.serviceName,
    chaosMode: result.chaosMode
  });
});

router.post('/reset-all', async (req, res) => {
  try {
    await resetAllChaosModes();
    pushEvent('RECOVERY', 'Reset all service chaos modes to NONE');
    broadcastDashboardSnapshot('reset-all');

    return res.json({
      success: true,
      message: 'All services were reconciled back to NONE chaos mode'
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

router.post('/resolve-service/:serviceName', async (req, res) => {
  if (!isKnownServiceName(req.params.serviceName)) {
    return res.status(400).json({ error: `Unknown service: ${req.params.serviceName}` });
  }

  try {
    const result = await clearChaosForService(req.params.serviceName, 'manual-resolve');
    return res.json(result);
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

export default router;

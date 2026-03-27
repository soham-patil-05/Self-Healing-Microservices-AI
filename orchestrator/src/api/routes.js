import express from 'express';
import { store } from '../store.js';
import { getAllIncidents, getIncident } from '../detector/anomalyDetector.js';
import { applyRecoveryAction, getRecoveryMode } from '../recovery/actionEngine.js';
import { getServiceLogs } from '../monitor/logCollector.js';
import fs from 'fs/promises';
import path from 'path';

const router = express.Router();

/**
 * GET /api/status
 * Get current status of all services
 */
router.get('/status', (req, res) => {
  res.json({
    services: store.services,
    recoveryMode: getRecoveryMode(),
    timestamp: new Date()
  });
});

/**
 * GET /api/incidents
 * Get all incidents (or filter by status)
 */
router.get('/incidents', (req, res) => {
  let incidents = getAllIncidents();

  // Filter by status if provided
  if (req.query.status) {
    incidents = incidents.filter((incident) => incident.status === req.query.status);
  }

  res.json(incidents);
});

/**
 * GET /api/incidents/:id
 * Get specific incident
 */
router.get('/incidents/:id', (req, res) => {
  const incident = getIncident(req.params.id);

  if (!incident) {
    return res.status(404).json({ error: 'Incident not found' });
  }

  return res.json(incident);
});

/**
 * POST /api/apply-fix/:id
 * Manually apply recovery action to an incident
 */
router.post('/apply-fix/:id', async (req, res) => {
  const incidentId = req.params.id;

  const incident = getIncident(incidentId);
  if (!incident) {
    return res.status(404).json({ error: 'Incident not found' });
  }

  if (incident.status === 'RESOLVED') {
    return res.status(400).json({ error: 'Incident already resolved' });
  }

  try {
    console.log(`📝 Manual action requested for ${incidentId}`);

    // Force apply action (bypass SUGGEST mode)
    const result = await applyRecoveryAction(incidentId, true);

    if (result.success === false && result.reason === 'SUGGEST_MODE') {
      // Should not happen with force=true, but handle anyway
      return res.status(400).json(result);
    }

    return res.json({
      success: true,
      message: 'Recovery action executed',
      incident: getIncident(incidentId),
      result
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/recovery-log
 * Get recovery action history
 */
router.get('/recovery-log', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 50;

  res.json({
    log: store.recoveryLog.slice(0, limit),
    total: store.recoveryLog.length
  });
});

/**
 * GET /api/alerts
 * Get recent alerts
 */
router.get('/alerts', (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 100;

  res.json({
    alerts: store.alerts.slice(0, limit),
    total: store.alerts.length
  });
});

/**
 * GET /api/logs/:service
 * Get logs for a specific service
 */
router.get('/logs/:service', (req, res) => {
  const { service } = req.params;
  const limit = parseInt(req.query.limit, 10) || 50;
  const level = req.query.level || null;

  const logs = getServiceLogs(service, limit, level);

  res.json({
    service,
    logs,
    count: logs.length
  });
});

/**
 * POST /api/inject-failure
 * Inject chaos mode for testing
 */
router.post('/inject-failure', async (req, res) => {
  const { serviceName, mode } = req.body;

  if (!serviceName || !mode) {
    return res.status(400).json({
      error: 'Missing serviceName or mode'
    });
  }

  const validModes = ['NONE', 'CRASH', 'HIGH_LATENCY', 'HIGH_ERROR_RATE', 'CPU_SPIKE', 'MEMORY_SPIKE'];
  if (!validModes.includes(mode)) {
    return res.status(400).json({
      error: 'Invalid mode',
      validModes
    });
  }

  try {
    // Update .env file
    const envPath = path.join(process.cwd(), '..', '.env');
    const envVarName = serviceName.toUpperCase().replace('-SERVICE', '_CHAOS_MODE');

    let envContent = await fs.readFile(envPath, 'utf-8');

    const regex = new RegExp(`^${envVarName}=.*$`, 'm');
    if (regex.test(envContent)) {
      envContent = envContent.replace(regex, `${envVarName}=${mode}`);
    } else {
      envContent += `\n${envVarName}=${mode}\n`;
    }

    await fs.writeFile(envPath, envContent, 'utf-8');

    console.log(`💉 Injected failure: ${serviceName} → ${mode}`);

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

export default router;

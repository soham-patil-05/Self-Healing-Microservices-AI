const store = require('../store');
const ws    = require('../api/websocket');

const handlers = {
  RESTART:          require('./actions/restart'),
  ROLLBACK:         require('./actions/rollback'),
  SCALE_UP:         require('./actions/scale'),
  ALERT_ONLY:       require('./actions/alertOnly'),
  INCREASE_TIMEOUT: require('./actions/alertOnly'),
};

async function executeAction(incident, aiAnalysis) {
  incident.status = 'RECOVERING';
  ws.broadcast('incident_update', incident);

  const handler = handlers[aiAnalysis.recommendedAction] || handlers.ALERT_ONLY;
  const t0      = Date.now();
  let result;

  try {
    result = await handler.execute(incident);
  } catch (err) {
    result = { success: false, detail: err.message };
  }

  const entry = {
    incidentId:            incident.id,
    serviceName:           incident.serviceName,
    action:                aiAnalysis.recommendedAction,
    executedAt:            new Date().toISOString(),
    result:                result.success ? 'SUCCESS' : 'FAILED',
    resolutionTimeSeconds: Math.round((Date.now() - t0) / 1000),
    detail:                result.detail,
    aiRootCause:           aiAnalysis.rootCause,
    aiConfidence:          aiAnalysis.confidence,
  };

  incident.status = result.success ? 'RESOLVED' : 'RECOVERY_FAILED';
  store.recoveries.push(entry);
  ws.broadcast('recovery', entry);

  return entry;
}

module.exports = { executeAction };

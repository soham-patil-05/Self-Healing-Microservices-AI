const { v4: uuid }    = require('uuid');
const { classify }    = require('./ruleEngine');
const { getRecentLogs } = require('../monitor/logCollector');
const store           = require('../store');
const ws              = require('../api/websocket');
const llm             = require('../ai/llmClient');

const openIncidents = new Map(); // serviceName → incidentId

async function evaluate(batch) {
  for (const metrics of batch) {
    const issues = classify(metrics);

    if (issues.length === 0) {
      // Service recovered — close open incident if any
      if (openIncidents.has(metrics.serviceName)) {
        const id = openIncidents.get(metrics.serviceName);
        const inc = store.incidents.find(i => i.id === id);
        if (inc && inc.status !== 'RESOLVED') {
          inc.status     = 'RESOLVED';
          inc.resolvedAt = new Date().toISOString();
          ws.broadcast('resolved', inc);
        }
        openIncidents.delete(metrics.serviceName);
      }
      continue;
    }

    // Skip if we already have an open incident for this service
    if (openIncidents.has(metrics.serviceName)) continue;

    const top  = issues[0]; // highest priority issue
    const logs = await getRecentLogs(metrics.serviceName, 20);

    const incident = {
      id:          uuid(),
      serviceName: metrics.serviceName,
      detectedAt:  new Date().toISOString(),
      failureType: top.type,
      severity:    top.severity,
      detail:      top.detail,
      status:      'DETECTED',
      metrics:     { ...metrics },
      recentLogs:  logs,
    };

    store.incidents.push(incident);
    openIncidents.set(metrics.serviceName, incident.id);

    ws.broadcast('alert', incident);

    // Kick off async AI analysis — does not block the polling loop
    llm.analyzeIncident(incident).catch(console.error);
  }
}

module.exports = { evaluate };

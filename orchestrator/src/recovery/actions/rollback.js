const docker = require('../../monitor/dockerClient');

async function execute(incident) {
  console.log(`[RECOVERY] Rolling back ${incident.serviceName} — resetting chaos state`);

  const ports = { 'payment-service': 3001, 'auth-service': 3002,
                  'inventory-service': 3003, 'notification-service': 3004 };
  const port  = ports[incident.serviceName];

  try {
    await fetch(`http://localhost:${port}/inject`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ mode: 'NONE' }),
    });
  } catch { /* service may be down; fall through to restart */ }

  await docker.restartContainer(incident.serviceName);
  await new Promise(r => setTimeout(r, 3000));

  return { success: true, detail: `${incident.serviceName} rolled back to stable state and restarted.` };
}

module.exports = { execute };

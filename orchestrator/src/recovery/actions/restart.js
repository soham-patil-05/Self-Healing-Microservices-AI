const docker = require('../../monitor/dockerClient');

const healthURLs = {
  'payment-service':      'http://localhost:3001/health',
  'auth-service':         'http://localhost:3002/health',
  'inventory-service':    'http://localhost:3003/health',
  'notification-service': 'http://localhost:3004/health',
};

async function execute(incident) {
  console.log(`[RECOVERY] docker restart ${incident.serviceName}`);
  await docker.restartContainer(incident.serviceName);

  // Poll /health until HEALTHY or timeout
  const url = healthURLs[incident.serviceName];
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 1000));
    try {
      const res  = await fetch(url);
      const body = await res.json();
      if (body.status === 'HEALTHY') {
        return { success: true, detail: `${incident.serviceName} restarted and health check passed in ${i + 1}s.` };
      }
    } catch { /* still booting */ }
  }
  return { success: false, detail: `${incident.serviceName} restarted but health check timed out.` };
}

module.exports = { execute };

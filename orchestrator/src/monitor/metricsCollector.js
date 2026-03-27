const store = require('../store');

// Service registry — orchestrator reaches containers via exposed localhost ports
const SERVICES = [
  { name: 'payment-service',      url: 'http://localhost:3001' },
  { name: 'auth-service',         url: 'http://localhost:3002' },
  { name: 'inventory-service',    url: 'http://localhost:3003' },
  { name: 'notification-service', url: 'http://localhost:3004' },
];

async function collectOnce() {
  const batch = [];

  for (const svc of SERVICES) {
    try {
      const controller = new AbortController();
      const tid = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(`${svc.url}/metrics`, { signal: controller.signal });
      clearTimeout(tid);

      const data = await res.json();
      batch.push({ ...data, reachable: true });
    } catch {
      batch.push({
        serviceName:   svc.name,
        status:        'UNREACHABLE',
        errorRate:     100,
        responseTime:  9999,
        cpuPercent:    0,
        memoryPercent: 0,
        reachable:     false,
        timestamp:     new Date().toISOString(),
      });
    }
  }

  // Save latest snapshot per service
  for (const m of batch) {
    if (!store.metrics[m.serviceName]) store.metrics[m.serviceName] = [];
    store.metrics[m.serviceName].push(m);
    if (store.metrics[m.serviceName].length > 60) store.metrics[m.serviceName].shift();
  }

  return batch;
}

module.exports = { collectOnce, SERVICES };

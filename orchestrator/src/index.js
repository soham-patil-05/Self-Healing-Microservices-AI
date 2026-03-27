require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

const { collectOnce } = require('./monitor/metricsCollector');
const { evaluate }    = require('./detector/anomalyDetector');
const { startServer } = require('./api/routes');

const POLL_INTERVAL = parseInt(process.env.POLL_INTERVAL_MS) || 5000;

async function poll() {
  const batch = await collectOnce();
  await evaluate(batch);
}

// Start polling loop
setInterval(poll, POLL_INTERVAL);
poll(); // immediate first run

// Start HTTP + WebSocket server
startServer(4000);
console.log('[Orchestrator] Running on http://localhost:4000');

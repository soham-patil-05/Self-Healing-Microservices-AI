// Chaos modes supported by this simulator:
// NONE, CRASH, HIGH_LATENCY, HIGH_ERROR_RATE, CPU_SPIKE, MEMORY_SPIKE

const STARTUP_CHAOS_MODE = String(process.env.CHAOS_MODE || 'NONE').toUpperCase();

function getChaosMode() {
  return STARTUP_CHAOS_MODE;
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Determines whether a request should fail under the active mode.
function shouldFailRequest(mode = getChaosMode(), errorRate = 0.35) {
  const currentMode = String(mode).toUpperCase();
  if (currentMode !== 'HIGH_ERROR_RATE') {
    return false;
  }

  const effectiveRate = Number.isFinite(errorRate) ? errorRate : 0.35;
  return Math.random() < effectiveRate;
}

// Returns injected network/application latency in milliseconds.
function getInjectedLatency(mode = getChaosMode()) {
  const currentMode = String(mode).toUpperCase();
  if (currentMode === 'HIGH_LATENCY') {
    return randomInt(2000, 3000);
  }
  return 0;
}

// Returns CPU and memory values based on chaos mode.
function getInjectedMetrics(mode = getChaosMode()) {
  const currentMode = String(mode).toUpperCase();

  if (currentMode === 'CPU_SPIKE') {
    return {
      cpuPercent: randomInt(90, 95),
      memoryPercent: randomInt(42, 68)
    };
  }

  if (currentMode === 'MEMORY_SPIKE') {
    return {
      cpuPercent: randomInt(20, 45),
      memoryPercent: randomInt(92, 98)
    };
  }

  return {
    cpuPercent: randomInt(20, 55),
    memoryPercent: randomInt(35, 70)
  };
}

// CRASH mode simulates a service outage.
function simulateCrash(mode = getChaosMode()) {
  return String(mode).toUpperCase() === 'CRASH';
}

module.exports = {
  getChaosMode,
  shouldFailRequest,
  getInjectedLatency,
  getInjectedMetrics,
  simulateCrash
};

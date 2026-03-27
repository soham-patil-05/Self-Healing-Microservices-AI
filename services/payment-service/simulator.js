const logBuffer = [];

function log(level, msg) {
  const line = `[${new Date().toISOString()}] [${level}] [${process.env.SERVICE_NAME}] ${msg}`;
  logBuffer.push(line);
  if (logBuffer.length > 100) logBuffer.shift();
  console.log(line);
}

// Mutable state — represents the current "health" of the service
const state = {
  status:        'HEALTHY',
  responseDelay: 50,
  cpuPercent:    10,
  memoryPercent: 30,
  shouldError:   false,
};

const modes = {
  NONE: () => {
    Object.assign(state, {
      status: 'HEALTHY', responseDelay: 50,
      cpuPercent: 10, memoryPercent: 30, shouldError: false,
    });
    log('INFO', 'Service running normally.');
  },

  CRASH: () => {
    Object.assign(state, {
      status: 'CRASHED', responseDelay: 0,
      cpuPercent: 0, memoryPercent: 0, shouldError: true,
    });
    log('FATAL', 'Service has crashed. All requests will fail.');
  },

  HIGH_LATENCY: () => {
    Object.assign(state, {
      status: 'DEGRADED', responseDelay: 4500,
      cpuPercent: 40, memoryPercent: 45, shouldError: false,
    });
    log('WARN', 'High latency mode active. Responses delayed by 4.5s.');
  },

  HIGH_ERROR_RATE: () => {
    Object.assign(state, {
      status: 'DEGRADED', responseDelay: 150,
      cpuPercent: 28, memoryPercent: 38, shouldError: Math.random() < 0.5,
    });
    log('ERROR', 'High error rate detected. ~50% of requests failing.');
  },

  CPU_SPIKE: () => {
    Object.assign(state, {
      status: 'DEGRADED', responseDelay: 300,
      cpuPercent: 94, memoryPercent: 50, shouldError: false,
    });
    log('WARN', 'CPU spike — usage at 94%.');
  },

  MEMORY_LEAK: () => {
    // Gradually increases memory usage every 8 seconds
    state.memoryPercent = Math.min(state.memoryPercent + 3, 98);
    state.status        = state.memoryPercent > 85 ? 'DEGRADED' : 'HEALTHY';
    log('WARN', `Memory usage climbing: ${state.memoryPercent}%`);
  },
};

let memoryLeakInterval = null;

function applyMode(mode = 'NONE') {
  if (memoryLeakInterval) { clearInterval(memoryLeakInterval); memoryLeakInterval = null; }
  (modes[mode] || modes.NONE)();
  if (mode === 'MEMORY_LEAK') {
    memoryLeakInterval = setInterval(() => modes.MEMORY_LEAK(), 8000);
  }
}

const getState  = () => ({ ...state });
const getLogs   = (n = 30) => logBuffer.slice(-n);

module.exports = { applyMode, getState, getLogs };

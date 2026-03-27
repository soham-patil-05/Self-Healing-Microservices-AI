import dotenv from 'dotenv';
import { SERVICE_NAMES, store, pushEvent } from '../store.js';
import { broadcastDashboardSnapshot } from '../api/websocket.js';
import { recreateServiceWithChaosMode } from '../monitor/dockerClient.js';

dotenv.config();

export const CHAOS_MODES = ['CRASH', 'HIGH_LATENCY', 'HIGH_ERROR_RATE', 'CPU_SPIKE', 'MEMORY_SPIKE'];

const CHAOS_SELECTION_INTERVAL = parseInt(process.env.CHAOS_SELECTION_INTERVAL, 10) || 45000;
const CHAOS_CONTROLLER_ENABLED = process.env.CHAOS_CONTROLLER_ENABLED !== 'false';

let chaosIntervalId = null;
let schedulerRunning = false;

function createInitialChaosRecord(serviceName) {
  return {
    serviceName,
    currentMode: 'NONE',
    pendingMode: 'NONE',
    locked: false,
    transitioning: false,
    activeIncidentId: null,
    source: 'initial',
    lastUpdatedAt: null,
    lastInjectedAt: null,
    lastResolvedAt: null
  };
}

function ensureChaosState() {
  if (!store.chaosState) {
    store.chaosState = new Map();
  }

  for (const serviceName of SERVICE_NAMES) {
    if (!store.chaosState.has(serviceName)) {
      store.chaosState.set(serviceName, createInitialChaosRecord(serviceName));
    }
  }
}

export function isKnownServiceName(serviceName) {
  return SERVICE_NAMES.includes(serviceName);
}

export function getChaosRecord(serviceName) {
  ensureChaosState();
  return store.chaosState.get(serviceName);
}

function setChaosRecord(serviceName, patch) {
  const current = getChaosRecord(serviceName);
  const next = {
    ...current,
    ...patch,
    lastUpdatedAt: new Date().toISOString()
  };

  store.chaosState.set(serviceName, next);
  return next;
}

function hasBlockingIncident(serviceName) {
  return Array.from(store.incidents.values()).some(
    (incident) =>
      incident.serviceName === serviceName
      && !['RESOLVED', 'RECOVERY_FAILED'].includes(incident.status)
  );
}

function isServiceHealthy(serviceName) {
  return store.services[serviceName]?.status === 'healthy';
}

function getRandomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

export function getChaosStateSnapshot() {
  ensureChaosState();
  return Object.fromEntries(
    SERVICE_NAMES.map((serviceName) => [serviceName, getChaosRecord(serviceName)])
  );
}

export function isServiceLocked(serviceName) {
  const record = getChaosRecord(serviceName);
  return Boolean(record.locked || record.transitioning || hasBlockingIncident(serviceName));
}

export function getEligibleChaosServices() {
  ensureChaosState();

  return SERVICE_NAMES.filter((serviceName) => {
    const record = getChaosRecord(serviceName);

    return (
      record.currentMode === 'NONE'
      && record.pendingMode === 'NONE'
      && !record.locked
      && !record.transitioning
      && !hasBlockingIncident(serviceName)
      && isServiceHealthy(serviceName)
    );
  });
}

export async function injectChaosIntoService(serviceName, requestedMode = null, source = 'manual') {
  if (!isKnownServiceName(serviceName)) {
    return {
      success: false,
      reason: 'INVALID_SERVICE',
      message: `Unknown service: ${serviceName}`
    };
  }

  const chaosMode = requestedMode || getRandomItem(CHAOS_MODES);
  const record = getChaosRecord(serviceName);

  if (isServiceLocked(serviceName)) {
    return {
      success: false,
      reason: 'SERVICE_LOCKED',
      message: `${serviceName} is already in a failure lifecycle`
    };
  }

  setChaosRecord(serviceName, {
    pendingMode: chaosMode,
    locked: true,
    transitioning: true,
    source
  });
  pushEvent('DETECTION', `Selected ${serviceName} for ${chaosMode}`, serviceName, { chaosMode, source });
  broadcastDashboardSnapshot('chaos-selected');

  try {
    const recreateResult = await recreateServiceWithChaosMode(serviceName, chaosMode);

    setChaosRecord(serviceName, {
      currentMode: chaosMode,
      pendingMode: chaosMode,
      locked: true,
      transitioning: false,
      source,
      lastInjectedAt: new Date().toISOString()
    });

    if (store.services[serviceName]?.metrics) {
      store.services[serviceName].metrics.chaosMode = chaosMode;
    }

    pushEvent('DETECTION', `Injected ${chaosMode} into ${serviceName}`, serviceName, { chaosMode, source });
    broadcastDashboardSnapshot('chaos-injected');

    return {
      success: true,
      serviceName,
      chaosMode,
      detail: recreateResult.message
    };
  } catch (error) {
    setChaosRecord(serviceName, {
      currentMode: 'NONE',
      pendingMode: 'NONE',
      locked: false,
      transitioning: false,
      source,
      activeIncidentId: null
    });

    pushEvent('ALERT', `Failed to inject ${chaosMode} into ${serviceName}: ${error.message}`, serviceName, {
      chaosMode,
      source
    });
    broadcastDashboardSnapshot('chaos-injection-failed');

    return {
      success: false,
      error: error.message
    };
  }
}

export async function clearChaosForService(serviceName, source = 'recovery') {
  if (!isKnownServiceName(serviceName)) {
    return {
      success: false,
      reason: 'INVALID_SERVICE',
      message: `Unknown service: ${serviceName}`
    };
  }

  const record = getChaosRecord(serviceName);

  if (record.currentMode === 'NONE' && record.pendingMode === 'NONE' && !record.locked && !record.transitioning) {
    return { success: true, skipped: true, message: `${serviceName} already has no chaos mode` };
  }

  const previousMode = record.pendingMode !== 'NONE' ? record.pendingMode : record.currentMode;

  setChaosRecord(serviceName, {
    pendingMode: 'NONE',
    transitioning: true,
    locked: true,
    source
  });
  pushEvent('RECOVERY', `Restarting ${serviceName} with NONE chaos mode`, serviceName, {
    previousMode,
    source
  });
  broadcastDashboardSnapshot('chaos-clearing');

  try {
    const recreateResult = await recreateServiceWithChaosMode(serviceName, 'NONE');

    setChaosRecord(serviceName, {
      currentMode: 'NONE',
      pendingMode: 'NONE',
      locked: false,
      transitioning: false,
      activeIncidentId: null,
      source,
      lastResolvedAt: new Date().toISOString()
    });

    if (store.services[serviceName]?.metrics) {
      store.services[serviceName].metrics.chaosMode = 'NONE';
    }

    pushEvent('RECOVERY', `${serviceName} restarted with NONE chaos mode`, serviceName, {
      previousMode,
      source
    });
    broadcastDashboardSnapshot('chaos-cleared');

    return {
      success: true,
      previousMode,
      detail: recreateResult.message
    };
  } catch (error) {
    setChaosRecord(serviceName, {
      currentMode: previousMode || record.currentMode,
      pendingMode: previousMode || record.pendingMode,
      locked: true,
      transitioning: false,
      source
    });

    pushEvent('ALERT', `Failed to clear chaos on ${serviceName}: ${error.message}`, serviceName, {
      previousMode,
      source
    });
    broadcastDashboardSnapshot('chaos-clear-failed');

    return {
      success: false,
      error: error.message
    };
  }
}

export async function resetAllChaosModes() {
  const results = await Promise.allSettled(
    SERVICE_NAMES.map((serviceName) => clearChaosForService(serviceName, 'reset-all'))
  );

  return results;
}

export function registerIncidentForService(serviceName, incidentId) {
  const record = getChaosRecord(serviceName);

  if (record.currentMode !== 'NONE' || record.pendingMode !== 'NONE' || record.locked || record.transitioning) {
    setChaosRecord(serviceName, {
      activeIncidentId: incidentId,
      locked: true
    });
  }
}

export function releaseIncidentForService(serviceName, incidentId = null) {
  const record = getChaosRecord(serviceName);

  if (!incidentId || record.activeIncidentId === incidentId) {
    setChaosRecord(serviceName, {
      activeIncidentId: null,
      locked: record.currentMode !== 'NONE' || record.transitioning
    });
  }
}

async function runSchedulerTick() {
  if (schedulerRunning) {
    return;
  }

  const eligibleServices = getEligibleChaosServices();
  if (eligibleServices.length === 0) {
    return;
  }

  schedulerRunning = true;

  try {
    const serviceName = getRandomItem(eligibleServices);
    const chaosMode = getRandomItem(CHAOS_MODES);
    await injectChaosIntoService(serviceName, chaosMode, 'scheduler');
  } finally {
    schedulerRunning = false;
  }
}

export function startChaosController() {
  ensureChaosState();

  if (!CHAOS_CONTROLLER_ENABLED || chaosIntervalId) {
    return chaosIntervalId;
  }

  chaosIntervalId = setInterval(() => {
    runSchedulerTick().catch((error) => {
      console.error('Chaos scheduler tick failed:', error.message);
    });
  }, CHAOS_SELECTION_INTERVAL);

  return chaosIntervalId;
}

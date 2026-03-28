import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyFix as applyFixRequest,
  fetchDashboard,
  fetchServiceLogs,
  injectFailure as injectFailureRequest,
  resetAll as resetAllRequest,
  setRecoveryMode as setRecoveryModeRequest
} from '../api.js';
import { useWebSocket } from '../hooks/useWebSocket.js';

const SystemContext = createContext(null);

const DEFAULT_SERVICE_NAMES = [
  'payment-service',
  'auth-service',
  'inventory-service',
  'notification-service'
];

const DASHBOARD_POLL_INTERVAL_MS = 5000;
const DASHBOARD_RECONCILE_INTERVAL_MS = 15000;
const LIVE_LOG_LIMIT = 50;

function createEmptyService(serviceName) {
  return {
    serviceName,
    status: 'UNREACHABLE',
    errorRate: 0,
    responseTime: 0,
    cpuPercent: 0,
    memoryPercent: 0,
    requestCount: 0,
    errorCount: 0,
    uptime: 0,
    reachable: false,
    timestamp: null,
    containerId: null,
    containerName: null,
    chaosMode: 'UNKNOWN'
  };
}

function createEmptySnapshot() {
  return {
    services: Object.fromEntries(DEFAULT_SERVICE_NAMES.map((name) => [name, createEmptyService(name)])),
    incidents: [],
    recoveries: [],
    alerts: [],
    events: [],
    analyses: [],
    providerStats: {},
    providerRegistry: {},
    recentLlmCalls: [],
    agentRuns: [],
    auditLog: [],
    healingMode: 'SUGGEST',
    aiModel: null,
    serviceNames: DEFAULT_SERVICE_NAMES,
    timestamp: null
  };
}

function formatTick(timestamp) {
  return new Date(timestamp).toLocaleTimeString('en-US', {
    hour12: false,
    minute: '2-digit',
    second: '2-digit'
  });
}

function getAverageLatency(snapshot) {
  const serviceNames = snapshot.serviceNames?.length ? snapshot.serviceNames : DEFAULT_SERVICE_NAMES;
  if (serviceNames.length === 0) {
    return 0;
  }

  const total = serviceNames.reduce(
    (sum, serviceName) => sum + (snapshot.services?.[serviceName]?.responseTime || 0),
    0
  );

  return Math.round(total / serviceNames.length);
}

export function SystemProvider({ children }) {
  const [snapshot, setSnapshot] = useState(createEmptySnapshot);
  const [latencyHistory, setLatencyHistory] = useState([]);
  const [serviceHistory, setServiceHistory] = useState({});
  const [logsByService, setLogsByService] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const logsByServiceRef = useRef({});

  useEffect(() => {
    logsByServiceRef.current = logsByService;
  }, [logsByService]);

  const mergeLogs = useCallback((currentLogs = [], incomingLogs = [], limit = LIVE_LOG_LIMIT) => {
    const deduped = new Map();

    [...incomingLogs, ...currentLogs].forEach((log) => {
      const key = [log.serviceName || '', log.timestamp, log.level, log.message].join('::');
      if (!deduped.has(key)) {
        deduped.set(key, log);
      }
    });

    return Array.from(deduped.values())
      .sort((left, right) => new Date(right.timestamp) - new Date(left.timestamp))
      .slice(0, limit);
  }, []);

  const applySnapshot = useCallback((nextSnapshot) => {
    const merged = {
      ...createEmptySnapshot(),
      ...nextSnapshot,
      serviceNames: nextSnapshot.serviceNames?.length ? nextSnapshot.serviceNames : DEFAULT_SERVICE_NAMES,
      services: {
        ...Object.fromEntries(DEFAULT_SERVICE_NAMES.map((name) => [name, createEmptyService(name)])),
        ...(nextSnapshot.services || {})
      }
    };

    setSnapshot(merged);
    setLoading(false);
    setError(null);

    const timestamp = merged.timestamp || new Date().toISOString();
    const averageLatency = getAverageLatency(merged);

    setLatencyHistory((previous) => {
      if (previous.at(-1)?.timestamp === timestamp) {
        return previous;
      }

      return [
        ...previous.slice(-19),
        {
          timestamp,
          time: formatTick(timestamp),
          value: averageLatency
        }
      ];
    });

    setServiceHistory((previous) => {
      const nextHistory = { ...previous };

      merged.serviceNames.forEach((serviceName) => {
        const service = merged.services[serviceName];
        if (!service) {
          return;
        }

        const point = {
          timestamp,
          time: formatTick(timestamp),
          latency: service.responseTime || 0,
          errors: service.errorRate || 0,
          cpu: service.cpuPercent || 0,
          memory: service.memoryPercent || 0
        };

        const currentSeries = nextHistory[serviceName] || [];
        if (currentSeries.at(-1)?.timestamp === timestamp) {
          nextHistory[serviceName] = currentSeries;
          return;
        }

        nextHistory[serviceName] = [...currentSeries.slice(-23), point];
      });

      return nextHistory;
    });
  }, []);

  const refreshDashboard = useCallback(async (options = {}) => {
    const { silent = false } = options;

    if (!silent) {
      setLoading(true);
    }

    try {
      const nextSnapshot = await fetchDashboard();
      applySnapshot(nextSnapshot);
    } catch (requestError) {
      setLoading(false);
      setError(requestError.message);
    }
  }, [applySnapshot]);

  useEffect(() => {
    refreshDashboard();
  }, [refreshDashboard]);

  const handleSocketMessage = useCallback((message) => {
    if (message.type === 'dashboard-snapshot' && message.data) {
      applySnapshot(message.data);
      return;
    }

    if (message.type === 'service-log' && message.data?.serviceName) {
      const serviceName = message.data.serviceName;
      setLogsByService((previous) => ({
        ...previous,
        [serviceName]: mergeLogs(previous[serviceName], [message.data])
      }));
    }
  }, [applySnapshot, mergeLogs]);

  const { connected: wsConnected } = useWebSocket(handleSocketMessage);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      refreshDashboard({ silent: true });
    }, wsConnected ? DASHBOARD_RECONCILE_INTERVAL_MS : DASHBOARD_POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [refreshDashboard, wsConnected]);

  const injectFailure = useCallback(async (serviceName, failureType) => {
    try {
      await injectFailureRequest(serviceName, failureType);
      await refreshDashboard({ silent: true });
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [refreshDashboard]);

  const applyFix = useCallback(async (incidentId) => {
    try {
      await applyFixRequest(incidentId);
      await refreshDashboard({ silent: true });
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [refreshDashboard]);

  const setHealingMode = useCallback(async (mode) => {
    try {
      const response = await setRecoveryModeRequest(mode);
      setSnapshot((previous) => ({ ...previous, healingMode: response.mode }));
      await refreshDashboard({ silent: true });
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [refreshDashboard]);

  const resetAll = useCallback(async () => {
    try {
      await resetAllRequest();
      await refreshDashboard({ silent: true });
    } catch (requestError) {
      setError(requestError.message);
    }
  }, [refreshDashboard]);

  const loadServiceLogs = useCallback(async (serviceName, options = {}) => {
    const { force = false, limit = 20 } = options;
    const cachedLogs = logsByServiceRef.current[serviceName];

    if (!force && cachedLogs?.length) {
      return cachedLogs;
    }

    try {
      const response = await fetchServiceLogs(serviceName, limit);
      const logs = response.logs || [];
      let mergedLogs = logs;

      setLogsByService((previous) => {
        mergedLogs = mergeLogs(previous[serviceName], logs, Math.max(limit, LIVE_LOG_LIMIT));
        return { ...previous, [serviceName]: mergedLogs };
      });

      return mergedLogs;
    } catch (requestError) {
      setError(requestError.message);
      return [];
    }
  }, [mergeLogs]);

  const value = useMemo(() => ({
    services: snapshot.services,
    incidents: snapshot.incidents,
    recoveries: snapshot.recoveries,
    alerts: snapshot.alerts,
    events: snapshot.events,
    analyses: snapshot.analyses,
    providerStats: snapshot.providerStats,
    providerRegistry: snapshot.providerRegistry,
    recentLlmCalls: snapshot.recentLlmCalls,
    agentRuns: snapshot.agentRuns,
    auditLog: snapshot.auditLog,
    healingMode: snapshot.healingMode,
    setHealingMode,
    latencyHistory,
    injectFailure,
    applyFix,
    resetAll,
    SERVICE_NAMES: snapshot.serviceNames,
    serviceHistory,
    logsByService,
    loadServiceLogs,
    refreshDashboard,
    wsConnected,
    loading,
    error,
    aiModel: snapshot.aiModel,
    lastUpdated: snapshot.timestamp
  }), [
    snapshot,
    setHealingMode,
    latencyHistory,
    injectFailure,
    applyFix,
    resetAll,
    serviceHistory,
    logsByService,
    loadServiceLogs,
    refreshDashboard,
    wsConnected,
    loading,
    error
  ]);

  return <SystemContext.Provider value={value}>{children}</SystemContext.Provider>;
}

export function useSystem() {
  const context = useContext(SystemContext);
  if (!context) {
    throw new Error('useSystem must be used within SystemProvider');
  }

  return context;
}

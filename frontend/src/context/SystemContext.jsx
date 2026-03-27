import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';

const SystemContext = createContext(null);

const SERVICE_NAMES = ['payment-service', 'auth-service', 'inventory-service', 'notification-service'];
const PORTS = { 'payment-service': 3001, 'auth-service': 3002, 'inventory-service': 3003, 'notification-service': 3004 };

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function createHealthyMetrics(name) {
  return {
    serviceName: name,
    status: 'HEALTHY',
    errorRate: parseFloat(randomBetween(0.1, 2.5).toFixed(2)),
    responseTime: Math.round(randomBetween(45, 180)),
    cpuPercent: parseFloat(randomBetween(8, 42).toFixed(1)),
    memoryPercent: parseFloat(randomBetween(20, 55).toFixed(1)),
    requestCount: Math.round(randomBetween(100, 900)),
    uptime: Math.round(randomBetween(3600, 86400)),
    reachable: true,
    timestamp: new Date().toISOString(),
    containerId: name.split('-')[0].slice(0, 3) + Math.random().toString(36).slice(2, 8),
  };
}

let incidentCounter = 0;
function createIncidentId() {
  incidentCounter++;
  return `inc-${incidentCounter.toString().padStart(4, '0')}`;
}

const FAILURE_SCENARIOS = [
  { type: 'CRASH', severity: 'CRITICAL', errorRate: [85, 100], latency: [9999, 9999], cpu: [0, 5], mem: [0, 5], status: 'UNREACHABLE' },
  { type: 'HIGH_ERROR_RATE', severity: 'HIGH', errorRate: [35, 60], latency: [200, 400], cpu: [25, 45], mem: [35, 55], status: 'DEGRADED' },
  { type: 'HIGH_LATENCY', severity: 'MEDIUM', errorRate: [2, 8], latency: [3500, 5500], cpu: [35, 55], mem: [40, 60], status: 'DEGRADED' },
  { type: 'CPU_SPIKE', severity: 'HIGH', errorRate: [3, 10], latency: [250, 500], cpu: [88, 97], mem: [45, 65], status: 'DEGRADED' },
  { type: 'MEMORY_PRESSURE', severity: 'HIGH', errorRate: [5, 15], latency: [300, 600], cpu: [30, 50], mem: [91, 98], status: 'DEGRADED' },
];

const AI_ROOT_CAUSES = {
  CRASH: 'Process terminated unexpectedly due to unhandled exception in request handler. Container health check failing — no response on primary port.',
  HIGH_ERROR_RATE: 'Upstream dependency returning 503 errors causing cascading failures. Connection pool exhaustion detected in application logs.',
  HIGH_LATENCY: 'Database query performance degradation detected. Slow query log shows full table scans on unindexed columns under increased load.',
  CPU_SPIKE: 'Infinite loop detected in background worker thread. Stack trace shows recursive retry logic without backoff in event processor.',
  MEMORY_PRESSURE: 'Memory leak in connection pool — connections not being released after timeout. Heap growing linearly with request count.',
};

const AI_ACTIONS = {
  CRASH: 'RESTART',
  HIGH_ERROR_RATE: 'ROLLBACK',
  HIGH_LATENCY: 'SCALE_UP',
  CPU_SPIKE: 'SCALE_UP',
  MEMORY_PRESSURE: 'RESTART',
};

export function SystemProvider({ children }) {
  const [services, setServices] = useState(() => {
    const initial = {};
    SERVICE_NAMES.forEach(name => { initial[name] = createHealthyMetrics(name); });
    return initial;
  });
  const [incidents, setIncidents] = useState([]);
  const [recoveries, setRecoveries] = useState([]);
  const [events, setEvents] = useState([]);
  const [analyses, setAnalyses] = useState([]);
  const [healingMode, setHealingMode] = useState('SUGGEST');
  const [latencyHistory, setLatencyHistory] = useState(() => {
    const now = Date.now();
    return Array.from({ length: 20 }, (_, i) => ({
      time: new Date(now - (20 - i) * 3000).toLocaleTimeString('en-US', { hour12: false, minute: '2-digit', second: '2-digit' }),
      value: Math.round(randomBetween(80, 200)),
    }));
  });

  const activeFailureRef = useRef(null);
  const tickRef = useRef(0);

  const addEvent = useCallback((type, message, service = null) => {
    setEvents(prev => [{
      id: Date.now() + Math.random(),
      type,
      message,
      service,
      timestamp: new Date().toISOString(),
    }, ...prev].slice(0, 50));
  }, []);

  const injectFailure = useCallback((serviceName, failureType) => {
    const scenario = FAILURE_SCENARIOS.find(f => f.type === failureType) || FAILURE_SCENARIOS[0];
    const incidentId = createIncidentId();

    setServices(prev => ({
      ...prev,
      [serviceName]: {
        ...prev[serviceName],
        status: scenario.status,
        errorRate: parseFloat(randomBetween(...scenario.errorRate).toFixed(2)),
        responseTime: Math.round(randomBetween(...scenario.latency)),
        cpuPercent: parseFloat(randomBetween(...scenario.cpu).toFixed(1)),
        memoryPercent: parseFloat(randomBetween(...scenario.mem).toFixed(1)),
        reachable: scenario.type !== 'CRASH',
      },
    }));

    const incident = {
      id: incidentId,
      serviceName,
      detectedAt: new Date().toISOString(),
      failureType: scenario.type,
      severity: scenario.severity,
      detail: `${scenario.type.replace(/_/g, ' ')} detected on ${serviceName}`,
      status: 'DETECTED',
      metrics: {},
    };

    setIncidents(prev => [incident, ...prev]);
    addEvent('DETECTION', `${scenario.type} detected on ${serviceName}`, serviceName);
    activeFailureRef.current = { serviceName, scenario, incidentId, step: 0, startTime: Date.now() };
  }, [addEvent]);

  // Main simulation tick
  useEffect(() => {
    const interval = setInterval(() => {
      tickRef.current++;

      // Fluctuate healthy service metrics
      setServices(prev => {
        const next = { ...prev };
        SERVICE_NAMES.forEach(name => {
          if (activeFailureRef.current?.serviceName === name) return;
          const s = next[name];
          next[name] = {
            ...s,
            errorRate: parseFloat(Math.max(0, Math.min(5, s.errorRate + randomBetween(-0.5, 0.5))).toFixed(2)),
            responseTime: Math.round(Math.max(30, Math.min(250, s.responseTime + randomBetween(-15, 15)))),
            cpuPercent: parseFloat(Math.max(5, Math.min(50, s.cpuPercent + randomBetween(-3, 3))).toFixed(1)),
            memoryPercent: parseFloat(Math.max(15, Math.min(60, s.memoryPercent + randomBetween(-2, 2))).toFixed(1)),
            requestCount: s.requestCount + Math.round(randomBetween(5, 20)),
            timestamp: new Date().toISOString(),
          };
        });
        return next;
      });

      // Update latency history
      setLatencyHistory(prev => [
        ...prev.slice(1),
        {
          time: new Date().toLocaleTimeString('en-US', { hour12: false, minute: '2-digit', second: '2-digit' }),
          value: Math.round(randomBetween(80, 200)),
        },
      ]);

      // Recovery flow for active failure
      const af = activeFailureRef.current;
      if (af) {
        const elapsed = Date.now() - af.startTime;
        if (af.step === 0 && elapsed > 3000) {
          // Step 1: AI Analysis begins
          af.step = 1;
          setIncidents(prev => prev.map(i => i.id === af.incidentId ? { ...i, status: 'ANALYZING' } : i));
          addEvent('AI', `AI analyzing ${af.serviceName}...`, af.serviceName);
        } else if (af.step === 1 && elapsed > 6000) {
          // Step 2: AI Analysis complete
          af.step = 2;
          const analysis = {
            id: `ana-${Date.now()}`,
            incidentId: af.incidentId,
            serviceName: af.serviceName,
            failureType: af.scenario.type,
            rootCause: AI_ROOT_CAUSES[af.scenario.type],
            recommendedAction: AI_ACTIONS[af.scenario.type],
            confidence: af.scenario.severity === 'CRITICAL' ? 'HIGH' : 'MEDIUM',
            actionReason: `Based on metrics pattern and log analysis, ${AI_ACTIONS[af.scenario.type]} is the optimal recovery action.`,
            humanSummary: `${af.scenario.type.replace(/_/g, ' ')} on ${af.serviceName}. Recommended: ${AI_ACTIONS[af.scenario.type]}.`,
            timestamp: new Date().toISOString(),
            prompt: `You are a senior SRE diagnosing a Docker microservice failure.\n\nService: ${af.serviceName}\nFailure: ${af.scenario.type}\nSeverity: ${af.scenario.severity}`,
          };
          setAnalyses(prev => [analysis, ...prev]);
          setIncidents(prev => prev.map(i => i.id === af.incidentId ? { ...i, status: 'AWAITING_RECOVERY', aiAnalysis: analysis } : i));
          addEvent('AI', `Analysis complete: ${AI_ACTIONS[af.scenario.type]} recommended`, af.serviceName);
        } else if (af.step === 2 && elapsed > 8000) {
          // Step 3: Recovery action
          af.step = 3;
          setIncidents(prev => prev.map(i => i.id === af.incidentId ? { ...i, status: 'RECOVERING' } : i));
          addEvent('RECOVERY', `Executing ${AI_ACTIONS[af.scenario.type]} on ${af.serviceName}...`, af.serviceName);
        } else if (af.step === 3 && elapsed > 11000) {
          // Step 4: Resolved
          af.step = 4;
          const resTime = Math.round((Date.now() - af.startTime) / 1000);
          setServices(prev => ({ ...prev, [af.serviceName]: createHealthyMetrics(af.serviceName) }));
          setIncidents(prev => prev.map(i => i.id === af.incidentId ? { ...i, status: 'RESOLVED', resolvedAt: new Date().toISOString() } : i));
          setRecoveries(prev => [{
            incidentId: af.incidentId,
            serviceName: af.serviceName,
            action: AI_ACTIONS[af.scenario.type],
            executedAt: new Date().toISOString(),
            result: 'SUCCESS',
            resolutionTimeSeconds: resTime,
            detail: `${af.serviceName} recovered via ${AI_ACTIONS[af.scenario.type]}.`,
            aiRootCause: AI_ROOT_CAUSES[af.scenario.type],
            aiConfidence: af.scenario.severity === 'CRITICAL' ? 'HIGH' : 'MEDIUM',
          }, ...prev]);
          addEvent('RECOVERY', `${af.serviceName} recovered in ${resTime}s ✓`, af.serviceName);
          activeFailureRef.current = null;
        }
      }

      // Auto-inject failure every ~35 seconds if none active
      if (!activeFailureRef.current && tickRef.current % 7 === 0 && tickRef.current > 5) {
        const randomService = SERVICE_NAMES[Math.floor(Math.random() * SERVICE_NAMES.length)];
        const randomScenario = FAILURE_SCENARIOS[Math.floor(Math.random() * FAILURE_SCENARIOS.length)];
        injectFailure(randomService, randomScenario.type);
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [addEvent, injectFailure]);

  const value = {
    services,
    incidents,
    recoveries,
    events,
    analyses,
    healingMode,
    setHealingMode,
    latencyHistory,
    injectFailure,
    activeFailure: activeFailureRef.current,
    SERVICE_NAMES,
  };

  return <SystemContext.Provider value={value}>{children}</SystemContext.Provider>;
}

export function useSystem() {
  const ctx = useContext(SystemContext);
  if (!ctx) throw new Error('useSystem must be used within SystemProvider');
  return ctx;
}

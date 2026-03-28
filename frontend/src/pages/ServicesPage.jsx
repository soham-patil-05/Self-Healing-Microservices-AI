import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Container, Zap, RotateCcw, List, ChevronDown, ChevronUp, Brain } from 'lucide-react';
import { LineChart, Line, ResponsiveContainer, YAxis, XAxis, Tooltip } from 'recharts';
import { useSystem } from '../context/SystemContext.jsx';
import StatusDot from '../components/ui/StatusDot.jsx';
import PageTransition from '../components/ui/PageTransition.jsx';

function formatUptime(seconds) {
  if (!seconds) {
    return '0h 0m';
  }

  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}

function getStatusDot(status) {
  if (status === 'HEALTHY') return 'healthy';
  if (status === 'DEGRADED') return 'degraded';
  return 'unreachable';
}

export default function ServicesPage() {
  const {
    services,
    SERVICE_NAMES,
    incidents,
    injectFailure,
    applyFix,
    loadServiceLogs,
    logsByService,
    serviceHistory
  } = useSystem();
  const [expandedRow, setExpandedRow] = useState(null);

  const handleInject = (name, event) => {
    event.stopPropagation();
    const failures = ['CRASH', 'HIGH_ERROR_RATE', 'HIGH_LATENCY', 'CPU_SPIKE', 'MEMORY_PRESSURE'];
    injectFailure(name, failures[Math.floor(Math.random() * failures.length)]);
  };

  const handleApplyFix = (incidentId, event) => {
    event.stopPropagation();
    applyFix(incidentId);
  };

  return (
    <PageTransition>
      <div className="bg-white border border-[#e5e7eb] rounded-[12px] overflow-hidden">
        <div className="bg-[#fafafa] border-b border-[#e5e7eb] grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_1fr_120px] gap-2 px-4 py-3">
          {['SERVICE', 'STATUS', 'ERROR RATE', 'AVG LATENCY', 'CPU', 'MEMORY', 'UPTIME', 'ACTIONS'].map((column) => (
            <span key={column} className="font-mono text-[10px] text-[#9ca3af] tracking-[0.08em]">{column}</span>
          ))}
        </div>

        {SERVICE_NAMES.map((name) => {
          const service = services[name];
          if (!service) {
            return null;
          }

          const activeIncident = incidents.find(
            (incident) => incident.serviceName === name && ['DETECTED', 'ANALYZING', 'AWAITING_RECOVERY', 'RECOVERING'].includes(incident.status)
          );
          const isExpanded = expandedRow === name;
          const statusColor = service.status === 'HEALTHY' ? '#10b981' : service.status === 'DEGRADED' ? '#f59e0b' : '#ef4444';
          const isChaosLocked = Boolean(service.chaosLocked);
          const canApplyFix = activeIncident?.status === 'AWAITING_RECOVERY';

          return (
            <div key={name}>
              <div
                onClick={() => setExpandedRow(isExpanded ? null : name)}
                className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_1fr_120px] gap-2 px-4 items-center h-[56px] border-b border-[#f4f4f5] hover:bg-[#fafafa] cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Container size={14} className="text-[#9ca3af]" />
                  <div>
                    <div className="font-sans text-[14px] font-medium text-[#0f0f0f]">{name}</div>
                    <div className="font-mono text-[11px] text-[#9ca3af]">
                      {service.containerId || service.containerName || 'container pending'}
                    </div>
                  </div>
                  {service.chaosMode && service.chaosMode !== 'NONE' && (
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#fef2f2] text-[#ef4444]">
                      {service.chaosMode}
                    </span>
                  )}
                  {isExpanded ? <ChevronUp size={12} className="text-[#9ca3af]" /> : <ChevronDown size={12} className="text-[#9ca3af]" />}
                </div>

                <div>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] px-2 py-0.5 rounded-full" style={{ backgroundColor: `${statusColor}15`, color: statusColor }}>
                    <StatusDot status={getStatusDot(service.status)} size={5} />
                    {service.status}
                  </span>
                </div>

                <MetricCell value={`${service.errorRate}%`} pct={service.errorRate / 100} warn={service.errorRate >= 20} />
                <MetricCell value={`${service.responseTime}ms`} pct={Math.min(service.responseTime / 5000, 1)} warn={service.responseTime >= 2000} />
                <MetricCell value={`${service.cpuPercent}%`} pct={service.cpuPercent / 100} warn={service.cpuPercent >= 85} />
                <MetricCell value={`${service.memoryPercent}%`} pct={service.memoryPercent / 100} warn={service.memoryPercent >= 90} />
                <span className="font-mono text-[13px] text-[#374151]">{formatUptime(service.uptime)}</span>

                <div className="flex items-center gap-1" onClick={(event) => event.stopPropagation()}>
                  <button
                    onClick={(event) => handleInject(name, event)}
                    disabled={isChaosLocked}
                    className="w-[28px] h-[28px] border border-[#e5e7eb] rounded-[6px] flex items-center justify-center bg-white cursor-pointer hover:bg-[#fafafa] disabled:opacity-40 disabled:cursor-not-allowed"
                    title={isChaosLocked ? 'Chaos already active for this service' : 'Inject Failure'}
                  >
                    <Zap size={12} className="text-[#9ca3af]" />
                  </button>
                  <button
                    onClick={(event) => activeIncident && handleApplyFix(activeIncident.id, event)}
                    disabled={!canApplyFix}
                    className="w-[28px] h-[28px] border border-[#e5e7eb] rounded-[6px] flex items-center justify-center bg-white cursor-pointer hover:bg-[#fafafa] disabled:opacity-40 disabled:cursor-not-allowed"
                    title={canApplyFix ? 'Apply Recovery' : 'No recovery pending'}
                  >
                    <RotateCcw size={12} className="text-[#9ca3af]" />
                  </button>
                  <button
                    onClick={() => loadServiceLogs(name, { force: true })}
                    className="w-[28px] h-[28px] border border-[#e5e7eb] rounded-[6px] flex items-center justify-center bg-white cursor-pointer hover:bg-[#fafafa]"
                    title="Refresh Logs"
                  >
                    <List size={12} className="text-[#9ca3af]" />
                  </button>
                </div>
              </div>

              <AnimatePresence>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className="overflow-hidden border-b border-[#e5e7eb]"
                  >
                    <ExpandedDetail
                      service={service}
                      activeIncident={activeIncident}
                      history={serviceHistory[name] || []}
                      logs={logsByService[name] || []}
                      onLoadLogs={loadServiceLogs}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </PageTransition>
  );
}

function MetricCell({ value, pct, warn }) {
  return (
    <div>
      <span className="font-mono text-[13px] text-[#374151]">{value}</span>
      <div className="h-[4px] rounded-full bg-[#f4f4f5] mt-1 w-[60px]">
        <div className="h-full rounded-full transition-all duration-300" style={{ width: `${Math.max(pct * 100, 2)}%`, backgroundColor: warn ? '#ef4444' : '#e5e7eb' }} />
      </div>
    </div>
  );
}

function ExpandedDetail({ service, activeIncident, history, logs, onLoadLogs }) {
  useEffect(() => {
    onLoadLogs(service.serviceName, { force: true, limit: 50 });

    const intervalId = window.setInterval(() => {
      onLoadLogs(service.serviceName, { force: true, limit: 50 });
    }, 2000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [onLoadLogs, service.serviceName]);

  return (
    <div className="grid grid-cols-3 gap-4 p-4 bg-[#fafafa]">
      <div className="bg-white border border-[#e5e7eb] rounded-[8px] p-3">
        <span className="font-mono text-[10px] text-[#9ca3af] mb-2 block">LIVE LATENCY</span>
        <ResponsiveContainer width="100%" height={140}>
          <LineChart data={history}>
            <XAxis dataKey="time" tick={{ fontSize: 9, fontFamily: 'JetBrains Mono', fill: '#9ca3af' }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
            <YAxis tick={{ fontSize: 9, fontFamily: 'JetBrains Mono', fill: '#9ca3af' }} axisLine={false} tickLine={false} width={28} />
            <Tooltip contentStyle={{ fontFamily: 'JetBrains Mono', fontSize: 10, borderRadius: 4 }} />
            <Line type="monotone" dataKey="latency" stroke="#0ea5e9" strokeWidth={1.5} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="bg-[#fafafa] border border-[#e5e7eb] rounded-[8px] p-3 max-h-[200px] overflow-y-auto">
        <div className="flex items-center justify-between mb-2">
          <span className="font-mono text-[10px] text-[#9ca3af] block">RECENT LOGS</span>
          <button
            onClick={() => onLoadLogs(service.serviceName, { force: true })}
            className="font-mono text-[10px] text-[#0ea5e9] border-none bg-transparent cursor-pointer"
          >
            Refresh
          </button>
        </div>
        <div className="space-y-1">
          {logs.length === 0 && (
            <p className="font-mono text-[11px] text-[#9ca3af]">No logs available yet...</p>
          )}
          {logs.map((log, index) => (
            <div key={`${log.timestamp}-${index}`} className="font-mono text-[11px] leading-relaxed">
              <span className="text-[#9ca3af]">
                {new Date(log.timestamp).toLocaleTimeString('en-US', { hour12: false })}
              </span>{' '}
              <span className={log.level === 'ERROR' ? 'text-[#ef4444]' : log.level === 'WARN' ? 'text-[#f59e0b]' : 'text-[#374151]'}>
                [{log.level}]
              </span>{' '}
              <span className="text-[#374151]">{log.message}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-[#e5e7eb] rounded-[8px] p-3">
        <div className="flex items-center gap-1 mb-2">
          <Brain size={12} className="text-[#0ea5e9]" />
          <span className="font-mono text-[10px] text-[#9ca3af]">AI SUMMARY</span>
        </div>
        <p className="font-sans text-[12px] text-[#374151] leading-relaxed">
          {activeIncident?.aiAnalysis?.humanSummary
            || activeIncident?.detail
            || (service.status === 'HEALTHY'
              ? `${service.serviceName} is operating within normal parameters. Metrics and health checks are stable.`
              : `${service.serviceName} is degraded. Watch the live metrics and logs to confirm whether intervention is needed.`)}
        </p>
        {activeIncident?.aiAnalysis?.recommendedAction && (
          <div className="mt-3 inline-flex items-center gap-2 font-mono text-[10px] px-2 py-1 rounded bg-[#0ea5e9]/10 text-[#0ea5e9]">
            {activeIncident.aiAnalysis.recommendedAction}
          </div>
        )}
      </div>
    </div>
  );
}

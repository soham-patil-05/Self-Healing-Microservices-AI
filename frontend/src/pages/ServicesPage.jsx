import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Container, Zap, RotateCcw, List, ChevronDown, ChevronUp, Brain } from 'lucide-react';
import { LineChart, Line, ResponsiveContainer, YAxis, XAxis, Tooltip } from 'recharts';
import { useSystem } from '../context/SystemContext.jsx';
import StatusDot from '../components/ui/StatusDot.jsx';
import PageTransition from '../components/ui/PageTransition.jsx';

function formatUptime(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}

function generateChartData() {
  return Array.from({ length: 24 }, (_, i) => ({
    hour: `${i}:00`,
    latency: Math.round(60 + Math.random() * 140),
    errors: parseFloat((Math.random() * 5).toFixed(1)),
  }));
}

function generateLogs(serviceName) {
  const levels = ['INFO', 'INFO', 'WARN', 'INFO', 'ERROR', 'INFO', 'INFO', 'DEBUG', 'WARN', 'INFO'];
  const msgs = [
    'Request processed successfully',
    'Health check passed',
    'Connection pool at 80% capacity',
    'Incoming request from gateway',
    'Timeout on upstream dependency',
    'Cache miss — fetching from source',
    'Response sent in 142ms',
    'Garbage collection completed',
    'Rate limit approaching threshold',
    'Metrics exported to collector',
  ];
  return levels.map((level, i) => ({
    timestamp: new Date(Date.now() - (10 - i) * 15000).toLocaleTimeString('en-US', { hour12: false }),
    level,
    message: `[${serviceName}] ${msgs[i]}`,
  }));
}

export default function ServicesPage() {
  const { services, SERVICE_NAMES, injectFailure } = useSystem();
  const [expandedRow, setExpandedRow] = useState(null);

  const handleInject = (name, e) => {
    e.stopPropagation();
    const failures = ['CRASH', 'HIGH_ERROR_RATE', 'HIGH_LATENCY', 'CPU_SPIKE', 'MEMORY_PRESSURE'];
    injectFailure(name, failures[Math.floor(Math.random() * failures.length)]);
  };

  return (
    <PageTransition>
      <div className="bg-white border border-[#e5e7eb] rounded-[12px] overflow-hidden">
        {/* Table Header */}
        <div className="bg-[#fafafa] border-b border-[#e5e7eb] grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_1fr_120px] gap-2 px-4 py-3">
          {['SERVICE', 'STATUS', 'ERROR RATE', 'AVG LATENCY', 'CPU', 'MEMORY', 'UPTIME', 'ACTIONS'].map(col => (
            <span key={col} className="font-mono text-[10px] text-[#9ca3af] tracking-[0.08em]">{col}</span>
          ))}
        </div>

        {/* Table Rows */}
        {SERVICE_NAMES.map(name => {
          const s = services[name];
          if (!s) return null;
          const isExpanded = expandedRow === name;
          const statusColor = s.status === 'HEALTHY' ? '#10b981' : s.status === 'DEGRADED' ? '#f59e0b' : '#ef4444';

          return (
            <div key={name}>
              <div
                onClick={() => setExpandedRow(isExpanded ? null : name)}
                className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_1fr_120px] gap-2 px-4 items-center h-[56px] border-b border-[#f4f4f5] hover:bg-[#fafafa] cursor-pointer transition-colors"
              >
                {/* Service */}
                <div className="flex items-center gap-2">
                  <Container size={14} className="text-[#9ca3af]" />
                  <div>
                    <div className="font-sans text-[14px] font-medium text-[#0f0f0f]">{name}</div>
                    <div className="font-mono text-[11px] text-[#9ca3af]">{s.containerId}</div>
                  </div>
                  {isExpanded ? <ChevronUp size={12} className="text-[#9ca3af]" /> : <ChevronDown size={12} className="text-[#9ca3af]" />}
                </div>

                {/* Status */}
                <div>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] px-2 py-0.5 rounded-full" style={{ backgroundColor: statusColor + '15', color: statusColor }}>
                    <StatusDot status={s.status.toLowerCase()} size={5} />
                    {s.status}
                  </span>
                </div>

                {/* Metrics with inline bars */}
                <MetricCell value={`${s.errorRate}%`} pct={s.errorRate / 100} warn={s.errorRate > 20} />
                <MetricCell value={`${s.responseTime}ms`} pct={Math.min(s.responseTime / 5000, 1)} warn={s.responseTime > 2000} />
                <MetricCell value={`${s.cpuPercent}%`} pct={s.cpuPercent / 100} warn={s.cpuPercent > 85} />
                <MetricCell value={`${s.memoryPercent}%`} pct={s.memoryPercent / 100} warn={s.memoryPercent > 90} />

                {/* Uptime */}
                <span className="font-mono text-[13px] text-[#374151]">{formatUptime(s.uptime)}</span>

                {/* Actions */}
                <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                  <button onClick={(e) => handleInject(name, e)} className="w-[28px] h-[28px] border border-[#e5e7eb] rounded-[6px] flex items-center justify-center bg-white cursor-pointer hover:bg-[#fafafa]" title="Inject Failure">
                    <Zap size={12} className="text-[#9ca3af]" />
                  </button>
                  <button className="w-[28px] h-[28px] border border-[#e5e7eb] rounded-[6px] flex items-center justify-center bg-white cursor-pointer hover:bg-[#fafafa]" title="Restart">
                    <RotateCcw size={12} className="text-[#9ca3af]" />
                  </button>
                  <button className="w-[28px] h-[28px] border border-[#e5e7eb] rounded-[6px] flex items-center justify-center bg-white cursor-pointer hover:bg-[#fafafa]" title="Logs">
                    <List size={12} className="text-[#9ca3af]" />
                  </button>
                </div>
              </div>

              {/* Expandable Detail Panel */}
              <AnimatePresence>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className="overflow-hidden border-b border-[#e5e7eb]"
                  >
                    <ExpandedDetail service={s} />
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

function ExpandedDetail({ service }) {
  const [chartData] = useState(() => generateChartData());
  const [logs] = useState(() => generateLogs(service.serviceName));

  return (
    <div className="grid grid-cols-3 gap-4 p-4 bg-[#fafafa]">
      {/* Chart */}
      <div className="bg-white border border-[#e5e7eb] rounded-[8px] p-3">
        <span className="font-mono text-[10px] text-[#9ca3af] mb-2 block">24-HOUR LATENCY</span>
        <ResponsiveContainer width="100%" height={140}>
          <LineChart data={chartData}>
            <XAxis dataKey="hour" tick={{ fontSize: 9, fontFamily: 'JetBrains Mono', fill: '#9ca3af' }} axisLine={false} tickLine={false} interval={5} />
            <YAxis tick={{ fontSize: 9, fontFamily: 'JetBrains Mono', fill: '#9ca3af' }} axisLine={false} tickLine={false} width={28} />
            <Tooltip contentStyle={{ fontFamily: 'JetBrains Mono', fontSize: 10, borderRadius: 4 }} />
            <Line type="monotone" dataKey="latency" stroke="#0ea5e9" strokeWidth={1.5} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Logs */}
      <div className="bg-[#fafafa] border border-[#e5e7eb] rounded-[8px] p-3 max-h-[200px] overflow-y-auto">
        <span className="font-mono text-[10px] text-[#9ca3af] mb-2 block">RECENT LOGS</span>
        <div className="space-y-1">
          {logs.map((log, i) => (
            <div key={i} className="font-mono text-[11px] leading-relaxed">
              <span className="text-[#9ca3af]">{log.timestamp}</span>{' '}
              <span className={log.level === 'ERROR' ? 'text-[#ef4444]' : log.level === 'WARN' ? 'text-[#f59e0b]' : 'text-[#374151]'}>
                [{log.level}]
              </span>{' '}
              <span className="text-[#374151]">{log.message}</span>
            </div>
          ))}
        </div>
      </div>

      {/* AI Summary */}
      <div className="bg-white border border-[#e5e7eb] rounded-[8px] p-3">
        <div className="flex items-center gap-1 mb-2">
          <Brain size={12} className="text-[#0ea5e9]" />
          <span className="font-mono text-[10px] text-[#9ca3af]">AI SUMMARY</span>
        </div>
        <p className="font-sans text-[12px] text-[#374151] leading-relaxed">
          {service.status === 'HEALTHY'
            ? `${service.serviceName} is operating within normal parameters. No anomalies detected in the current observation window. Metrics are stable with nominal resource utilization.`
            : `${service.serviceName} is showing degraded performance. Elevated ${service.errorRate > 20 ? 'error rates' : 'latency'} detected. Recommend monitoring closely and considering intervention if metrics don't stabilize.`}
        </p>
      </div>
    </div>
  );
}

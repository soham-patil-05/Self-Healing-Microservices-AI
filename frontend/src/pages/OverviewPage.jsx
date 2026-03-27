import { motion } from 'motion/react';
import { Activity, AlertTriangle, Clock, Zap, CheckCircle, XCircle, Brain, ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { AreaChart, Area, ResponsiveContainer, LineChart, Line, YAxis, XAxis, Tooltip } from 'recharts';
import { useSystem } from '../context/SystemContext.jsx';
import TechBrackets from '../components/ui/TechBrackets.jsx';
import StatusDot from '../components/ui/StatusDot.jsx';
import AnimatedCounter from '../components/ui/AnimatedCounter.jsx';
import MonoLabel from '../components/ui/MonoLabel.jsx';
import PageTransition from '../components/ui/PageTransition.jsx';
import ServiceMesh3D from '../components/dashboard/ServiceMesh3D.jsx';

export default function OverviewPage() {
  const { services, incidents, recoveries, events, analyses, latencyHistory, SERVICE_NAMES } = useSystem();

  const healthyCount = SERVICE_NAMES.filter(n => services[n]?.status === 'HEALTHY').length;
  const activeIncidents = incidents.filter(i => !['RESOLVED', 'RECOVERY_FAILED'].includes(i.status)).length;
  const avgLatency = Math.round(
    SERVICE_NAMES.reduce((sum, n) => sum + (services[n]?.responseTime || 0), 0) / SERVICE_NAMES.length
  );
  const todayActions = recoveries.length;

  return (
    <PageTransition>
      <div className="grid grid-cols-12 gap-4">
        {/* ─── Row 1 — KPI Cards ─── */}
        <KPICard icon={Activity} label="Healthy Services" value={`${healthyCount}/${SERVICE_NAMES.length}`} delta={healthyCount === 4 ? '+0%' : `-${((4-healthyCount)/4*100).toFixed(0)}%`} deltaType={healthyCount === 4 ? 'positive' : 'negative'} sparkData={latencyHistory.slice(-8).map(d => ({ v: 100 - d.value/3 }))} />
        <KPICard icon={AlertTriangle} label="Active Incidents" value={activeIncidents} delta={activeIncidents > 0 ? `+${activeIncidents}` : '0'} deltaType={activeIncidents > 0 ? 'negative' : 'positive'} sparkData={latencyHistory.slice(-8).map(d => ({ v: d.value / 20 }))} />
        <KPICard icon={Clock} label="Avg Latency" value={`${avgLatency}ms`} rawValue={avgLatency} delta={avgLatency < 200 ? '-3.2%' : '+12.1%'} deltaType={avgLatency < 200 ? 'positive' : 'negative'} sparkData={latencyHistory.slice(-8)} />
        <KPICard icon={Zap} label="AI Actions Today" value={todayActions} delta={`+${todayActions}`} deltaType="neutral" sparkData={latencyHistory.slice(-8).map(d => ({ v: d.value / 10 }))} />

        {/* ─── Row 2 — 3D Service Mesh ─── */}
        <div className="col-span-8">
          <ServiceMesh3D />
        </div>

        {/* ─── Row 2 — Event Stream ─── */}
        <div className="col-span-4 bg-white border border-[#e5e7eb] rounded-[10px] p-4 max-h-[400px] overflow-y-auto">
          <div className="flex items-center gap-2 mb-3">
            <span className="font-sans text-[15px] font-medium text-[#0f0f0f]">Event Stream</span>
            <StatusDot status="healthy" size={6} />
          </div>
          <div className="space-y-2">
            {events.slice(0, 15).map((event, i) => (
              <motion.div
                key={event.id}
                initial={i === 0 ? { y: -10, opacity: 0 } : false}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.3 }}
                className="flex items-start gap-2"
              >
                <span className="font-mono text-[10px] text-[#9ca3af] whitespace-nowrap mt-0.5">
                  {new Date(event.timestamp).toLocaleTimeString('en-US', { hour12: false })}
                </span>
                <div className="flex-1">
                  <span className="font-sans text-[13px] text-[#374151]">{event.message}</span>
                </div>
                <EventTypeBadge type={event.type} />
              </motion.div>
            ))}
            {events.length === 0 && <p className="font-mono text-[11px] text-[#9ca3af]">No events yet...</p>}
          </div>
        </div>

        {/* ─── Row 3 — AI Analysis Activity ─── */}
        <div className="col-span-5 bg-white border border-[#e5e7eb] rounded-[10px] p-4">
          <AIActivityPanel analyses={analyses} />
        </div>

        {/* ─── Row 3 — Recovery Timeline ─── */}
        <div className="col-span-4 bg-white border border-[#e5e7eb] rounded-[10px] p-4 max-h-[320px] overflow-y-auto">
          <span className="font-sans text-[15px] font-medium text-[#0f0f0f] mb-3 block">Recovery Timeline</span>
          <RecoveryTimeline recoveries={recoveries} />
        </div>

        {/* ─── Row 3 — Latency Chart ─── */}
        <div className="col-span-3 bg-white border border-[#e5e7eb] rounded-[10px] p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="font-sans text-[13px] font-medium text-[#0f0f0f]">Response Time</span>
            <span className="font-mono text-[10px] text-[#9ca3af]">Last 5 min</span>
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={latencyHistory}>
              <defs>
                <linearGradient id="latFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#e0f2fe" stopOpacity={0.8} />
                  <stop offset="95%" stopColor="#e0f2fe" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="time" tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#9ca3af' }} axisLine={false} tickLine={false} interval={4} />
              <YAxis tick={{ fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#9ca3af' }} axisLine={false} tickLine={false} width={30} />
              <Tooltip contentStyle={{ fontFamily: 'JetBrains Mono', fontSize: 11, borderRadius: 6, border: '1px solid #e5e7eb' }} />
              <Area type="monotone" dataKey="value" stroke="#0ea5e9" strokeWidth={1.5} fill="url(#latFill)" isAnimationActive={true} animationDuration={300} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </PageTransition>
  );
}

/* ─── KPI Card ─── */
function KPICard({ icon: Icon, label, value, delta, deltaType, sparkData }) {
  const deltaColor = deltaType === 'positive' ? 'text-[#10b981]' : deltaType === 'negative' ? 'text-[#ef4444]' : 'text-[#9ca3af]';

  return (
    <div className="col-span-3 relative bg-white border border-[#e5e7eb] rounded-[10px] p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)]">
      <TechBrackets size={6} color="#e5e7eb" />
      <div className="flex items-center justify-between mb-2">
        <span className="font-mono text-[10px] text-[#9ca3af] tracking-[0.08em] uppercase">{label}</span>
        <Icon size={14} className="text-[#9ca3af]" />
      </div>
      <div className="font-sans text-[28px] font-semibold text-[#0f0f0f]">{value}</div>
      <div className="flex items-center justify-between mt-2">
        <span className={`font-mono text-[11px] ${deltaColor}`}>{delta}</span>
        <div className="w-[60px] h-[32px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={sparkData}>
              <Area type="monotone" dataKey={sparkData[0]?.v !== undefined ? 'v' : 'value'} stroke="#0ea5e9" strokeWidth={1} fill="#e0f2fe" fillOpacity={0.3} dot={false} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

/* ─── Service Card ─── */
function ServiceCard({ service }) {
  if (!service) return null;
  const s = service;
  const statusColor = s.status === 'HEALTHY' ? '#10b981' : s.status === 'DEGRADED' ? '#f59e0b' : '#ef4444';
  const isDegraded = s.status !== 'HEALTHY';

  return (
    <motion.div
      className="border rounded-[8px] p-3 bg-white"
      style={{ borderColor: '#e5e7eb', borderLeftWidth: 4, borderLeftColor: statusColor }}
      animate={isDegraded ? { opacity: [1, 0.4, 1] } : {}}
      transition={isDegraded ? { duration: 1.5, repeat: Infinity } : {}}
    >
      <div className="flex items-center justify-between mb-2">
        <span className="font-sans text-[13px] font-medium text-[#0f0f0f]">{s.serviceName}</span>
        <span className="font-mono text-[10px] px-2 py-0.5 rounded-full" style={{ backgroundColor: statusColor + '15', color: statusColor }}>
          {s.status}
        </span>
      </div>
      <div className="flex items-center gap-4">
        <MicroMetric label="ERR" value={`${s.errorRate}%`} pct={s.errorRate / 100} color={s.errorRate > 20 ? '#ef4444' : '#10b981'} />
        <MicroMetric label="LAT" value={`${s.responseTime}ms`} pct={Math.min(s.responseTime / 5000, 1)} color={s.responseTime > 2000 ? '#ef4444' : '#0ea5e9'} />
        <MicroMetric label="CPU" value={`${s.cpuPercent}%`} pct={s.cpuPercent / 100} color={s.cpuPercent > 85 ? '#ef4444' : '#6b7280'} />
      </div>
    </motion.div>
  );
}

function MicroMetric({ label, value, pct, color }) {
  return (
    <div className="flex-1">
      <div className="flex items-center justify-between mb-1">
        <span className="font-mono text-[9px] text-[#9ca3af]">{label}</span>
        <span className="font-mono text-[11px] text-[#374151]">{value}</span>
      </div>
      <div className="h-[4px] rounded-full bg-[#f4f4f5]">
        <div className="h-full rounded-full transition-all duration-300" style={{ width: `${Math.max(pct * 100, 2)}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}

/* ─── Event Type Badge ─── */
function EventTypeBadge({ type }) {
  const styles = {
    DETECTION: 'bg-[#fef2f2] text-[#ef4444] border-[#fecaca]',
    AI: 'bg-[#f0f9ff] text-[#0ea5e9] border-[#bae6fd]',
    RECOVERY: 'bg-[#f0fdf4] text-[#10b981] border-[#bbf7d0]',
    ALERT: 'bg-[#fff7ed] text-[#f97316] border-[#fdba74]',
  };
  return (
    <span className={`font-mono text-[9px] px-1.5 py-0.5 rounded border shrink-0 ${styles[type] || styles.DETECTION}`}>
      {type}
    </span>
  );
}

/* ─── AI Activity Panel ─── */
function AIActivityPanel({ analyses }) {
  const latest = analyses[0];

  return (
    <>
      <div className="flex items-center gap-2 mb-3">
        <Brain size={14} className="text-[#0ea5e9]" />
        <span className="font-sans text-[15px] font-medium text-[#0f0f0f]">AI Analysis Engine</span>
      </div>
      {!latest ? (
        <div className="bg-[#fafafa] rounded-[10px] p-4">
          <p className="font-mono text-[11px] text-[#9ca3af]">{'>'} Awaiting incident data...</p>
        </div>
      ) : (
        <div className="bg-[#fafafa] border border-[#e5e7eb] rounded-[10px] p-4 space-y-2">
          <div className="font-mono text-[11px] text-[#9ca3af]">{'>'} AI ANALYSIS ENGINE</div>
          <AIRow label="Service" value={latest.serviceName} />
          <AIRow label="Failure" value={latest.failureType} />
          <AIRow label="Confidence" value={latest.confidence} highlight />
          <AIRow label="Root Cause" value={latest.rootCause} />
          <div className="pt-2 border-t border-[#e5e7eb] flex items-center justify-between">
            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#0ea5e9]/10 text-[#0ea5e9]">{latest.recommendedAction}</span>
            <Link to="/dashboard/ai-analysis" className="font-sans text-[13px] text-[#0ea5e9] no-underline flex items-center gap-1 hover:underline">
              View Full Report <ArrowRight size={12} />
            </Link>
          </div>
        </div>
      )}
    </>
  );
}

function AIRow({ label, value, highlight }) {
  return (
    <div className="flex items-start gap-2">
      <span className="font-mono text-[11px] text-[#9ca3af] shrink-0 w-[80px]">{label}:</span>
      <span className={`font-mono text-[11px] ${highlight ? 'text-[#0ea5e9] font-medium' : 'text-[#374151]'}`}>{value}</span>
    </div>
  );
}

/* ─── Recovery Timeline ─── */
function RecoveryTimeline({ recoveries }) {
  if (recoveries.length === 0) {
    return <p className="font-mono text-[11px] text-[#9ca3af]">No recovery events yet...</p>;
  }

  return (
    <div className="space-y-0">
      {recoveries.slice(0, 5).map((r, i) => {
        const isSuccess = r.result === 'SUCCESS';
        const isLast = i === Math.min(recoveries.length - 1, 4);
        return (
          <div key={i} className="flex gap-3">
            <div className="flex flex-col items-center">
              <div className={`w-[22px] h-[22px] rounded-full flex items-center justify-center ${isSuccess ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                {isSuccess ? <CheckCircle size={14} /> : <XCircle size={14} />}
              </div>
              {!isLast && <div className="w-px h-[28px] border-l border-dashed border-[#e5e7eb]" />}
            </div>
            <div className="pb-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-[#9ca3af]">
                  {new Date(r.executedAt).toLocaleTimeString('en-US', { hour12: false })}
                </span>
                <span className="font-sans text-[12px] font-medium text-[#0f0f0f]">{r.serviceName}</span>
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="font-mono text-[10px] text-[#374151]">{r.action}</span>
                <span className={`font-mono text-[9px] px-1.5 py-0.5 rounded ${isSuccess ? 'bg-[#f0fdf4] text-[#10b981]' : 'bg-[#fef2f2] text-[#ef4444]'}`}>
                  {r.result}
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

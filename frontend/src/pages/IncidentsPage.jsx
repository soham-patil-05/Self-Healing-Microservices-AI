import { useState } from 'react';
import { motion } from 'motion/react';
import { Filter, ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { useSystem } from '../context/SystemContext.jsx';
import StatusDot from '../components/ui/StatusDot.jsx';
import PageTransition from '../components/ui/PageTransition.jsx';

const STATUS_FILTERS = ['ALL', 'ACTIVE', 'RESOLVED', 'FAILED'];

const SEVERITY_COLORS = {
  CRITICAL: { border: '#ef4444', bg: '#fef2f2', text: '#ef4444' },
  HIGH: { border: '#f59e0b', bg: '#fffbeb', text: '#f59e0b' },
  MEDIUM: { border: '#0ea5e9', bg: '#f0f9ff', text: '#0ea5e9' },
};

const STATUS_BADGE = {
  DETECTED: { bg: '#fef2f2', text: '#ef4444', label: 'DETECTED' },
  ANALYZING: { bg: '#f0f9ff', text: '#0ea5e9', label: 'ANALYZING' },
  AWAITING_RECOVERY: { bg: '#fffbeb', text: '#f59e0b', label: 'AWAITING' },
  RECOVERING: { bg: '#f0f9ff', text: '#0ea5e9', label: 'RECOVERING' },
  RESOLVED: { bg: '#f0fdf4', text: '#10b981', label: 'RESOLVED' },
  RECOVERY_FAILED: { bg: '#fef2f2', text: '#ef4444', label: 'FAILED' },
};

export default function IncidentsPage() {
  const { incidents, recoveries, applyFix } = useSystem();
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [serviceFilter, setServiceFilter] = useState('ALL');

  const filtered = incidents.filter(inc => {
    if (statusFilter === 'ACTIVE' && inc.status === 'RESOLVED') return false;
    if (statusFilter === 'RESOLVED' && inc.status !== 'RESOLVED') return false;
    if (statusFilter === 'FAILED' && inc.status !== 'RECOVERY_FAILED') return false;
    if (serviceFilter !== 'ALL' && inc.serviceName !== serviceFilter) return false;
    return true;
  });

  return (
    <PageTransition>
      <div className="space-y-4">
        {/* Filter Bar */}
        <div className="flex items-center gap-4 bg-white border border-[#e5e7eb] rounded-[10px] p-3">
          <Filter size={14} className="text-[#9ca3af]" />
          <div className="flex items-center gap-1">
            {STATUS_FILTERS.map(f => (
              <button
                key={f}
                onClick={() => setStatusFilter(f)}
                className={`font-mono text-[11px] px-3 py-1 rounded-[4px] border-none cursor-pointer transition-colors ${
                  statusFilter === f
                    ? 'bg-[#0f0f0f] text-white'
                    : 'text-[#374151] hover:bg-[#f4f4f5]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <div className="w-px h-5 bg-[#e5e7eb]" />
          <select
            value={serviceFilter}
            onChange={e => setServiceFilter(e.target.value)}
            className="font-mono text-[11px] text-[#374151] bg-[#f9fafb] border border-[#e5e7eb] rounded-[4px] px-2 py-1 cursor-pointer"
          >
            <option value="ALL">All Services</option>
            <option value="payment-service">payment-service</option>
            <option value="auth-service">auth-service</option>
            <option value="inventory-service">inventory-service</option>
            <option value="notification-service">notification-service</option>
          </select>
          <span className="ml-auto font-mono text-[10px] text-[#9ca3af]">{filtered.length} incident{filtered.length !== 1 ? 's' : ''}</span>
        </div>

        {/* Incident Cards */}
        {filtered.length === 0 && (
          <div className="text-center py-12">
            <p className="font-mono text-[13px] text-[#9ca3af]">// No incidents matching filter</p>
          </div>
        )}

        {filtered.map((inc, i) => {
          const sevColors = SEVERITY_COLORS[inc.severity] || SEVERITY_COLORS.MEDIUM;
          const statusBadge = STATUS_BADGE[inc.status] || STATUS_BADGE.DETECTED;
          const recovery = recoveries.find(r => r.incidentId === inc.id);
          const isActive = inc.status !== 'RESOLVED' && inc.status !== 'RECOVERY_FAILED';

          return (
            <motion.div
              key={inc.id}
              initial={i === 0 ? { opacity: 0, y: 8 } : false}
              animate={{ opacity: 1, y: 0 }}
              className="border border-[#e5e7eb] rounded-[10px] p-4 bg-white"
              style={{ borderLeftWidth: 4, borderLeftColor: sevColors.border }}
            >
              {/* Header */}
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[12px] text-[#9ca3af]">{inc.id}</span>
                  <span className="font-sans text-[14px] font-semibold text-[#0f0f0f]">{inc.serviceName}</span>
                  <span
                    className="font-mono text-[10px] px-2 py-0.5 rounded-full"
                    style={{ backgroundColor: sevColors.bg, color: sevColors.text }}
                  >
                    {inc.severity}
                  </span>
                  <span
                    className="font-mono text-[10px] px-2 py-0.5 rounded-full"
                    style={{ backgroundColor: statusBadge.bg, color: statusBadge.text }}
                  >
                    {isActive && <StatusDot status="degraded" size={4} className="inline-block mr-1" />}
                    {statusBadge.label}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-[#9ca3af]">
                  {new Date(inc.detectedAt).toLocaleTimeString('en-US', { hour12: false })}
                </span>
              </div>

              {/* Body */}
              <div className="mb-2">
                <span className="font-sans text-[12px] text-[#9ca3af]">Root Cause: </span>
                <span className="font-sans text-[14px] text-[#374151]">
                  {inc.aiAnalysis?.rootCause || inc.detail}
                </span>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {inc.aiAnalysis && (
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#0ea5e9]/10 text-[#0ea5e9]">
                      {inc.aiAnalysis.recommendedAction}
                    </span>
                  )}
                  {inc.status === 'AWAITING_RECOVERY' && (
                    <button
                      onClick={() => applyFix(inc.id)}
                      className="font-mono text-[10px] px-2 py-0.5 rounded border border-[#0ea5e9] text-[#0ea5e9] bg-white cursor-pointer hover:bg-[#f0f9ff]"
                    >
                      Apply Fix
                    </button>
                  )}
                  {recovery && (
                    <span className="font-mono text-[11px] text-[#9ca3af]">
                      Resolved in {recovery.resolutionTimeSeconds}s
                    </span>
                  )}
                </div>
                <Link to="/dashboard/ai-analysis" className="font-sans text-[13px] text-[#0ea5e9] no-underline flex items-center gap-1 hover:underline">
                  View Full Analysis <ArrowRight size={12} />
                </Link>
              </div>

              {/* Pulsing left border for active */}
              {isActive && (
                <motion.div
                  className="absolute left-0 top-0 bottom-0 w-[4px] rounded-l-[10px]"
                  style={{ backgroundColor: sevColors.border }}
                  animate={{ opacity: [1, 0.3, 1] }}
                  transition={{ duration: 1.5, repeat: Infinity }}
                />
              )}
            </motion.div>
          );
        })}
      </div>
    </PageTransition>
  );
}

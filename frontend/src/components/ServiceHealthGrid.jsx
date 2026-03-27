const STATUS_STYLE = {
  HEALTHY:     'ring-green-500  bg-green-900/20',
  DEGRADED:    'ring-yellow-500 bg-yellow-900/20',
  CRASHED:     'ring-red-600    bg-red-900/20',
  UNREACHABLE: 'ring-gray-600   bg-gray-900/30',
};
const STATUS_DOT = {
  HEALTHY: '🟢', DEGRADED: '🟡', CRASHED: '🔴', UNREACHABLE: '⚫',
};

export default function ServiceHealthGrid({ services }) {
  return (
    <div className="grid grid-cols-4 gap-4">
      {['payment-service','auth-service','inventory-service','notification-service'].map(name => {
        const s   = services[name];
        const cls = STATUS_STYLE[s?.status] || STATUS_STYLE.UNREACHABLE;
        return (
          <div key={name} className={`rounded-xl p-4 ring-2 ${cls}`}>
            <div className="text-sm font-semibold mb-1">
              {STATUS_DOT[s?.status || 'UNREACHABLE']} {name}
            </div>
            <p className="text-xs text-gray-300">Error Rate: {s?.errorRate ?? '—'}%</p>
            <p className="text-xs text-gray-300">Latency: {s?.responseTime ?? '—'}ms</p>
            <p className="text-xs text-gray-300">CPU: {s?.cpuPercent ?? '—'}%</p>
            <p className="text-xs text-gray-300">Memory: {s?.memoryPercent ?? '—'}%</p>
          </div>
        );
      })}
    </div>
  );
}

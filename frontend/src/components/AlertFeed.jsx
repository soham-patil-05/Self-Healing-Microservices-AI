const SEVERITY_COLOR = {
  CRITICAL: 'border-red-600 bg-red-900/30',
  HIGH:     'border-orange-500 bg-orange-900/20',
  MEDIUM:   'border-yellow-500 bg-yellow-900/20',
};

export default function AlertFeed({ alerts, onSelect }) {
  return (
    <div className="rounded-xl bg-gray-900 p-4 ring-1 ring-gray-700 space-y-2 max-h-96 overflow-y-auto">
      <h3 className="font-semibold text-sm mb-2">🚨 Alert Feed</h3>
      {alerts.length === 0 && (
        <p className="text-xs text-gray-500">No alerts yet. All services healthy.</p>
      )}
      {alerts.map((a, i) => (
        <div
          key={a.id || i}
          onClick={() => onSelect(a)}
          className={`p-3 rounded-lg border cursor-pointer hover:opacity-80 transition ${
            SEVERITY_COLOR[a.severity] || 'border-gray-600 bg-gray-800'
          } ${a.status === 'RESOLVED' ? 'opacity-50' : ''}`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">{a.serviceName}</span>
            <span className="text-[10px] text-gray-400">{a.detectedAt?.split('T')[1]?.slice(0,8)}</span>
          </div>
          <p className="text-xs text-gray-300 mt-1">{a.failureType} — {a.severity}</p>
          <p className="text-[11px] text-gray-400 mt-0.5">{a.detail}</p>
          {a.status === 'RESOLVED' && (
            <span className="text-[10px] text-green-400 font-semibold">✔ Resolved</span>
          )}
        </div>
      ))}
    </div>
  );
}

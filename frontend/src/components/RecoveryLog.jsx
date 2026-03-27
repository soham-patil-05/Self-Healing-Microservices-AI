export default function RecoveryLog({ recoveries }) {
  return (
    <div className="rounded-xl bg-gray-900 p-4 ring-1 ring-gray-700">
      <h3 className="font-semibold text-sm mb-3">📋 Recovery Log</h3>
      {recoveries.length === 0 ? (
        <p className="text-xs text-gray-500">No recovery actions yet.</p>
      ) : (
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {recoveries.map((r, i) => (
            <div key={i} className={`p-3 rounded-lg border text-xs ${
              r.result === 'SUCCESS'
                ? 'border-green-700 bg-green-900/20'
                : 'border-red-700 bg-red-900/20'
            }`}>
              <div className="flex justify-between items-center mb-1">
                <span className="font-semibold">{r.serviceName}</span>
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                  r.result === 'SUCCESS' ? 'bg-green-700' : 'bg-red-700'
                }`}>{r.result}</span>
              </div>
              <p className="text-gray-300">Action: <span className="font-mono">{r.action}</span></p>
              <p className="text-gray-400">{r.detail}</p>
              <p className="text-gray-500 mt-1">Resolution time: {r.resolutionTimeSeconds}s | Confidence: {r.aiConfidence}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

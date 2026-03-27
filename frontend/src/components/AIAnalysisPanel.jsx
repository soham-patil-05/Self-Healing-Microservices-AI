const CONFIDENCE_COLOR = { HIGH: 'text-green-400', MEDIUM: 'text-yellow-400', LOW: 'text-red-400' };

export default function AIAnalysisPanel({ incident }) {
  if (!incident) return (
    <div className="rounded-xl bg-gray-900 p-4 ring-1 ring-gray-700 text-gray-500 text-sm">
      Select an alert to see AI analysis.
    </div>
  );

  const a = incident.aiAnalysis;

  async function applyFix() {
    await fetch(`/api/apply-fix/${incident.id}`, { method: 'POST' });
  }

  return (
    <div className="rounded-xl bg-gray-900 p-4 ring-1 ring-gray-700 space-y-3">
      <h3 className="font-semibold text-sm">🤖 AI Analysis — {incident.serviceName}</h3>
      {!a ? (
        <p className="text-xs text-gray-400 animate-pulse">Analyzing with AI...</p>
      ) : (
        <>
          <div>
            <p className="text-xs text-gray-400 uppercase mb-0.5">Root Cause</p>
            <p className="text-sm">{a.rootCause}</p>
          </div>
          <div>
            <p className="text-xs text-gray-400 uppercase mb-0.5">Recommended Action</p>
            <span className="px-2 py-0.5 bg-blue-700 rounded text-xs font-mono">
              {a.recommendedAction}
            </span>
            <span className={`ml-2 text-xs font-semibold ${CONFIDENCE_COLOR[a.confidence]}`}>
              {a.confidence} confidence
            </span>
          </div>
          <p className="text-xs text-gray-300">{a.actionReason}</p>
          {incident.status === 'AWAITING_RECOVERY' && (
            <button
              onClick={applyFix}
              className="mt-2 w-full py-1.5 bg-blue-600 hover:bg-blue-500 rounded text-sm font-semibold"
            >
              ✅ Apply Fix
            </button>
          )}
          {incident.status === 'RESOLVED' && (
            <p className="text-xs text-green-400 font-semibold">✔ Resolved</p>
          )}
        </>
      )}
    </div>
  );
}

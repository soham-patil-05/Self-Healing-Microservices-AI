const PROVIDER_COLORS = {
  anthropic: { bg: 'bg-[#f5f0ff]', border: 'border-[#a855f7]', dot: '#a855f7' },
  openai: { bg: 'bg-[#f0fdf4]', border: 'border-[#10b981]', dot: '#10b981' },
  gemini: { bg: 'bg-[#eff6ff]', border: 'border-[#3b82f6]', dot: '#3b82f6' },
  groq: { bg: 'bg-[#fff7ed]', border: 'border-[#f59e0b]', dot: '#f59e0b' },
  openrouter: { bg: 'bg-[#fdf2f8]', border: 'border-[#ec4899]', dot: '#ec4899' }
};

const COST_BADGE = {
  free: 'bg-[#f0fdf4] text-[#16a34a] border-[#bbf7d0]',
  low: 'bg-[#eff6ff] text-[#1d4ed8] border-[#bfdbfe]',
  mid: 'bg-[#fff7ed] text-[#c2410c] border-[#fed7aa]',
  premium: 'bg-[#fdf4ff] text-[#9333ea] border-[#e9d5ff]',
  unknown: 'bg-[#f9fafb] text-[#6b7280] border-[#e5e7eb]'
};

export default function LLMProviderStatus({ providerStats = {}, providerRegistry = {}, recentCalls = [] }) {
  const providers = Object.keys(PROVIDER_COLORS);

  return (
    <div className="space-y-4">
      <div>
        <p className="font-mono text-[10px] text-[#9ca3af] mb-2">// PROVIDER HEALTH</p>
        <div className="grid grid-cols-5 gap-2">
          {providers.map((provider) => {
            const colors = PROVIDER_COLORS[provider];
            const health = providerStats[provider];
            const registry = providerRegistry[provider];
            const configured = registry?.configured ?? false;
            const healthy = configured ? (health?.healthy ?? true) : false;

            return (
              <div
                key={provider}
                className={`rounded-[8px] p-2 border text-center ${colors.bg} ${colors.border}`}
              >
                <div className="flex items-center justify-center gap-1 mb-1">
                  <span
                    className="w-[6px] h-[6px] rounded-full"
                    style={{
                      backgroundColor: healthy ? colors.dot : '#9ca3af',
                      boxShadow: healthy ? `0 0 4px ${colors.dot}` : 'none'
                    }}
                  />
                  <span className="font-mono text-[9px] text-[#374151] capitalize">{provider}</span>
                </div>
                <span
                  className={`font-mono text-[8px] px-1 rounded border ${
                    configured
                      ? healthy
                        ? 'text-[#10b981] border-[#bbf7d0]'
                        : 'text-[#ef4444] border-[#fecaca]'
                      : 'text-[#9ca3af] border-[#e5e7eb]'
                  }`}
                >
                  {configured ? (healthy ? 'OK' : 'DOWN') : 'NO KEY'}
                </span>
                {health?.failures > 0 && configured && (
                  <p className="font-mono text-[8px] text-[#ef4444] mt-0.5">{health.failures} fail</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <p className="font-mono text-[10px] text-[#9ca3af] mb-2">// RECENT ROUTING DECISIONS</p>
        <div className="space-y-1 max-h-[240px] overflow-y-auto">
          {recentCalls.slice(0, 10).map((call) => {
            const colors = PROVIDER_COLORS[call.provider] || PROVIDER_COLORS.openrouter;
            return (
              <div
                key={call.id}
                className="flex items-center justify-between py-1 border-b border-[#f4f4f5]"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-[6px] h-[6px] rounded-full flex-shrink-0"
                    style={{ backgroundColor: colors.dot }}
                  />
                  <div>
                    <span className="font-mono text-[10px] text-[#374151]">{call.provider}</span>
                    <span className="font-mono text-[9px] text-[#9ca3af] ml-1">
                      {String(call.model || '').split('/').pop().slice(0, 24)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`font-mono text-[8px] px-1 rounded border ${COST_BADGE[call.costTier] || COST_BADGE.unknown}`}>
                    {call.costTier || 'unknown'}
                  </span>
                  <span className="font-mono text-[9px] text-[#9ca3af]">
                    {call.latencyMs ? `${call.latencyMs}ms` : 'fail'}
                  </span>
                  <span className="font-mono text-[9px] text-[#9ca3af]">{call.task}</span>
                </div>
              </div>
            );
          })}
          {recentCalls.length === 0 && (
            <p className="font-mono text-[11px] text-[#9ca3af]">No routing decisions yet.</p>
          )}
        </div>
      </div>

      {recentCalls.find((call) => call.usedConsensus && call.individualResponses?.length) && (
        <ConsensusVoteCard call={recentCalls.find((call) => call.usedConsensus && call.individualResponses?.length)} />
      )}
    </div>
  );
}

function ConsensusVoteCard({ call }) {
  return (
    <div className="border border-[#e5e7eb] rounded-[8px] p-3">
      <p className="font-mono text-[10px] text-[#9ca3af] mb-2">
        // CONSENSUS VOTE · {call.agreementPercent}% agreement
      </p>
      <div className="space-y-1">
        {call.individualResponses.map((response, index) => (
          <div key={`${response.provider}-${index}`} className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className={response.agreed ? 'text-[#10b981]' : 'text-[#ef4444]'}>
                {response.agreed ? 'OK' : 'NO'}
              </span>
              <span className="font-mono text-[10px] text-[#374151]">{response.provider}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-[#0ea5e9]">{response.recommendedAction}</span>
              <span className="font-mono text-[9px] text-[#9ca3af]">{response.latencyMs}ms</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

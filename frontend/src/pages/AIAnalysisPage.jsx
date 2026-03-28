import { useState } from 'react';
import { Brain, CheckCircle, Zap } from 'lucide-react';
import { useSystem } from '../context/SystemContext.jsx';
import PageTransition from '../components/ui/PageTransition.jsx';
import LLMProviderStatus from '../components/LLMProviderStatus.jsx';
import AgentTrace from '../components/AgentTrace.jsx';

const CONFIDENCE_COLOR = {
  HIGH: { bg: '#f0fdf4', text: '#10b981' },
  MEDIUM: { bg: '#fffbeb', text: '#f59e0b' },
  LOW: { bg: '#fef2f2', text: '#ef4444' }
};

export default function AIAnalysisPage() {
  const {
    analyses,
    recoveries,
    incidents,
    aiModel,
    applyFix,
    providerStats,
    providerRegistry,
    recentLlmCalls,
    agentRuns
  } = useSystem();
  const [selectedId, setSelectedId] = useState(null);

  const selected = analyses.find((analysis) => analysis.id === selectedId) || analyses[0];
  const selectedIncident = incidents.find((incident) => incident.id === selected?.incidentId);
  const selectedAgentRun = agentRuns.find((run) => run.incidentId === selected?.incidentId);

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-sans text-[28px] font-medium text-[#0f0f0f] tracking-[-0.02em]">AI Analysis Engine</h2>
            <p className="font-mono text-[11px] text-[#9ca3af] mt-1">
              Live recommendations from {aiModel || 'configured AI model'}
            </p>
          </div>
          <div className="font-mono text-[11px] px-3 py-1 rounded-[6px] bg-[#0f0f0f] text-white">
            {aiModel || 'AI offline'}
          </div>
        </div>

        <div className="grid grid-cols-5 gap-6">
          <div className="col-span-3 space-y-3 max-h-[calc(100vh-220px)] overflow-y-auto pr-2">
            {analyses.length === 0 && (
              <div className="text-center py-12 bg-white border border-[#e5e7eb] rounded-[10px]">
                <Brain size={24} className="text-[#9ca3af] mx-auto mb-2" />
                <p className="font-mono text-[13px] text-[#9ca3af]">// Awaiting first incident analysis...</p>
              </div>
            )}

            {analyses.map((analysis) => {
              const confColor = CONFIDENCE_COLOR[analysis.confidence] || CONFIDENCE_COLOR.MEDIUM;
              const isSelected = selected?.id === analysis.id;
              const recovery = recoveries.find((entry) => entry.incidentId === analysis.incidentId);

              return (
                <div
                  key={analysis.id}
                  onClick={() => setSelectedId(analysis.id)}
                  className={`border rounded-[10px] p-4 bg-white cursor-pointer transition-all ${
                    isSelected ? 'border-[#0ea5e9] ring-1 ring-[#0ea5e9]/20' : 'border-[#e5e7eb] hover:border-[#d1d5db]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Brain size={14} className="text-[#0ea5e9]" />
                      <span className="font-sans text-[14px] font-medium text-[#0f0f0f]">{analysis.serviceName}</span>
                      <span className="font-mono text-[10px] text-[#9ca3af]">{analysis.failureType}</span>
                    </div>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded-full" style={{ backgroundColor: confColor.bg, color: confColor.text }}>
                      {analysis.confidence}
                    </span>
                  </div>
                  <p className="font-sans text-[13px] text-[#374151] leading-relaxed line-clamp-2 mb-2">
                    {analysis.rootCause}
                  </p>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#0ea5e9]/10 text-[#0ea5e9]">
                        {analysis.recommendedAction}
                      </span>
                      {recovery && (
                        <span className="flex items-center gap-1 font-mono text-[10px] text-[#10b981]">
                          <CheckCircle size={10} /> {recovery.resolutionTimeSeconds}s
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-[#9ca3af]">
                      {new Date(analysis.timestamp).toLocaleTimeString('en-US', { hour12: false })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="col-span-2 sticky top-0 space-y-4">
            <LLMProviderStatus
              providerStats={providerStats}
              providerRegistry={providerRegistry}
              recentCalls={recentLlmCalls}
            />

            {!selected ? (
              <div className="bg-white border border-[#e5e7eb] rounded-[10px] p-6 text-center">
                <p className="font-mono text-[13px] text-[#9ca3af]">Select an analysis to view details</p>
              </div>
            ) : (
              <>
                <AnalysisDetail
                  analysis={selected}
                  incident={selectedIncident}
                  recovery={recoveries.find((entry) => entry.incidentId === selected.incidentId)}
                  onApplyFix={applyFix}
                />
                <AgentTrace agentRun={selectedAgentRun} />
              </>
            )}
          </div>
        </div>
      </div>
    </PageTransition>
  );
}

function AnalysisDetail({ analysis, incident, recovery, onApplyFix }) {
  const confColor = CONFIDENCE_COLOR[analysis.confidence] || CONFIDENCE_COLOR.MEDIUM;
  const responseJson = {
    rootCause: analysis.rootCause,
    recommendedAction: analysis.recommendedAction,
    actionReason: analysis.actionReason,
    confidence: analysis.confidence,
    humanSummary: analysis.humanSummary,
    routingMeta: analysis.routingMeta,
    usedConsensus: analysis.usedConsensus,
    agreementPercent: analysis.agreementPercent,
    recoveryVerified: analysis.recoveryVerified
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#e5e7eb] rounded-[10px] p-4">
        <span className="font-mono text-[10px] text-[#9ca3af] tracking-[0.08em] uppercase mb-3 block">PROMPT SENT</span>
        <div className="bg-[#fafafa] rounded-[8px] p-4 max-h-[240px] overflow-y-auto">
          <pre className="font-mono text-[12px] text-[#374151] whitespace-pre-wrap m-0 leading-relaxed">
            {analysis.prompt || 'Prompt unavailable for this analysis.'}
          </pre>
        </div>
      </div>

      <div className="bg-white border border-[#e5e7eb] rounded-[10px] p-4">
        <span className="font-mono text-[10px] text-[#9ca3af] tracking-[0.08em] uppercase mb-3 block">AI RESPONSE</span>
        <div className="bg-[#fafafa] rounded-[8px] p-4 max-h-[280px] overflow-y-auto">
          <pre className="font-mono text-[12px] m-0 leading-relaxed">
            {JSON.stringify(responseJson, null, 2)}
          </pre>
        </div>
      </div>

      <div className="bg-white border border-[#e5e7eb] rounded-[10px] p-4">
        <span className="font-mono text-[10px] text-[#9ca3af] tracking-[0.08em] uppercase mb-3 block">RECOVERY ACTION</span>
        <div className="flex items-center gap-3">
          <span className="font-mono text-[12px] px-3 py-1 rounded bg-[#0ea5e9]/10 text-[#0ea5e9] font-medium">
            {analysis.recommendedAction}
          </span>
          <span className="font-mono text-[10px] px-2 py-0.5 rounded-full" style={{ backgroundColor: confColor.bg, color: confColor.text }}>
            {analysis.confidence} confidence
          </span>
          {analysis.routingMeta?.selectedProvider && (
            <span className="font-mono text-[10px] text-[#9ca3af]">
              {analysis.routingMeta.selectedProvider}/{analysis.routingMeta.selectedModel}
            </span>
          )}
        </div>

        {analysis.usedConsensus && (
          <p className="mt-3 font-mono text-[11px] text-[#9ca3af]">
            Consensus mode enabled · agreement {analysis.agreementPercent || 0}%
          </p>
        )}

        {incident?.status === 'AWAITING_RECOVERY' && (
          <button
            onClick={() => onApplyFix(incident.id)}
            className="mt-4 inline-flex items-center gap-2 font-mono text-[11px] px-3 py-2 rounded-[6px] border border-[#0ea5e9] text-[#0ea5e9] bg-white cursor-pointer hover:bg-[#f0f9ff]"
          >
            <Zap size={12} /> Apply Recovery
          </button>
        )}

        {recovery && (
          <div className="mt-3 flex items-center gap-2">
            <CheckCircle size={14} className="text-[#10b981]" />
            <span className="font-sans text-[13px] text-[#374151]">
              {recovery.result === 'SUCCESS' ? 'Resolved' : 'Recovery failed'} in {recovery.resolutionTimeSeconds}s - {recovery.detail}
            </span>
          </div>
        )}

        {!recovery && incident?.status !== 'AWAITING_RECOVERY' && (
          <p className="mt-3 font-mono text-[11px] text-[#9ca3af]">// Recovery action pending or in progress...</p>
        )}
      </div>
    </div>
  );
}

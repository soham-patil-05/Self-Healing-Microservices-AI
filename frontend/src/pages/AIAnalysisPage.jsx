import { useState } from 'react';
import { Brain, ArrowRight, CheckCircle } from 'lucide-react';
import { useSystem } from '../context/SystemContext.jsx';
import StatusDot from '../components/ui/StatusDot.jsx';
import PageTransition from '../components/ui/PageTransition.jsx';

const CONFIDENCE_COLOR = {
  HIGH: { bg: '#f0fdf4', text: '#10b981' },
  MEDIUM: { bg: '#fffbeb', text: '#f59e0b' },
  LOW: { bg: '#fef2f2', text: '#ef4444' },
};

export default function AIAnalysisPage() {
  const { analyses, recoveries } = useSystem();
  const [selectedId, setSelectedId] = useState(null);
  const [modelFilter, setModelFilter] = useState('Claude Haiku');

  const selected = analyses.find(a => a.id === selectedId) || analyses[0];

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h2 className="font-sans text-[28px] font-medium text-[#0f0f0f] tracking-[-0.02em]">AI Analysis Engine</h2>
          <div className="flex items-center bg-[#f4f4f5] rounded-[6px] p-0.5">
            {['GPT-4o', 'Claude Haiku', 'Fallback'].map(model => (
              <button
                key={model}
                onClick={() => setModelFilter(model)}
                className={`font-mono text-[11px] px-3 py-1 rounded-[4px] border-none cursor-pointer transition-colors ${
                  modelFilter === model
                    ? 'bg-[#0f0f0f] text-white'
                    : 'bg-transparent text-[#374151] hover:text-[#0f0f0f]'
                }`}
              >
                {model}
              </button>
            ))}
          </div>
        </div>

        {/* Main layout */}
        <div className="grid grid-cols-5 gap-6">
          {/* Left — Analysis List */}
          <div className="col-span-3 space-y-3 max-h-[calc(100vh-220px)] overflow-y-auto pr-2">
            {analyses.length === 0 && (
              <div className="text-center py-12 bg-white border border-[#e5e7eb] rounded-[10px]">
                <Brain size={24} className="text-[#9ca3af] mx-auto mb-2" />
                <p className="font-mono text-[13px] text-[#9ca3af]">// Awaiting first incident analysis...</p>
              </div>
            )}

            {analyses.map(analysis => {
              const confColor = CONFIDENCE_COLOR[analysis.confidence] || CONFIDENCE_COLOR.MEDIUM;
              const isSelected = selected?.id === analysis.id;
              const recovery = recoveries.find(r => r.incidentId === analysis.incidentId);

              return (
                <div
                  key={analysis.id}
                  onClick={() => setSelectedId(analysis.id)}
                  className={`border rounded-[10px] p-4 bg-white cursor-pointer transition-all ${
                    isSelected
                      ? 'border-[#0ea5e9] ring-1 ring-[#0ea5e9]/20'
                      : 'border-[#e5e7eb] hover:border-[#d1d5db]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Brain size={14} className="text-[#0ea5e9]" />
                      <span className="font-sans text-[14px] font-medium text-[#0f0f0f]">{analysis.serviceName}</span>
                      <span className="font-mono text-[10px] text-[#9ca3af]">{analysis.failureType}</span>
                    </div>
                    <span
                      className="font-mono text-[10px] px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: confColor.bg, color: confColor.text }}
                    >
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

          {/* Right — Detail Panel */}
          <div className="col-span-2 sticky top-0">
            {!selected ? (
              <div className="bg-white border border-[#e5e7eb] rounded-[10px] p-6 text-center">
                <p className="font-mono text-[13px] text-[#9ca3af]">Select an analysis to view details</p>
              </div>
            ) : (
              <AnalysisDetail analysis={selected} recovery={recoveries.find(r => r.incidentId === selected.incidentId)} />
            )}
          </div>
        </div>
      </div>
    </PageTransition>
  );
}

function AnalysisDetail({ analysis, recovery }) {
  const confColor = CONFIDENCE_COLOR[analysis.confidence] || CONFIDENCE_COLOR.MEDIUM;

  // Build a mock full prompt
  const fullPrompt = `You are a senior Site Reliability Engineer diagnosing a Docker microservice failure.

## Service Details
- Service Name: ${analysis.serviceName}
- Failure Type: ${analysis.failureType}
- Severity: ${analysis.confidence === 'HIGH' ? 'CRITICAL' : 'HIGH'}
- Detected At: ${analysis.timestamp}

## Instructions
1. Provide a root cause analysis in 2–3 sentences.
2. Recommend exactly ONE action from: RESTART | ROLLBACK | SCALE_UP | ALERT_ONLY
3. Rate your confidence: HIGH | MEDIUM | LOW

Respond ONLY with valid JSON.`;

  const responseJson = {
    rootCause: analysis.rootCause,
    recommendedAction: analysis.recommendedAction,
    actionReason: analysis.actionReason,
    confidence: analysis.confidence,
    humanSummary: analysis.humanSummary,
  };

  return (
    <div className="space-y-4">
      {/* Prompt */}
      <div className="bg-white border border-[#e5e7eb] rounded-[10px] p-4">
        <span className="font-mono text-[10px] text-[#9ca3af] tracking-[0.08em] uppercase mb-3 block">PROMPT SENT</span>
        <div className="bg-[#fafafa] rounded-[8px] p-4 max-h-[240px] overflow-y-auto">
          <pre className="font-mono text-[12px] text-[#374151] whitespace-pre-wrap m-0 leading-relaxed">{fullPrompt}</pre>
        </div>
      </div>

      {/* JSON Response */}
      <div className="bg-white border border-[#e5e7eb] rounded-[10px] p-4">
        <span className="font-mono text-[10px] text-[#9ca3af] tracking-[0.08em] uppercase mb-3 block">AI RESPONSE</span>
        <div className="bg-[#fafafa] rounded-[8px] p-4 max-h-[280px] overflow-y-auto">
          <pre className="font-mono text-[12px] m-0 leading-relaxed">
            {'{\n'}
            {Object.entries(responseJson).map(([key, val]) => (
              <span key={key}>
                {'  '}<span className="text-[#0ea5e9]">"{key}"</span>: {
                  typeof val === 'string'
                    ? <span className="text-[#374151]">"{val}"</span>
                    : typeof val === 'number'
                      ? <span className="text-[#059669]">{val}</span>
                      : <span className="text-[#374151]">{JSON.stringify(val)}</span>
                },{'\n'}
              </span>
            ))}
            {'}'}
          </pre>
        </div>
      </div>

      {/* Recovery Action Taken */}
      <div className="bg-white border border-[#e5e7eb] rounded-[10px] p-4">
        <span className="font-mono text-[10px] text-[#9ca3af] tracking-[0.08em] uppercase mb-3 block">RECOVERY ACTION TAKEN</span>
        <div className="flex items-center gap-3">
          <span className="font-mono text-[12px] px-3 py-1 rounded bg-[#0ea5e9]/10 text-[#0ea5e9] font-medium">
            {analysis.recommendedAction}
          </span>
          <span
            className="font-mono text-[10px] px-2 py-0.5 rounded-full"
            style={{ backgroundColor: confColor.bg, color: confColor.text }}
          >
            {analysis.confidence} confidence
          </span>
        </div>
        {recovery && (
          <div className="mt-3 flex items-center gap-2">
            <CheckCircle size={14} className="text-[#10b981]" />
            <span className="font-sans text-[13px] text-[#374151]">
              Resolved in {recovery.resolutionTimeSeconds}s — {recovery.detail}
            </span>
          </div>
        )}
        {!recovery && (
          <p className="mt-3 font-mono text-[11px] text-[#9ca3af]">// Recovery action pending or in progress...</p>
        )}
      </div>
    </div>
  );
}

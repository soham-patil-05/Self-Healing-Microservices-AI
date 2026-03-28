import { motion } from 'motion/react';

const TOOL_LABELS = {
  get_all_services_status: 'SYSTEM_STATUS',
  get_service_metrics: 'SERVICE_METRICS',
  get_service_logs: 'SERVICE_LOGS',
  get_service_health: 'SERVICE_HEALTH',
  get_incident_history: 'INCIDENT_HISTORY',
  restart_container: 'RESTART',
  rollback_service: 'ROLLBACK',
  scale_service: 'SCALE',
  send_alert: 'ALERT'
};

export default function AgentTrace({ agentRun }) {
  if (!agentRun) {
    return (
      <div className="bg-white border border-[#e5e7eb] rounded-[10px] p-4">
        <p className="font-mono text-[11px] text-[#9ca3af]">No agent run attached to this incident.</p>
      </div>
    );
  }

  const isLive = agentRun.status === 'RUNNING';

  return (
    <div className="bg-white border border-[#e5e7eb] rounded-[10px] p-4">
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="font-mono text-[10px] text-[#9ca3af]">// ARIA AGENT TRACE</p>
          <p className="font-mono text-[11px] text-[#374151] mt-1">
            {agentRun.serviceName} · {agentRun.severity}
          </p>
        </div>
        <span className={`font-mono text-[10px] px-2 py-0.5 rounded-full ${
          isLive
            ? 'bg-[#eff6ff] text-[#0ea5e9]'
            : agentRun.status === 'COMPLETE'
              ? 'bg-[#f0fdf4] text-[#10b981]'
              : 'bg-[#fff7ed] text-[#f59e0b]'
        }`}>
          {agentRun.status}
        </span>
      </div>

      <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
        {agentRun.steps.map((step) => (
          <motion.div
            key={`${agentRun.id}-${step.stepNumber}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="border border-[#f4f4f5] rounded-[8px] p-3 bg-[#fafafa]"
          >
            {step.thought && (
              <div className="mb-2">
                <span className="font-mono text-[10px] text-[#9ca3af]">THOUGHT </span>
                <span className="font-mono text-[11px] text-[#374151]">{step.thought}</span>
              </div>
            )}
            <div className="mb-2">
              <span className="font-mono text-[10px] text-[#9ca3af]">ACTION </span>
              <span className="font-mono text-[11px] text-[#0ea5e9]">
                {TOOL_LABELS[step.tool] || step.tool}
              </span>
            </div>
            {step.input && Object.keys(step.input).length > 0 && (
              <pre className="font-mono text-[10px] text-[#6b7280] whitespace-pre-wrap m-0 mb-2">
                {JSON.stringify(step.input, null, 2)}
              </pre>
            )}
            {step.observation && (
              <div>
                <span className="font-mono text-[10px] text-[#9ca3af]">OBSERVATION </span>
                <pre className="font-mono text-[10px] text-[#374151] whitespace-pre-wrap m-0 mt-1">
                  {JSON.stringify(step.observation, null, 2)}
                </pre>
              </div>
            )}
          </motion.div>
        ))}

        {agentRun.steps.length === 0 && (
          <p className="font-mono text-[11px] text-[#9ca3af]">Awaiting first agent step...</p>
        )}
      </div>

      {agentRun.finalResult && (
        <div className="mt-4 pt-4 border-t border-[#f4f4f5] space-y-2">
          <p className="font-mono text-[10px] text-[#9ca3af]">// FINAL RESULT</p>
          <div className="font-sans text-[13px] text-[#374151] leading-relaxed">
            {agentRun.finalResult.humanSummary}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#0ea5e9]/10 text-[#0ea5e9]">
              {agentRun.finalResult.recommendedAction}
            </span>
            <span className="font-mono text-[10px] text-[#9ca3af]">
              confidence={agentRun.finalResult.confidence}
            </span>
            <span className="font-mono text-[10px] text-[#9ca3af]">
              verified={agentRun.finalResult.recoveryVerified ? 'true' : 'false'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

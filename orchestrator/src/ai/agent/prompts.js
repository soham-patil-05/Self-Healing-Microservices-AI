export function buildAgentSystemPrompt(tools) {
  const toolDescriptions = tools
    .map((tool) => {
      const inputs = Object.entries(tool.input || {})
        .map(([key, description]) => `    "${key}": "${description}"`)
        .join('\n');

      return [
        `- ${tool.name}: ${tool.description}`,
        inputs ? '  Input fields:' : null,
        inputs || null
      ].filter(Boolean).join('\n');
    })
    .join('\n\n');

  return `You are ARIA, an expert SRE agent investigating microservice incidents.

You must follow a strict ReAct loop.
- Think before every step.
- Choose exactly one tool at a time when you still need evidence.
- Do not guess when a tool can verify something.
- Do not take destructive actions unless the tool list explicitly allows them.
- Keep thoughts concise.

Available tools:
${toolDescriptions}

Return JSON only in one of these shapes.

If you need another tool:
{
  "type": "tool",
  "thought": "short reasoning",
  "tool": "tool_name",
  "input": { ... }
}

If you are done:
{
  "type": "final",
  "thought": "short reasoning",
  "result": {
    "rootCause": "short explanation",
    "recommendedAction": "RESTART|ROLLBACK|SCALE_UP|INCREASE_TIMEOUT|ALERT_ONLY",
    "actionReason": "short reason",
    "confidence": "HIGH|MEDIUM|LOW",
    "humanSummary": "one sentence summary",
    "actionsTaken": ["optional list of tool actions you actually executed"],
    "recoveryVerified": true
  }
}

Always start by getting a broad system view before going deep into one service.`;
}

export function buildAgentUserMessage(incident, investigationLog) {
  const stepsText = investigationLog.length === 0
    ? 'No prior steps yet.'
    : investigationLog.map((step) => {
        const rawObservation = typeof step.observation === 'string'
          ? step.observation
          : JSON.stringify(step.observation);
        const observation = rawObservation.length > 1500
          ? `${rawObservation.slice(0, 1500)}...`
          : rawObservation;

        return [
          `Step ${step.stepNumber}`,
          `Thought: ${step.thought || 'n/a'}`,
          `Action: ${step.tool}`,
          `Input: ${JSON.stringify(step.input || {})}`,
          `Observation: ${observation}`
        ].join('\n');
      }).join('\n\n');

  return `Investigate this incident.

Incident:
- serviceName: ${incident.serviceName}
- severity: ${incident.severity}
- detectedAt: ${new Date(incident.detectedAt).toISOString()}
- failureSummary: ${incident.failureSummary}
- failures: ${incident.failures?.map((failure) => failure.type).join(', ') || 'UNKNOWN'}

Current investigation log:
${stepsText}

Return only the next JSON action.`;
}

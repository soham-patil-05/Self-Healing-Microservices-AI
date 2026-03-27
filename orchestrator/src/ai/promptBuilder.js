function buildPrompt(incident) {
  return `
You are a senior Site Reliability Engineer diagnosing a Docker microservice failure.

## Service Details
- Service Name: ${incident.serviceName}
- Failure Type: ${incident.failureType}
- Severity: ${incident.severity}
- Detail: ${incident.detail}
- Detected At: ${incident.detectedAt}

## Live Metrics
- Status: ${incident.metrics.status}
- Error Rate: ${incident.metrics.errorRate}%
- Response Time: ${incident.metrics.responseTime}ms
- CPU Usage: ${incident.metrics.cpuPercent}%
- Memory Usage: ${incident.metrics.memoryPercent}%

## Recent Docker Container Logs
${incident.recentLogs.join('\n')}

## Instructions
1. Provide a root cause analysis in 2–3 sentences based on the metrics and logs above.
2. Recommend exactly ONE action from: RESTART | ROLLBACK | SCALE_UP | ALERT_ONLY | INCREASE_TIMEOUT
3. Explain your choice in 1–2 sentences.
4. Rate your confidence: HIGH | MEDIUM | LOW

Respond ONLY with valid JSON — no markdown, no preamble, no trailing text:
{
  "rootCause": "...",
  "recommendedAction": "RESTART",
  "actionReason": "...",
  "confidence": "HIGH",
  "humanSummary": "..."
}
`.trim();
}

module.exports = { buildPrompt };

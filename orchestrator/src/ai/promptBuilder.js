export function buildAnalysisPrompt(incident) {
  const {
    serviceName,
    failures = [],
    metrics,
    recentErrors = [],
    logContext = []
  } = incident;

  const failuresList = failures.length > 0
    ? failures.map((failure) => `- ${failure.type} (${failure.severity}): ${failure.message}`).join('\n')
    : '- No explicit failures provided';

  const metricsText = metrics
    ? [
        `errorRate=${metrics.errorRate?.toFixed(1) || 0}%`,
        `avgLatency=${metrics.avgLatency?.toFixed(0) || 0}ms`,
        `requestCount=${metrics.requestCount || 0}`,
        `errorCount=${metrics.errorCount || 0}`,
        `cpu=${metrics.cpuPercent || 0}%`,
        `memory=${metrics.memoryPercent || 0}%`,
        `chaosMode=${metrics.chaosMode || 'UNKNOWN'}`
      ].join(', ')
    : 'Metrics unavailable';

  const errorLogsText = recentErrors.length > 0
    ? recentErrors.slice(0, 5).map((message, index) => `${index + 1}. ${message}`).join('\n')
    : 'No recent error logs';

  const logContextText = logContext.length > 0
    ? logContext.slice(-8).map((log) => `[${log.level}] ${log.message}`).join('\n')
    : 'No log context available';

  return `You are diagnosing a Docker microservice incident.

Service: ${serviceName}

Detected failures:
${failuresList}

Current metrics:
${metricsText}

Recent error logs:
${errorLogsText}

Recent log context:
${logContextText}

Available actions: RESTART, ROLLBACK, SCALE_UP, INCREASE_TIMEOUT, ALERT_ONLY.

Rules:
- If the data suggests intentional chaos injection or synthetic failure metrics, prefer ROLLBACK.
- If requestCount is 0 but errorRate or latency is elevated, treat that as possibly synthetic or low-signal telemetry.
- For a real crash/unreachable service, RESTART is usually appropriate.
- If confidence is low, choose ALERT_ONLY.

Return JSON only.
Keep every string concise and under 160 characters.
humanSummary must be one sentence.`;
}

export function buildTestPrompt(serviceName, failureType) {
  return `Service ${serviceName} has failure type ${failureType}. Return compact JSON only.`;
}

export const buildPrompt = buildAnalysisPrompt;

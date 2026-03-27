/**
 * Build a structured prompt for AI analysis
 * @param {object} incident - The incident object
 */
export function buildAnalysisPrompt(incident) {
  const {
    serviceName,
    failures = [],
    metrics,
    recentErrors = [],
    logContext = []
  } = incident;

  // Format failures
  const failuresList = failures
    .map((failure) => `- ${failure.type} (${failure.severity}): ${failure.message}`)
    .join('\n');

  // Format metrics
  const metricsText = metrics
    ? `
Error Rate: ${metrics.errorRate?.toFixed(1) || 0}%
Avg Latency: ${metrics.avgLatency?.toFixed(0) || 0}ms
Request Count: ${metrics.requestCount || 0}
Error Count: ${metrics.errorCount || 0}
CPU Usage: ${metrics.cpuPercent || 0}%
Memory Usage: ${metrics.memoryPercent || 0}%
`
    : 'Metrics unavailable';

  // Format error logs
  const errorLogsText = recentErrors && recentErrors.length > 0
    ? recentErrors.slice(0, 10).map((message, index) => `${index + 1}. ${message}`).join('\n')
    : 'No recent error logs';

  // Format log context
  const logContextText = logContext && logContext.length > 0
    ? logContext
      .slice(-15)
      .map((log) => `[${log.level}] ${log.message}`)
      .join('\n')
    : 'No log context available';

  const prompt = `You are an expert DevOps engineer analyzing a microservice failure in a Docker-based system.

**SERVICE:** ${serviceName}

**DETECTED FAILURES:**
${failuresList || '- No explicit failures provided'}

**CURRENT METRICS:**
${metricsText}

**RECENT ERROR LOGS:**
${errorLogsText}

**LOG CONTEXT (last 15 entries):**
${logContextText}

**AVAILABLE RECOVERY ACTIONS:**
1. RESTART - Restart the Docker container
2. ROLLBACK - Reset CHAOS_MODE to NONE and restart (simulates deployment rollback)
3. SCALE_UP - Increase container resources (simulated in this hackathon)
4. INCREASE_TIMEOUT - Adjust timeout settings (simulated)
5. ALERT_ONLY - No automated action, alert human operators

**YOUR TASK:**
Analyze the failure data and provide:
1. Root cause explanation
2. Recommended recovery action (choose ONE from above list)
3. Reason for your recommendation
4. Confidence level: HIGH, MEDIUM, or LOW

**IMPORTANT CONSTRAINTS:**
- This is a Dockerized microservice environment
- CHAOS_MODE is an environment variable that can be: CRASH, HIGH_LATENCY, HIGH_ERROR_RATE, CPU_SPIKE, MEMORY_SPIKE, or NONE
- If logs mention "CHAOS_MODE" or show patterns indicating intentional failure injection, recommend ROLLBACK
- For service crashes, RESTART is usually appropriate
- For high latency without errors, consider SCALE_UP or INCREASE_TIMEOUT
- If unsure, use ALERT_ONLY

**RESPONSE FORMAT:**
Respond ONLY with valid JSON (no markdown, no code blocks, no preamble):

{
  "rootCause": "Brief explanation of what went wrong",
  "recommendedAction": "ONE_OF_THE_5_ACTIONS",
  "actionReason": "Why this action is appropriate",
  "confidence": "HIGH|MEDIUM|LOW",
  "humanSummary": "One-sentence summary for dashboard"
}`;

  return prompt;
}

/**
 * Build a simpler prompt for testing
 */
export function buildTestPrompt(serviceName, failureType) {
  return `Service ${serviceName} is experiencing ${failureType}. Recommend a recovery action.

Respond with JSON only:
{
  "rootCause": "...",
  "recommendedAction": "RESTART",
  "actionReason": "...",
  "confidence": "HIGH",
  "humanSummary": "..."
}`;
}

// Backward-compatible alias for older imports.
export const buildPrompt = buildAnalysisPrompt;

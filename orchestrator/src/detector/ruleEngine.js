/**
 * Rule-based failure detection
 * Analyzes metrics and classifies failure types
 */

// Threshold definitions
const THRESHOLDS = {
  ERROR_RATE_HIGH: 20,
  ERROR_RATE_CRITICAL: 50,
  LATENCY_HIGH: 2000,
  LATENCY_CRITICAL: 5000,
  CPU_HIGH: 85,
  CPU_CRITICAL: 95,
  MEMORY_HIGH: 90,
  MEMORY_CRITICAL: 95
};

/**
 * Analyze metrics and detect failures
 * @param {string} serviceName - Service name
 * @param {object} metrics - Current metrics
 * @param {string} healthStatus - Health status (healthy/unhealthy)
 */
export function analyzeMetrics(serviceName, metrics, healthStatus) {
  const failures = [];

  // 1. Check if service is down/crashed
  if (healthStatus === 'unhealthy' || !metrics) {
    failures.push({
      type: 'CRASH',
      severity: 'CRITICAL',
      message: `${serviceName} is unreachable or crashed`,
      metrics: { status: healthStatus }
    });
    return failures;
  }

  // 2. Check error rate
  if (metrics.errorRate >= THRESHOLDS.ERROR_RATE_HIGH) {
    failures.push({
      type: 'HIGH_ERROR_RATE',
      severity: metrics.errorRate >= THRESHOLDS.ERROR_RATE_CRITICAL ? 'CRITICAL' : 'HIGH',
      message: `Error rate is ${metrics.errorRate.toFixed(1)}% (threshold: ${THRESHOLDS.ERROR_RATE_HIGH}%)`,
      metrics: {
        errorRate: metrics.errorRate,
        errorCount: metrics.errorCount,
        requestCount: metrics.requestCount
      }
    });
  }

  // 3. Check latency
  if (metrics.avgLatency >= THRESHOLDS.LATENCY_HIGH) {
    failures.push({
      type: 'HIGH_LATENCY',
      severity: metrics.avgLatency >= THRESHOLDS.LATENCY_CRITICAL ? 'CRITICAL' : 'MEDIUM',
      message: `Average latency is ${metrics.avgLatency.toFixed(0)}ms (threshold: ${THRESHOLDS.LATENCY_HIGH}ms)`,
      metrics: {
        avgLatency: metrics.avgLatency,
        requestCount: metrics.requestCount
      }
    });
  }

  // 4. Check CPU usage
  if (metrics.cpuPercent >= THRESHOLDS.CPU_HIGH) {
    failures.push({
      type: 'CPU_SPIKE',
      severity: metrics.cpuPercent >= THRESHOLDS.CPU_CRITICAL ? 'CRITICAL' : 'HIGH',
      message: `CPU usage is ${metrics.cpuPercent}% (threshold: ${THRESHOLDS.CPU_HIGH}%)`,
      metrics: {
        cpuPercent: metrics.cpuPercent
      }
    });
  }

  // 5. Check memory usage
  if (metrics.memoryPercent >= THRESHOLDS.MEMORY_HIGH) {
    failures.push({
      type: 'MEMORY_PRESSURE',
      severity: metrics.memoryPercent >= THRESHOLDS.MEMORY_CRITICAL ? 'CRITICAL' : 'HIGH',
      message: `Memory usage is ${metrics.memoryPercent}% (threshold: ${THRESHOLDS.MEMORY_HIGH}%)`,
      metrics: {
        memoryPercent: metrics.memoryPercent
      }
    });
  }

  return failures;
}

/**
 * Determine if failures require AI analysis
 * Some failures are clear-cut (crash → restart), others need AI insight
 */
export function requiresAIAnalysis(failures) {
  // Always use AI for these types
  const aiRequiredTypes = ['HIGH_ERROR_RATE', 'HIGH_LATENCY'];

  return failures.some((f) => aiRequiredTypes.includes(f.type));
}

/**
 * Get fallback action for a failure type
 * Used when AI is unavailable or returns low confidence
 */
export function getFallbackAction(failureType) {
  const fallbackMap = {
    CRASH: 'RESTART',
    HIGH_ERROR_RATE: 'ALERT_ONLY',
    HIGH_LATENCY: 'SCALE_UP',
    CPU_SPIKE: 'SCALE_UP',
    MEMORY_PRESSURE: 'RESTART'
  };

  return fallbackMap[failureType] || 'ALERT_ONLY';
}

/**
 * Calculate incident severity (overall)
 * Returns the highest severity among all failures
 */
export function calculateSeverity(failures) {
  const severityRank = {
    LOW: 1,
    MEDIUM: 2,
    HIGH: 3,
    CRITICAL: 4
  };

  let maxSeverity = 'LOW';
  let maxRank = 0;

  for (const failure of failures) {
    const rank = severityRank[failure.severity] || 0;
    if (rank > maxRank) {
      maxRank = rank;
      maxSeverity = failure.severity;
    }
  }

  return maxSeverity;
}

/**
 * Format failure summary for logging/display
 */
export function formatFailureSummary(failures) {
  return failures.map((f) => `[${f.severity}] ${f.type}: ${f.message}`).join('; ');
}

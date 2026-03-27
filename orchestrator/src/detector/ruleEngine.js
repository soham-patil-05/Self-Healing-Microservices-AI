const { THRESHOLDS, SEVERITY } = require('../../../shared/constants');

function classify(m) {
  if (!m.reachable || m.status === 'UNREACHABLE') {
    return [{ type: 'CRASH', severity: SEVERITY.CRITICAL,
      detail: 'Service is unreachable — container may have crashed or been stopped' }];
  }

  const issues = [];
  if (m.errorRate     > THRESHOLDS.ERROR_RATE_PERCENT)
    issues.push({ type: 'HIGH_ERROR_RATE', severity: SEVERITY.HIGH,
      detail: `Error rate ${m.errorRate}% exceeds threshold of ${THRESHOLDS.ERROR_RATE_PERCENT}%` });

  if (m.responseTime  > THRESHOLDS.RESPONSE_TIME_MS)
    issues.push({ type: 'HIGH_LATENCY', severity: SEVERITY.MEDIUM,
      detail: `Response time ${m.responseTime}ms exceeds threshold of ${THRESHOLDS.RESPONSE_TIME_MS}ms` });

  if (m.cpuPercent    > THRESHOLDS.CPU_PERCENT)
    issues.push({ type: 'CPU_SPIKE', severity: SEVERITY.HIGH,
      detail: `CPU at ${m.cpuPercent}% exceeds threshold of ${THRESHOLDS.CPU_PERCENT}%` });

  if (m.memoryPercent > THRESHOLDS.MEMORY_PERCENT)
    issues.push({ type: 'MEMORY_PRESSURE', severity: SEVERITY.HIGH,
      detail: `Memory at ${m.memoryPercent}% exceeds threshold of ${THRESHOLDS.MEMORY_PERCENT}%` });

  return issues;
}

module.exports = { classify };

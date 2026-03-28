function truncate(text, maxLength = 180) {
  const normalized = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, maxLength - 3)}...`;
}

export function summarizeValue(value, maxLength = 180) {
  if (value === undefined) {
    return 'undefined';
  }

  if (value === null) {
    return 'null';
  }

  if (typeof value === 'string') {
    return truncate(value, maxLength);
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }

  if (Array.isArray(value)) {
    return truncate(JSON.stringify(value), maxLength);
  }

  if (typeof value === 'object') {
    return truncate(JSON.stringify(value), maxLength);
  }

  return truncate(String(value), maxLength);
}

export function summarizeObservation(observation) {
  if (!observation) {
    return 'no observation';
  }

  if (observation.error) {
    return `error=${truncate(observation.error, 140)}`;
  }

  const parts = [];

  if (observation.serviceName) {
    parts.push(`service=${observation.serviceName}`);
  }

  if (typeof observation.success === 'boolean') {
    parts.push(`success=${observation.success}`);
  }

  if (observation.status) {
    parts.push(`status=${observation.status}`);
  }

  if (observation.message) {
    parts.push(`message=${truncate(observation.message, 120)}`);
  }

  if (typeof observation.totalLines === 'number') {
    parts.push(`totalLines=${observation.totalLines}`);
  }

  if (typeof observation.healthyCount === 'number' && typeof observation.totalCount === 'number') {
    parts.push(`healthy=${observation.healthyCount}/${observation.totalCount}`);
  }

  if (parts.length > 0) {
    return parts.join(' ');
  }

  return summarizeValue(observation);
}

function formatMeta(meta = {}) {
  const entries = Object.entries(meta).filter(([, value]) => value !== undefined);
  if (entries.length === 0) {
    return '';
  }

  return ` | ${entries.map(([key, value]) => `${key}=${summarizeValue(value, 120)}`).join(' ')}`;
}

function write(level, stage, message, meta = {}) {
  const timestamp = new Date().toISOString();
  const line = `[AI][${timestamp}][${stage}] ${message}${formatMeta(meta)}`;

  if (level === 'error') {
    console.error(line);
    return;
  }

  if (level === 'warn') {
    console.warn(line);
    return;
  }

  console.log(line);
}

export function logAi(stage, message, meta = {}) {
  write('info', stage, message, meta);
}

export function warnAi(stage, message, meta = {}) {
  write('warn', stage, message, meta);
}

export function errorAi(stage, message, meta = {}) {
  write('error', stage, message, meta);
}

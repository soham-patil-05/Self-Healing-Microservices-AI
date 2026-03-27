const API_BASE = '/api';

const FAILURE_MODE_MAP = {
  MEMORY_PRESSURE: 'MEMORY_SPIKE'
};

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || data.message || 'Request failed');
  }

  return data;
}

export async function fetchDashboard() {
  return request('/dashboard');
}

export async function fetchServiceLogs(serviceName, limit = 20) {
  return request(`/logs/${serviceName}?limit=${limit}`);
}

export async function injectFailure(serviceName, mode) {
  return request('/inject-failure', {
    method: 'POST',
    body: JSON.stringify({
      serviceName,
      mode: FAILURE_MODE_MAP[mode] || mode
    })
  });
}

export async function applyFix(incidentId) {
  return request(`/apply-fix/${incidentId}`, { method: 'POST' });
}

export async function setRecoveryMode(mode) {
  return request('/recovery-mode', {
    method: 'POST',
    body: JSON.stringify({ mode })
  });
}

export async function resetAll() {
  return request('/reset-all', { method: 'POST' });
}

const API_BASE = '/api';

export async function fetchStatus() {
  const res = await fetch(`${API_BASE}/status`);
  return res.json();
}

export async function injectFailure(serviceName, mode) {
  const res = await fetch(`${API_BASE}/inject-failure`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ serviceName, mode }),
  });
  return res.json();
}

export async function applyFix(incidentId) {
  const res = await fetch(`${API_BASE}/apply-fix/${incidentId}`, { method: 'POST' });
  return res.json();
}

export async function resetAll() {
  const res = await fetch(`${API_BASE}/reset-all`, { method: 'POST' });
  return res.json();
}

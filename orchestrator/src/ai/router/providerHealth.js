const providerState = new Map();

function get(provider) {
  if (!providerState.has(provider)) {
    providerState.set(provider, {
      provider,
      failures: 0,
      lastFailureAt: null,
      healthy: true
    });
  }

  return providerState.get(provider);
}

export function isHealthy(provider) {
  const state = get(provider);

  if (!state.healthy && state.lastFailureAt) {
    const elapsed = Date.now() - new Date(state.lastFailureAt).getTime();
    if (elapsed > 120000) {
      state.healthy = true;
      state.failures = 0;
    }
  }

  return state.healthy;
}

export function recordSuccess(provider) {
  const state = get(provider);
  state.failures = 0;
  state.healthy = true;
}

export function recordFailure(provider) {
  const state = get(provider);
  state.failures += 1;
  state.lastFailureAt = new Date().toISOString();
  if (state.failures >= 3) {
    state.healthy = false;
  }
}

export function getStatusMap() {
  return Object.fromEntries(
    Array.from(providerState.entries()).map(([provider, state]) => [
      provider,
      {
        provider,
        healthy: isHealthy(provider),
        failures: state.failures,
        lastFailureAt: state.lastFailureAt
      }
    ])
  );
}

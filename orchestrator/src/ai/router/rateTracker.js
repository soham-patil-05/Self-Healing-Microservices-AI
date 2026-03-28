import { getModel } from '../providers/registry.js';

const callLog = new Map();

function key(provider, model) {
  return `${provider}/${model}`;
}

function trimRecent(entries, windowMs = 60000) {
  const cutoff = Date.now() - windowMs;
  return entries.filter((timestamp) => timestamp >= cutoff);
}

export function recordCall(provider, model) {
  const nextKey = key(provider, model);
  const recent = trimRecent(callLog.get(nextKey) || []);
  recent.push(Date.now());
  callLog.set(nextKey, recent);
}

export function isRateLimited(provider, model) {
  const config = getModel(provider, model);
  const limit = config?.rateLimit?.requestsPerMinute;
  if (!limit) {
    return false;
  }

  const recent = trimRecent(callLog.get(key(provider, model)) || []);
  callLog.set(key(provider, model), recent);
  return recent.length >= limit;
}

export function getCallCount(provider, model) {
  const recent = trimRecent(callLog.get(key(provider, model)) || []);
  callLog.set(key(provider, model), recent);
  return recent.length;
}

export function getRateTrackerSnapshot() {
  return Object.fromEntries(
    Array.from(callLog.entries()).map(([entryKey, entries]) => [entryKey, trimRecent(entries).length])
  );
}

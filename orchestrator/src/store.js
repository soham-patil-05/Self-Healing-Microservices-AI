// In-memory store for metrics, incidents, and recovery logs
const store = {
  metrics:    {},   // { serviceName: [metricsSnapshot, ...] }
  incidents:  [],   // [incident, ...]
  recoveries: [],   // [recoveryEntry, ...]
};

module.exports = store;

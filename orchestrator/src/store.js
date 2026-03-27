// Global state management for the orchestrator
export const store = {
  // Service health data
  services: {
    'payment-service': {
      name: 'payment-service',
      status: 'unknown',
      lastCheck: null,
      metrics: null,
      container: null
    },
    'auth-service': {
      name: 'auth-service',
      status: 'unknown',
      lastCheck: null,
      metrics: null,
      container: null
    },
    'inventory-service': {
      name: 'inventory-service',
      status: 'unknown',
      lastCheck: null,
      metrics: null,
      container: null
    },
    'notification-service': {
      name: 'notification-service',
      status: 'unknown',
      lastCheck: null,
      metrics: null,
      container: null
    }
  },

  // Active incidents
  incidents: new Map(),

  // Recovery actions history
  recoveryLog: [],

  // Real-time alerts
  alerts: [],

  // Kafka log buffer (last 1000 logs)
  logBuffer: []
};

// Helper to broadcast state changes to frontend via WebSocket
export function broadcastUpdate(type, data) {
  // Will implement this with wss reference
  console.log('State update:', type, data);
}

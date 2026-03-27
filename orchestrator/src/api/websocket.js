import { WebSocketServer } from 'ws';
import { getDashboardSnapshot } from '../store.js';

let wss = null;

export function initWebSocket(httpServer) {
  wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (socket) => {
    console.log('[WS] Frontend client connected');
    send(socket, 'dashboard-snapshot', getDashboardSnapshot(), 'initial-sync');

    socket.on('close', () => {
      console.log('[WS] Frontend client disconnected');
    });
  });

  return wss;
}

function send(socket, type, data, reason = null) {
  socket.send(
    JSON.stringify({
      type,
      reason,
      data,
      timestamp: new Date().toISOString()
    })
  );
}

export function broadcast(type, data, reason = null) {
  if (!wss) {
    return;
  }

  for (const client of wss.clients) {
    if (client.readyState === 1) {
      send(client, type, data, reason);
    }
  }
}

export function broadcastDashboardSnapshot(reason = 'state-change') {
  broadcast('dashboard-snapshot', getDashboardSnapshot(), reason);
}

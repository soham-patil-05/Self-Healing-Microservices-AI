const { WebSocketServer } = require('ws');

let wss = null;

function init(httpServer) {
  wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  wss.on('connection', (socket) => {
    console.log('[WS] Client connected');
    socket.on('close', () => console.log('[WS] Client disconnected'));
  });
}

function broadcast(type, payload) {
  if (!wss) return;
  const msg = JSON.stringify({ type, payload });
  for (const client of wss.clients) {
    if (client.readyState === 1) { // WebSocket.OPEN
      client.send(msg);
    }
  }
}

module.exports = { init, broadcast };

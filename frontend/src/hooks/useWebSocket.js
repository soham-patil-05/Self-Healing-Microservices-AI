import { useEffect } from 'react';

export function useWebSocket(handler) {
  useEffect(() => {
    const ws = new WebSocket('ws://localhost:4000/ws');
    ws.onmessage = e => {
      const { type, payload } = JSON.parse(e.data);
      handler(type, payload);
    };
    return () => ws.close();
  }, []);
}

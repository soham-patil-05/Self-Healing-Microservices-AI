import { useEffect, useRef, useState } from 'react';

const RECONNECT_DELAY = 3000;

function getWebSocketUrl() {
  if (import.meta.env.VITE_WS_URL) {
    return import.meta.env.VITE_WS_URL;
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';

  if (import.meta.env.DEV) {
    return `${protocol}//${window.location.hostname}:4000/ws`;
  }

  return `${protocol}//${window.location.host}/ws`;
}

export function useWebSocket(onMessage) {
  const [connected, setConnected] = useState(false);
  const handlerRef = useRef(onMessage);
  const closingRef = useRef(false);

  useEffect(() => {
    handlerRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    let socket = null;
    let reconnectTimer = null;
    let connectTimer = null;
    let closedByApp = false;

    const connect = () => {
      closingRef.current = false;
      socket = new WebSocket(getWebSocketUrl());

      socket.onopen = () => {
        setConnected(true);
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          handlerRef.current?.(message);
        } catch (error) {
          console.error('Failed to parse WebSocket message:', error);
        }
      };

      socket.onerror = (error) => {
        if (!closingRef.current) {
          console.error('WebSocket error:', error);
        }
      };

      socket.onclose = () => {
        setConnected(false);

        if (!closedByApp) {
          reconnectTimer = window.setTimeout(connect, RECONNECT_DELAY);
        }
      };
    };

    // Delaying the initial connect avoids React Strict Mode's dev-only
    // mount/unmount cycle from closing the socket before the handshake finishes.
    connectTimer = window.setTimeout(connect, 0);

    return () => {
      closedByApp = true;
      closingRef.current = true;
      window.clearTimeout(connectTimer);
      window.clearTimeout(reconnectTimer);
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.close();
      }
    };
  }, []);

  return { connected };
}

import { useState, useEffect, useCallback, useRef } from 'react';

const WS_URL = 'ws://localhost:4000/ws';
const RECONNECT_DELAY = 3000;

export function useWebSocket() {
  const [ws, setWs] = useState(null);
  const [connected, setConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState(null);

  const reconnectTimerRef = useRef(null);
  const shouldReconnectRef = useRef(true);

  // Connect to WebSocket
  const connect = useCallback(() => {
    try {
      const socket = new WebSocket(WS_URL);

      socket.onopen = () => {
        console.log('✅ WebSocket connected');
        setConnected(true);
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          setLastMessage(message);
        } catch (error) {
          console.error('Failed to parse WebSocket message:', error);
        }
      };

      socket.onerror = (error) => {
        console.error('❌ WebSocket error:', error);
      };

      socket.onclose = () => {
        console.log('WebSocket disconnected, reconnecting...');
        setConnected(false);

        // Reconnect after delay
        if (shouldReconnectRef.current) {
          reconnectTimerRef.current = setTimeout(connect, RECONNECT_DELAY);
        }
      };

      setWs(socket);
    } catch (error) {
      console.error('Failed to connect to WebSocket:', error);
      if (shouldReconnectRef.current) {
        reconnectTimerRef.current = setTimeout(connect, RECONNECT_DELAY);
      }
    }
  }, []);

  // Connect on mount
  useEffect(() => {
    connect();

    // Cleanup on unmount
    return () => {
      shouldReconnectRef.current = false;

      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }

      if (ws) {
        ws.close();
      }
    };
  }, [connect, ws]);

  return {
    connected,
    lastMessage
  };
}

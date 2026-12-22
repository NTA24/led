import { useEffect } from 'react';

function readMessage(data) {
  if (typeof data !== 'string') return undefined;

  let payload;
  try {
    payload = JSON.parse(data);
  } catch {
    return data;
  }

  if (typeof payload === 'string') return payload;

  if (payload && typeof payload === 'object') {
    return [payload.content, payload.message, payload.text].find(
      (value) => typeof value === 'string',
    );
  }

  return data;
}

export default function useLedWebSocket(url, onMessage) {
  useEffect(() => {
    if (!url) return;

    let socket;
    let retryTimer;
    let active = true;

    function connect() {
      try {
        socket = new WebSocket(url);
      } catch (error) {
        console.error('Invalid WebSocket URL:', error);
        return;
      }

      socket.addEventListener('message', (event) => {
        if (!active) return;

        const text = readMessage(event.data);
        if (text !== undefined) onMessage(text);
      });

      socket.addEventListener('close', () => {
        if (active) retryTimer = window.setTimeout(connect, 2000);
      });
    }

    connect();

    return () => {
      active = false;
      window.clearTimeout(retryTimer);
      socket?.close();
    };
  }, [url, onMessage]);
}

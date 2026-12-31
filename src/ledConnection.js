import { ledTimeoutMs } from './config.js';

const firstRetryMs = 150;

// A WebSocket and its SSE fallback must never drive the display at the same time.
export function connectLed(receive, onState) {
  let transport;
  let timer;
  let cursor;
  let retryMs = firstRetryMs;

  function endpoint(path) {
    return cursor ? `${path}?since=${encodeURIComponent(cursor)}` : path;
  }

  function disconnect() {
    clearTimeout(timer);
    const previous = transport;
    transport = undefined;
    previous?.close();
  }

  function retry(open) {
    disconnect();
    timer = setTimeout(open, retryMs);
    retryMs = Math.min(retryMs * 2, 3000);
  }

  // A stalled connection may never fire close or error.
  function watchConnection() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      console.warn('[LED] Connection timed out. Reconnecting.');
      disconnect();
      connect();
    }, ledTimeoutMs);
  }

  function message({ data, currentTarget, type }) {
    if (currentTarget !== transport || typeof data !== 'string') return;
    let event;
    try {
      event = JSON.parse(data);
    } catch {
      return;
    }
    if (!event || typeof event !== 'object') return;
    watchConnection();
    if (typeof event.cursor === 'string') cursor = event.cursor;
    if (event.state !== 'connecting') retryMs = firstRetryMs;
    if (event.type === 'heartbeat') return;
    if (type === 'subscription' || event.type === 'subscription') onState(event.state, event.channel);
    else receive(event);
  }

  function fallback() {
    console.warn('[LED] WebSocket unavailable. Using /api/led.');
    const stream = new EventSource(endpoint('/api/led'));
    transport = stream;
    watchConnection();
    stream.addEventListener('subscription', message);
    stream.onmessage = message;
    stream.onerror = () => {
      if (stream !== transport) return;
      // Replace the native retry so it resumes from the latest receipt.
      retry(stream.readyState === EventSource.CLOSED ? connect : fallback);
    };
  }

  function connect() {
    const url = new URL(endpoint('/api/websocket'), location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    let socket;
    try {
      socket = new WebSocket(url.href);
    } catch {
      return fallback();
    }
    transport = socket;
    let started = false;
    timer = setTimeout(() => {
      disconnect();
      fallback();
    }, 1500);
    socket.onmessage = (event) => {
      started = true;
      message(event);
    };
    socket.onclose = () => {
      if (socket !== transport) return;
      if (started) return retry(connect);
      disconnect();
      fallback();
    };
  }

  connect();
  return disconnect;
}

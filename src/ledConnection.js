// A WebSocket and its SSE fallback must never drive the display at the same time.
export function connectLed(receive, onState) {
  let transport;
  let timer;

  function disconnect() {
    clearTimeout(timer);
    const previous = transport;
    transport = undefined;
    previous?.close();
  }

  // Both endpoints send a heartbeat every 15s. A stalled connection may
  // never fire close or error, even though no more messages can arrive.
  function watchConnection() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      console.warn('[LED] Connection timed out. Reconnecting.');
      disconnect();
      connect();
    }, 35000);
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
    if (event.type === 'heartbeat') return;
    if (type === 'subscription' || event.type === 'subscription') onState(event.state, event.channel);
    else receive(event);
  }

  function fallback() {
    console.warn('[LED] WebSocket unavailable. Using /api/led.');
    const stream = new EventSource('/api/led');
    transport = stream;
    watchConnection();
    stream.addEventListener('subscription', message);
    stream.onmessage = message;
    stream.onerror = () => {
      // EventSource retries network errors itself but closes after HTTP errors.
      if (stream === transport && stream.readyState === EventSource.CLOSED) {
        disconnect();
        timer = setTimeout(connect, 2000);
      }
    };
  }

  function connect() {
    const url = new URL('/api/websocket', location.href);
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
    }, 10000);
    socket.onmessage = (event) => {
      started = true;
      message(event);
    };
    socket.onclose = () => {
      if (socket !== transport) return;
      disconnect();
      if (!started) return fallback();
      // Vercel periodically ends long-lived function invocations.
      timer = setTimeout(connect, 1000);
    };
  }

  connect();
  return disconnect;
}

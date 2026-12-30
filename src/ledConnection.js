// A WebSocket and its SSE fallback must never drive the display at the same time.
export function connectLed(receive, onState) {
  let transport;
  let timer;
  let closed = false;

  function message({ data }) {
    if (closed) return;
    if (!data.startsWith('{')) return;
    let event;
    try {
      event = JSON.parse(data);
    } catch {
      return;
    }
    if (event.type === 'subscription') onState(event.state, event.channel);
    else receive(event);
  }

  function fallback() {
    console.warn('[LED] WebSocket unavailable. Using /api/led.');
    const stream = new EventSource('/api/led');
    transport = stream;
    stream.addEventListener('subscription', ({ data }) => {
      const { state, channel } = JSON.parse(data);
      if (!closed) onState(state, channel);
    });
    stream.onmessage = message;
    stream.onerror = () => {
      // EventSource retries network errors itself but closes after HTTP errors.
      if (!closed && stream.readyState === EventSource.CLOSED) {
        timer = setTimeout(connect, 2000);
      }
    };
  }

  function connect() {
    if (closed) return;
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
      socket.onclose = socket.onmessage = null;
      socket.close();
      fallback();
    }, 10000);
    socket.onmessage = (event) => {
      clearTimeout(timer);
      started = true;
      message(event);
    };
    socket.onclose = () => {
      clearTimeout(timer);
      if (closed) return;
      if (!started) return fallback();
      // Vercel periodically ends long-lived function invocations.
      timer = setTimeout(connect, 1000);
    };
  }

  connect();
  return () => {
    closed = true;
    clearTimeout(timer);
    transport.close();
  };
}

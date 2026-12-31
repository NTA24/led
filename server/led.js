import { randomUUID } from 'node:crypto';
import { subscribeToLed } from '../src/ledSubscription.js';
import { ledConfig, ledHeartbeatMs, ledTimeoutMs } from '../src/config.js';
import { createSsoSession } from './sso.js';

const reconnectWindowMs = ledTimeoutMs + ledHeartbeatMs;
const maxRecentCommands = 32;

// One LED subscription per server, shared by all open displays.
export function createLedFeed(env) {
  const session = env.LED_SSO_USERNAME && env.LED_SSO_PASSWORD ? createSsoSession(env) : null;
  const config = ledConfig(env);
  const { channel } = config;
  const displays = new Set();
  const recent = [];
  let cursor = randomUUID();
  let idleTimer;
  let stop;
  let state = 'connecting';

  function disconnect() {
    clearTimeout(idleTimer);
    stop?.();
    stop = undefined;
    state = 'connecting';
    recent.length = 0;
    cursor = randomUUID();
  }

  function broadcast(message) {
    for (const send of displays) send(message);
  }

  function updateState(nextState) {
    if (state === nextState) return;
    if (!displays.size) return disconnect();
    state = nextState;
    broadcast({ type: 'subscription', state, channel, cursor });
  }

  function connect() {
    stop = subscribeToLed(config, session?.getAccessToken, (command) => {
      // A receipt, even one with a repeated event_id, has its own cursor.
      const message = { ...command, cursor: randomUUID() };
      const expiresAt = Date.now() + Math.min(reconnectWindowMs, command.display_seconds * 1000);
      recent.push({ after: cursor, message, expiresAt });
      if (recent.length > maxRecentCommands) recent.shift();
      cursor = message.cursor;
      broadcast(message);
      console.info('[Centrifugo] LED', command.type, channel);
    }, {
      onReady: () => updateState('ready'),
      onConnecting: () => updateState('connecting'),
      onDenied: () => updateState('denied'),
    });
  }

  return function subscribe(send, since) {
    if (!session && (env.LED_SSO_USERNAME || env.LED_SSO_PASSWORD)) {
      send({ type: 'subscription', state: 'denied', channel });
      return () => {};
    }
    clearTimeout(idleTimer);
    displays.add(send);
    const start = recent.findIndex(entry => entry.after === since);
    send({ type: 'subscription', state, channel, cursor: start < 0 ? cursor : since });
    if (start >= 0) {
      const now = Date.now();
      for (const entry of recent.slice(start)) {
        if (entry.expiresAt > now) send(entry.message);
      }
    }
    if (!stop) connect();
    return () => {
      if (!displays.delete(send) || displays.size) return;
      if (state !== 'ready') return disconnect();
      // Keep receiving while the last display reconnects or switches to SSE.
      idleTimer = setTimeout(disconnect, reconnectWindowMs);
      idleTimer.unref();
    };
  };
}

export function createLedStream(env, subscribe = createLedFeed(env)) {
  return function stream(request, response) {
    if (request.method !== 'GET') return response.writeHead(405).end();
    response.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    });
    const heartbeat = setInterval(() => response.write('data: {"type":"heartbeat"}\n\n'), ledHeartbeatMs);
    const since = new URLSearchParams(request.url.split('?')[1]).get('since');
    const unsubscribe = subscribe((message) => {
      if (message.type === 'subscription') {
        const { state, channel, cursor } = message;
        return response.write(`event: subscription\ndata: ${JSON.stringify({ state, channel, cursor })}\n\n`);
      }
      const data = typeof message === 'string' ? message : JSON.stringify(message);
      response.write(`data: ${data}\n\n`);
    }, since);
    response.once('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  };
}

import { subscribeToLed } from '../src/ledSubscription.js';
import { ledConfig } from '../src/config.js';
import { createSsoSession } from './sso.js';

// One LED subscription per server, shared by all open displays.
export function createLedFeed(env) {
  const session = env.LED_SSO_USERNAME && env.LED_SSO_PASSWORD ? createSsoSession(env) : null;
  const config = ledConfig(env);
  const { channel } = config;
  const displays = new Set();
  let stop;
  let state = 'connecting';

  function broadcast(message) {
    for (const send of displays) send(message);
  }

  function updateState(nextState) {
    if (state === nextState) return;
    state = nextState;
    broadcast({ type: 'subscription', state, channel });
  }

  function connect() {
    stop = subscribeToLed(config, session?.getAccessToken, (command) => {
      console.info('[Centrifugo] LED', command.type, channel);
      broadcast(command);
    }, {
      onReady: () => updateState('ready'),
      onConnecting: () => updateState('connecting'),
      onDenied: () => updateState('denied'),
    });
  }

  return function subscribe(send) {
    if (!session && (env.LED_SSO_USERNAME || env.LED_SSO_PASSWORD)) {
      send({ type: 'subscription', state: 'denied', channel });
      return () => {};
    }
    displays.add(send);
    send({ type: 'subscription', state, channel });
    if (!stop) connect();
    return () => {
      displays.delete(send);
      if (!displays.size) {
        stop?.();
        stop = undefined;
        state = 'connecting';
      }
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
    const heartbeat = setInterval(() => response.write('data: {"type":"heartbeat"}\n\n'), 15000);
    const unsubscribe = subscribe((message) => {
      if (message.type === 'subscription') {
        const { state, channel } = message;
        return response.write(`event: subscription\ndata: ${JSON.stringify({ state, channel })}\n\n`);
      }
      const data = typeof message === 'string' ? message : JSON.stringify(message);
      response.write(`data: ${data}\n\n`);
    });
    response.once('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  };
}

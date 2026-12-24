import { subscribeToCamera } from '../src/camera.js';
import { cameraConfig } from '../src/config.js';
import { createSsoSession } from './sso.js';

// One authenticated camera subscription per server, shared by all open displays.
export function createLedStream(env) {
  const session = env.LED_SSO_USERNAME && env.LED_SSO_PASSWORD && createSsoSession(env);
  const config = cameraConfig(env);
  const channel = `camera:building-${config.buildingId}`;
  const displays = new Set();
  let stop;
  let state = 'connecting';

  function broadcast(message) {
    for (const display of displays) display.write(`data: ${message}\n\n`);
  }

  function statusFrame() {
    return `event: subscription\ndata: ${JSON.stringify({ state, channel })}\n\ndata: ${state}\n\n`;
  }

  function updateState(nextState) {
    if (state === nextState) return;
    state = nextState;
    for (const display of displays) display.write(statusFrame());
  }

  function connect() {
    const getToken = async (force) => {
      const token = await session.getAccessToken(force);
      config.tenantId ||= session.getTenantId();
      return token;
    };
    stop = subscribeToCamera(config, getToken, (command) => {
      console.info('[Centrifugo] LED', command.type ?? command, channel);
      broadcast(typeof command === 'string' ? command : JSON.stringify(command));
    }, {
      onReady: () => updateState('ready'),
      onConnecting: () => updateState('connecting'),
      onDenied: () => updateState('denied'),
    });
  }

  return function stream(request, response) {
    if (request.method !== 'GET') return response.writeHead(405).end();
    response.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    });
    if (!session) return response.end('data: manual\n\n');

    response.write(statusFrame());
    displays.add(response);
    const heartbeat = setInterval(() => response.write(': keepalive\n\n'), 15000);
    response.once('close', () => {
      clearInterval(heartbeat);
      displays.delete(response);
      if (!displays.size) {
        stop?.();
        stop = undefined;
        state = 'connecting';
      }
    });
    if (!stop) connect();
  };
}

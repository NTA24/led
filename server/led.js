import { subscribeToCamera } from '../src/camera.js';
import { cameraConfig } from '../src/config.js';
import { createSsoSession } from './sso.js';

// One authenticated camera subscription per server, shared by all open displays.
export function createLedStream(env) {
  const session = env.LED_SSO_USERNAME && env.LED_SSO_PASSWORD && createSsoSession(env);
  const displays = new Set();
  let stop;
  let ready = false;

  function broadcast(message) {
    for (const display of displays) display.write(`data: ${message}\n\n`);
  }

  function connect() {
    const config = cameraConfig(env);
    const getToken = async (force) => {
      const token = await session.getAccessToken(force);
      config.tenantId ||= session.getTenantId();
      return token;
    };
    stop = subscribeToCamera(config, getToken, () => broadcast('trigger'), {
      onReady() {
        ready = true;
        broadcast('ready');
      },
      onDenied() {
        ready = false;
        broadcast('denied');
      },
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

    response.write(ready ? 'data: ready\n\n' : ': connecting\n\n');
    displays.add(response);
    const heartbeat = setInterval(() => response.write(': keepalive\n\n'), 15000);
    response.once('close', () => {
      clearInterval(heartbeat);
      displays.delete(response);
      if (!displays.size) {
        stop?.();
        stop = undefined;
        ready = false;
      }
    });
    if (!stop) connect();
  };
}

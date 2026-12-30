import { once } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import sirv from 'sirv';
import { createLedFeed, createLedStream } from '../server/led.js';
import { attachLedWebSocket } from '../server/websocket.js';

const local = new URL('http://127.0.0.1:4173/');

export async function startLocalLed(window) {
  const serve = sirv(fileURLToPath(new URL('../dist/', import.meta.url)));
  const localEnv = new URL('../.env.local', import.meta.url);
  const env = {
    ...(existsSync(localEnv) && parseEnv(readFileSync(localEnv, 'utf8'))),
    ...process.env,
  };
  const subscribe = createLedFeed(env);
  const stream = createLedStream(env, subscribe);

  const server = createServer((request, response) => {
    if (request.headers.host !== local.host || request.method !== 'GET') {
      response.writeHead(400).end();
      return;
    }
    if (!URL.canParse(request.url, local)) {
      response.writeHead(400).end();
      return;
    }
    const url = new URL(request.url, local);
    if (url.pathname === '/api/led') return stream(request, response);
    serve(request, response);
  });
  attachLedWebSocket(server, subscribe);
  server.listen(Number(local.port), local.hostname);
  await once(server, 'listening');
  window.once('closed', () => server.close());

  window.webContents.on('will-navigate', (event) => {
    if (new URL(event.url).origin !== local.origin) event.preventDefault();
  });
  window.once('ready-to-show', () => window.show());
  await window.loadURL(local.href);
}

import { shell } from 'electron';
import { once } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import sirv from 'sirv';
import { createLedStream } from '../server/led.js';

const local = new URL('http://127.0.0.1:4173/');

export async function startLocalLed(window) {
  const serve = sirv(fileURLToPath(new URL('../dist/', import.meta.url)));
  const localEnv = new URL('../.env.local', import.meta.url);
  const stream = createLedStream({
    ...(existsSync(localEnv) && parseEnv(readFileSync(localEnv, 'utf8'))),
    ...process.env,
  });
  let loginState;
  let loginAttempt = 0;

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
    if (url.pathname !== '/' || !url.searchParams.has('state')) {
      serve(request, response);
      return;
    }
    if (!loginState || url.searchParams.get('state') !== loginState) {
      response.writeHead(400).end();
      return;
    }
    loginState = undefined;
    response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end('Đã chuyển kết quả đăng nhập về LED. Bạn có thể đóng tab này.');
    // Changing only the fragment would skip page initialization and Keycloak's callback checks.
    window.loadURL(`${local}?login=${++loginAttempt}#${url.searchParams}`).catch(() => window.close());
  });
  server.listen(Number(local.port), local.hostname);
  await once(server, 'listening');
  window.once('closed', () => server.close());

  window.webContents.on('will-navigate', (event) => {
    const url = new URL(event.url);
    if (url.origin === local.origin) return;
    event.preventDefault();
    if (
      url.protocol !== 'https:' ||
      !url.pathname.endsWith('/protocol/openid-connect/auth') ||
      url.searchParams.get('redirect_uri') !== local.href
    ) return;

    // A loopback HTTP callback can receive a code in the query, never a URL fragment.
    url.searchParams.set('response_mode', 'query');
    loginState = url.searchParams.get('state');
    window.minimize();
    shell.openExternal(url.href).catch(() => window.close());
  });
  window.webContents.on('did-finish-load', () => {
    if (!loginState) {
      window.restore();
      window.show();
    }
  });
  await window.loadURL(local.href);
}

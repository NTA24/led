import { WebSocket, WebSocketServer } from 'ws';
import { ledHeartbeatMs } from '../src/config.js';

// Only the server authenticates to Centrifugo. Displays cannot select another
// channel, publish commands or request credentials through this socket.
export function attachLedWebSocket(server, subscribe) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  server.on('upgrade', (request, socket, head) => {
    const [path, query] = request.url.split('?');
    if (path !== '/api/websocket') return; // Leave Vite's HMR socket alone.
    const { origin, host } = request.headers;
    if (!host || (origin !== `https://${host}` && origin !== `http://${host}`)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }

    wss.handleUpgrade(request, socket, head, (client) => {
      client.on('error', () => client.terminate());
      client.on('message', () => client.close(1008, 'Read only'));
      const unsubscribe = subscribe((message) => {
        if (client.readyState !== WebSocket.OPEN) return;
        if (client.bufferedAmount > 1024 * 1024) return client.terminate();
        client.send(typeof message === 'string' ? message : JSON.stringify(message));
      }, new URLSearchParams(query).get('since'));
      let alive = true;
      client.on('pong', () => { alive = true; });
      const heartbeat = setInterval(() => {
        if (!alive) return client.terminate();
        alive = false;
        client.ping();
        // The browser handles ping/pong internally, outside the page's JS.
        client.send('{"type":"heartbeat"}');
      }, ledHeartbeatMs);
      client.once('close', () => {
        clearInterval(heartbeat);
        unsubscribe();
      });
    });
  });
}

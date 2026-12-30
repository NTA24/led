import { createServer } from 'node:http';
import { createLedFeed } from '../server/led.js';
import { attachLedWebSocket } from '../server/websocket.js';

const server = createServer((request, response) => {
  response.writeHead(426, { Upgrade: 'websocket' }).end();
});
attachLedWebSocket(server, createLedFeed(process.env));
export default server;

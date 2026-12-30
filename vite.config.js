import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { createLedFeed, createLedStream } from './server/led.js';
import { attachLedWebSocket } from './server/websocket.js';

function serveLed(server) {
  const env = loadEnv(server.config.mode, server.config.root, ['VITE_', 'LED_SSO_']);
  const subscribe = createLedFeed(env);
  if (server.httpServer) attachLedWebSocket(server.httpServer, subscribe);
  server.middlewares.use('/api/led', createLedStream(env, subscribe));
}

export default defineConfig({
  base: './',
  build: {
    target: 'chrome83',
    cssTarget: 'chrome83',
  },
  plugins: [
    react(),
    { name: 'led', configureServer: serveLed, configurePreviewServer: serveLed },
  ],
});

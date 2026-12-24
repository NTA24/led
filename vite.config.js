import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { createLedStream } from './server/led.js';

function serveLed(server) {
  const env = loadEnv(server.config.mode, server.config.root, ['VITE_', 'LED_SSO_']);
  server.middlewares.use('/api/led', createLedStream(env));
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

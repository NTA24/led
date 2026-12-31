import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { WebSocketServer } from 'ws';
import { subscribeToLed } from '../src/ledSubscription.js';
import { ledConfig } from '../src/config.js';

test('LED uses SSO only on connect and receives events after reconnect', { timeout: 6000 }, async t => {
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await once(server, 'listening');
  const config = ledConfig({
    VITE_BUILDING_ID: 'a',
    VITE_CENTRIFUGO_WS_URL: 'ws://127.0.0.1:' + server.address().port,
  });
  const channel = 'led:building-a';
  const display = { type: 'led_display.v1', display_message: 'Welcome', display_seconds: 5 };
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 400 }));
  const connections = [];
  const subscriptions = [];
  const frames = [];
  server.on('connection', socket => {
    socket.on('message', frame => {
      const lines = frame.toString().trim().split('\n');
      frames.push(lines.length);
      for (const line of lines) {
        const { id, connect, subscribe } = JSON.parse(line);
        if (connect) {
          connections.push(connect.token);
          socket.send(JSON.stringify({ id, connect: { client: 'test' } }));
        }
        if (subscribe) {
          subscriptions.push(subscribe);
          if (subscriptions.length === 1) {
            socket.send(JSON.stringify({ id, subscribe: { recoverable: true, epoch: 'abc', offset: 5 } }));
            const pub = { offset: 6, data: { ...display, building_id: 'b' } };
            socket.send(JSON.stringify({ push: { channel, pub } }));
            socket.close(3001, 'reconnect');
          } else {
            socket.send(JSON.stringify({ id, subscribe: {
              recoverable: true, was_recovering: true, recovered: true, epoch: 'abc', offset: 7,
              publications: [{ offset: 7, data: { ...display, display_message: 'Recovered' } }],
            } }));
            const publish = data => socket.send(JSON.stringify({ push: { channel, pub: { data } } }));
            publish({ ...display, type: 'camera_ai_event.v1', event_type: 'video.led.triggered', display_message: 'Old' });
            publish({ ...display, building_id: 'b', display_message: 'Other building' });
            publish({ ...display, tenant_id: config.projectId, building_id: 'a' });
          }
        }
      }
    });
  });
  const received = Promise.withResolvers();
  const commands = [];
  let ready = 0;
  const stop = subscribeToLed(config, async () => 'test-sso', command => {
    commands.push(command);
    if (commands.length === 2) received.resolve();
  }, {
    onReady: () => ready++,
    onDenied: () => received.reject(new Error('LED subscription denied')),
  });
  t.after(() => {
    stop();
    for (const socket of server.clients) socket.terminate();
    server.close();
  });
  await received.promise;
  assert.deepEqual(commands, [{ ...display, display_message: 'Recovered' }, display]);
  assert.equal(ready, 2);
  assert.deepEqual(connections, ['test-sso', 'test-sso']);
  assert.deepEqual(frames, [1, 1, 1, 1]);
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(subscriptions.length, 2);
  assert.equal(subscriptions[0].recoverable, true);
  assert.equal(subscriptions[1].recover, true);
  assert.equal(subscriptions[1].epoch, 'abc');
  assert.equal(subscriptions[1].offset, 6);
  for (const request of subscriptions) {
    assert.equal(request.channel, channel);
    assert.equal('token' in request, false);
  }
});

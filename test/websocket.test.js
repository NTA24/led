import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { WebSocket, WebSocketServer } from 'ws';
import { createLedFeed, createLedStream } from '../server/led.js';
import { attachLedWebSocket } from '../server/websocket.js';

async function endpoint(t, subscribe) {
  const server = createServer(createLedStream({}, subscribe));
  attachLedWebSocket(server, subscribe);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const host = '127.0.0.1:' + server.address().port;
  t.after(() => server.close());
  return {
    open(origin = 'http://' + host) {
      const socket = new WebSocket('ws://' + host + '/api/websocket', { origin });
      t.after(() => socket.terminate());
      return socket;
    },
    stream: 'http://' + host + '/api/led',
  };
}

test('WebSocket sends subscription and LED frames and disconnects on writes', async t => {
  let publish;
  let stopped = false;
  const status = { type: 'subscription', state: 'ready', channel: 'led:building-a' };
  const { open } = await endpoint(t, send => {
    publish = send;
    send(status);
    return () => { stopped = true; };
  });
  const socket = open();
  const next = async () => (await once(socket, 'message'))[0].toString();
  assert.deepEqual(JSON.parse(await next()), status);
  const display = { type: 'led_display.v1', event_id: 'a', display_seconds: 5, display_message: 'Xin chào' };
  publish(display);
  assert.deepEqual(JSON.parse(await next()), display);
  socket.send(JSON.stringify(display));
  assert.equal((await once(socket, 'close'))[0], 1008);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(stopped, true);
});

test('another origin cannot open the display socket', async t => {
  const { open } = await endpoint(t, () => assert.fail('unexpected subscription'));
  const socket = open('https://other.example');
  const [error] = await once(socket, 'error');
  assert.match(error.message, /403/);
});

async function anonymousFeed(t) {
  const upstream = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await once(upstream, 'listening');
  t.after(() => {
    for (const socket of upstream.clients) socket.terminate();
    upstream.close();
  });
  const calls = [];
  upstream.on('connection', socket => {
    socket.on('message', raw => {
      const command = JSON.parse(raw.toString());
      calls.push(command);
      if (command.connect) socket.send(JSON.stringify({ id: command.id, connect: { client: 'test' } }));
      if (command.subscribe) socket.send(JSON.stringify({ id: command.id, subscribe: {} }));
    });
  });
  const subscribe = createLedFeed({
    VITE_CENTRIFUGO_WS_URL: 'ws://127.0.0.1:' + upstream.address().port,
    VITE_BUILDING_ID: 'a',
  });
  return { subscribe, upstream, calls };
}

test('displays automatically subscribe without a login on anonymous Centrifugo servers', { timeout: 5000 }, async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }));
  const { subscribe, calls } = await anonymousFeed(t);
  const { open } = await endpoint(t, subscribe);
  const first = open();
  const read = async socket => JSON.parse((await once(socket, 'message'))[0].toString());
  const initial = await read(first);
  assert.equal(initial.state, 'connecting');
  assert.ok(initial.cursor);
  const status = { type: 'subscription', state: 'ready', channel: 'led:building-a', cursor: initial.cursor };
  assert.deepEqual(await read(first), status);
  assert.deepEqual(await read(open()), status);
  assert.equal(calls.length, 2);
  assert.equal('token' in calls[0].connect, false);
  assert.equal(calls[1].subscribe.channel, status.channel);
  assert.equal('token' in calls[1].subscribe, false);
  assert.equal(fetch.mock.callCount(), 0);
});

test('a returning display resumes only unexpired receipts, even when event IDs repeat', { timeout: 5000 }, async t => {
  t.mock.timers.enable({ apis: ['Date'] });
  const { subscribe, upstream, calls } = await anonymousFeed(t);
  const ready = Promise.withResolvers();
  const leave = subscribe(message => {
    if (message.state === 'ready') ready.resolve(message.cursor);
  });
  const before = await ready.promise;
  const [socket] = upstream.clients;
  const display = { type: 'led_display.v1', event_id: 'a', display_seconds: 5, display_message: 'Welcome' };
  async function publish(data) {
    socket.send(JSON.stringify({ push: { channel: 'led:building-a', pub: { data } } }));
    socket.ping();
    await once(socket, 'pong');
  }
  leave();
  await publish({ ...display, display_seconds: 1, display_message: 'Expired' });
  t.mock.timers.tick(1000);
  await publish(display);
  await publish(display);

  const replay = [];
  const leaveAgain = subscribe(message => replay.push(message), before);
  assert.equal(replay.length, 3);
  assert.equal(replay[0].state, 'ready');
  assert.deepEqual(replay.slice(1).map(({ cursor, ...command }) => command), [display, display]);
  assert.notEqual(replay[1].cursor, replay[2].cursor);
  leaveAgain();
  for (const since of [replay[2].cursor, undefined, 'unknown']) {
    const received = [];
    const stop = subscribe(message => received.push(message), since);
    assert.equal(received.length, 1);
    assert.equal(received[0].cursor, replay[2].cursor);
    stop();
  }
  assert.equal(calls.length, 2);
});

test('incomplete server credentials never prompt the viewer or downgrade to anonymous', () => {
  const messages = [];
  const subscribe = createLedFeed({ LED_SSO_USERNAME: 'display', VITE_BUILDING_ID: 'a' });
  const stop = subscribe(message => messages.push(message));
  assert.deepEqual(messages, [{ type: 'subscription', state: 'denied', channel: 'led:building-a' }]);
  stop();
});

test('SSE fallback sends the subscription and display without a login step', async t => {
  const display = { type: 'led_display.v1', display_message: 'Welcome', display_seconds: 5 };
  const { stream } = await endpoint(t, send => {
    send({ type: 'subscription', state: 'ready', channel: 'led:building-a' });
    send(display);
    return () => {};
  });
  const response = await fetch(stream);
  assert.equal(response.headers.get('content-type'), 'text/event-stream');
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let data = '';
  while (data.split('\n\n').length < 3) {
    const chunk = await reader.read();
    if (chunk.done) break;
    data += chunk.value;
  }
  await reader.cancel();
  assert.equal(data,
    'event: subscription\ndata: {"state":"ready","channel":"led:building-a"}\n\n' +
    `data: ${JSON.stringify(display)}\n\n`);
});

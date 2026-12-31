import assert from 'node:assert/strict';
import test from 'node:test';
import { connectLed } from '../src/ledConnection.js';
import { createLedReceiver } from '../src/ledDisplay.js';
import { ledHeartbeatMs, ledTimeoutMs } from '../src/config.js';

test('after a display expires, a silent socket is replaced and the next message plays once', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const sockets = [];
  const originalSocket = globalThis.WebSocket;
  t.after(() => {
    delete globalThis.location;
    globalThis.WebSocket = originalSocket;
  });
  globalThis.location = new URL('https://led.example/');
  globalThis.WebSocket = class {
    constructor(url) {
      this.url = url;
      sockets.push(this);
    }
    publish(data) {
      this.onmessage({ currentTarget: this, type: 'message', data: JSON.stringify(data) });
    }
    close() {
      this.onclose();
    }
  };

  const commands = [];
  const receiver = createLedReceiver(command => commands.push(command));
  const disconnect = connectLed(receiver.receive, () => {});
  const first = { type: 'led_display.v1', display_message: 'First', display_seconds: 2 };
  const second = { ...first, display_message: 'Second' };
  const stop = { type: 'stop' };
  sockets[0].publish({ ...first, cursor: 'receipt-1' });
  t.mock.timers.tick(2000);
  assert.deepEqual(commands, [first, stop]);

  t.mock.timers.tick(ledHeartbeatMs - 2000);
  sockets[0].publish({ type: 'heartbeat' });
  t.mock.timers.tick(ledTimeoutMs - 1);
  assert.equal(sockets.length, 1);
  t.mock.timers.tick(1);
  assert.equal(sockets.length, 2);
  assert.equal(sockets[1].url, 'wss://led.example/api/websocket?since=receipt-1');
  sockets[0].publish(first);
  sockets[1].publish(second);
  t.mock.timers.tick(2000);
  assert.deepEqual(commands, [first, stop, second, stop]);

  disconnect();
  t.mock.timers.tick(ledTimeoutMs);
  assert.equal(sockets.length, 2);
});

test('a stalled handshake quickly switches to SSE and retries from the latest SSE cursor', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const streams = [];
  const originalSocket = globalThis.WebSocket;
  const originalStream = globalThis.EventSource;
  t.after(() => {
    delete globalThis.location;
    globalThis.WebSocket = originalSocket;
    globalThis.EventSource = originalStream;
  });
  globalThis.location = new URL('https://led.example/');
  globalThis.WebSocket = class {
    close() { this.onclose(); }
  };
  globalThis.EventSource = class {
    static CLOSED = 2;
    constructor(url) {
      this.url = url;
      streams.push(this);
    }
    addEventListener(type, handler) { this[type] = handler; }
    close() { this.readyState = 2; }
  };
  const commands = [];
  const disconnect = connectLed(command => commands.push(command), () => {});
  t.mock.timers.tick(1500);
  assert.equal(streams[0].url, '/api/led');
  const data = JSON.stringify({ type: 'led_display.v1', cursor: 'receipt-2' });
  streams[0].onmessage({ currentTarget: streams[0], data });
  streams[0].onerror();
  assert.equal(streams[0].readyState, 2);
  t.mock.timers.tick(150);
  assert.equal(streams[1].url, '/api/led?since=receipt-2');
  streams[0].onmessage({ currentTarget: streams[0], data });
  assert.equal(commands.length, 1);
  disconnect();
});

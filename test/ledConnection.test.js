import assert from 'node:assert/strict';
import test from 'node:test';
import { connectLed } from '../src/ledConnection.js';
import { createLedReceiver } from '../src/ledDisplay.js';

test('after a display expires, a silent socket is replaced and the next message plays once', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const sockets = [];
  const originalSocket = globalThis.WebSocket;
  t.after(() => {
    delete globalThis.location;
    globalThis.WebSocket = originalSocket;
  });
  globalThis.location = new URL('https://led.example/');
  globalThis.WebSocket = class {
    constructor() {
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
  sockets[0].publish(first);
  t.mock.timers.tick(2000);
  assert.deepEqual(commands, [first, stop]);

  t.mock.timers.tick(13000);
  sockets[0].publish({ type: 'heartbeat' });
  t.mock.timers.tick(34999);
  assert.equal(sockets.length, 1);
  t.mock.timers.tick(1);
  assert.equal(sockets.length, 2);
  sockets[0].publish(first);
  sockets[1].publish(second);
  t.mock.timers.tick(2000);
  assert.deepEqual(commands, [first, stop, second, stop]);

  disconnect();
  t.mock.timers.tick(35000);
  assert.equal(sockets.length, 2);
});

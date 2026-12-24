import assert from 'node:assert/strict';
import test from 'node:test';
import { getLedCommand } from '../src/camera.js';
import { createLedReceiver } from '../src/ledDisplay.js';

const scope = { buildingId: 'a', projectId: 'b', tenantId: 'c' };
const display = {
  type: 'led_display.v1',
  event_id: 'd08ad7c2-f6b5-43b4-839f-99f517e26610',
  display_message: 'Xin chào',
  display_seconds: 30,
};

test('identifies led_display.v1 by type, filters scope and forwards only display fields', () => {
  const event = {
    ...display, message_type: 'LED_DISPLAY', building_id: 'a', project_id: 'b',
    occurred_at: '2026-12-24T03:08:45Z',
  };
  assert.deepEqual(getLedCommand(display, scope), display);
  assert.deepEqual(getLedCommand(JSON.stringify(event), scope), display);
  for (const field of ['project_id', 'building_id', 'tenant_id', 'type']) {
    assert.equal(getLedCommand({ ...event, [field]: 'other' }, scope), null);
  }
});

test('requires a usable ID, message and integer duration of 1–3600 seconds', () => {
  for (const seconds of [1, 3600]) {
    const event = { ...display, display_seconds: seconds };
    assert.deepEqual(getLedCommand(event, scope), event);
  }
  for (const seconds of [0, -1, 3601, 1.5, '30', null, undefined]) {
    assert.equal(getLedCommand({ ...display, display_seconds: seconds }, scope), null);
  }
  for (const field of ['event_id', 'display_message']) {
    for (const value of ['', '  ', undefined, 42]) {
      assert.equal(getLedCommand({ ...display, [field]: value }, scope), null);
    }
  }
});

function screen(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const commands = [];
  const receiver = createLedReceiver(command => commands.push(command));
  return { ...receiver, commands, tick: ms => t.mock.timers.tick(ms) };
}

test('times from receipt and ignores duplicates during and after display', t => {
  const { receive, commands, tick } = screen(t);
  receive(JSON.stringify({ ...display, occurred_at: '2000-01-01T00:00:00Z' }));
  tick(29999);
  receive({ ...display, display_message: 'duplicate', display_seconds: 3600 });
  assert.deepEqual(commands, [display]);
  tick(1);
  receive(display);
  assert.deepEqual(commands, [display, { type: 'stop' }]);
});

test('a newer message replaces the previous timer and earlier IDs stay suppressed', t => {
  const { receive, commands, tick } = screen(t);
  const next = { ...display, event_id: 'next', display_seconds: 3600 };
  receive(display);
  tick(500);
  receive(next);
  tick(3599999);
  receive(display);
  assert.deepEqual(commands, [display, next]);
  tick(1);
  assert.deepEqual(commands, [display, next, { type: 'stop' }]);
});

test('invalid messages do not consume IDs, stop and cleanup cancel timers', t => {
  const { receive, commands, tick, dispose } = screen(t);
  receive('{');
  receive({ ...display, display_seconds: 0 });
  receive(display);
  receive('stop');
  receive(display);
  receive('trigger');
  tick(30000);
  assert.deepEqual(commands, [display, { type: 'stop' }, { type: 'trigger' }]);
  receive({ ...display, event_id: 'next' });
  dispose();
  tick(30000);
  assert.equal(commands.length, 4);
});

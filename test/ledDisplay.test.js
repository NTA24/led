import assert from 'node:assert/strict';
import test from 'node:test';
import { getLedCommand } from '../src/ledSubscription.js';
import { createLedReceiver } from '../src/ledDisplay.js';

const scope = { buildingId: 'a', projectId: 'b', tenantId: 'c' };
const display = {
  type: 'led_display.v1',
  event_id: 'event-a',
  camera_event_id: 'camera-event-a',
  source_event_id: 'source-event-a',
  display_message: 'Xin chào',
  display_seconds: 30,
};

test('identifies led_display.v1 by type and forwards only display fields and event IDs', () => {
  const event = {
    ...display, event_id: 'another-id', message_type: 'LED_DISPLAY', building_id: 'a', project_id: 'b',
    occurred_at: '2026-12-24T03:08:45Z',
  };
  assert.deepEqual(getLedCommand(display, scope), display);
  assert.deepEqual(getLedCommand(JSON.stringify(event), scope), { ...display, event_id: event.event_id });
  for (const field of ['project_id', 'building_id', 'tenant_id', 'type']) {
    assert.equal(getLedCommand({ ...event, [field]: 'other' }, scope), null);
  }
});

test('requires a usable message and integer duration of 1–3600 seconds', () => {
  for (const seconds of [1, 3600]) {
    const event = { ...display, display_seconds: seconds };
    assert.deepEqual(getLedCommand(event, scope), event);
  }
  for (const seconds of [0, -1, 3601, 1.5, '30', null, undefined]) {
    assert.equal(getLedCommand({ ...display, display_seconds: seconds }, scope), null);
  }
  for (const value of ['', '  ', undefined, 42]) {
    assert.equal(getLedCommand({ ...display, display_message: value }, scope), null);
  }
});

test('missing and null IDs are never replaced with another ID', () => {
  for (const field of ['event_id', 'camera_event_id', 'source_event_id']) {
    const event = { ...display };
    delete event[field];
    const result = getLedCommand(event, scope);
    assert.equal(Object.hasOwn(result, field), false);
    assert.deepEqual(getLedCommand({ ...event, [field]: null }, scope), { ...display, [field]: null });
  }
});

function screen(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const commands = [];
  const receiver = createLedReceiver(command => commands.push(command));
  return { ...receiver, commands, tick: ms => t.mock.timers.tick(ms) };
}

test('display colors survive the SSE round trip without changing timing', t => {
  const { receive, commands, tick } = screen(t);
  const colors = { display_background_color: '#000000', display_text_color: '#FFD700' };
  const expected = { ...display, ...colors };
  receive(JSON.stringify(getLedCommand(expected, scope)));
  tick(30000);
  assert.deepEqual(commands, [expected, { type: 'stop' }]);
});

test('each invalid or missing color falls back independently', () => {
  for (const invalid of [undefined, null, 123456, '', '#zzzzzz', 'red', 'url(test)', '#000000;']) {
    const event = { ...display, display_background_color: invalid, display_text_color: '#faBc12' };
    assert.deepEqual(getLedCommand(event, scope), { ...display, display_text_color: '#faBc12' });
    const direct = { ...display, display_background_color: '#334455', display_text_color: invalid };
    assert.deepEqual(getLedCommand(direct, scope), { ...display, display_background_color: '#334455' });
  }
});

test('identical LED messages restart the timer and play again after expiry', t => {
  const { receive, commands, tick } = screen(t);
  const message = JSON.stringify(getLedCommand(display, scope));
  receive(message);
  tick(29999);
  receive(message);
  tick(29999);
  assert.deepEqual(commands, [display, display]);
  tick(1);
  receive(message);
  assert.deepEqual(commands, [display, display, { type: 'stop' }, display]);
});

test('times from receipt and replaces content and colors even with identical IDs', t => {
  const { receive, commands, tick } = screen(t);
  receive(JSON.stringify({ ...display, occurred_at: '2000-01-01T00:00:00Z' }));
  tick(29999);
  const next = { ...display, display_message: 'New message', display_text_color: '#FFD700', display_seconds: 1 };
  receive(next);
  tick(999);
  assert.deepEqual(commands, [display, next]);
  tick(1);
  assert.deepEqual(commands, [display, next, { type: 'stop' }]);
});

test('a new message keeps its own IDs and starts a fresh timer', t => {
  const { receive, commands, tick } = screen(t);
  const next = { ...display, event_id: 'next', camera_event_id: 'camera-b', source_event_id: 'source-b', display_seconds: 3600 };
  receive(display);
  tick(500);
  receive(next);
  tick(3599999);
  assert.deepEqual(commands, [display, next]);
  tick(1);
  assert.deepEqual(commands, [display, next, { type: 'stop' }]);
});

test('invalid messages and legacy triggers cannot interrupt an LED display', t => {
  const { receive, commands, tick, dispose } = screen(t);
  receive(display);
  receive('{');
  receive({ ...display, display_seconds: 0 });
  receive('trigger');
  receive('stop');
  receive({ type: 'camera_ai_event.v1', event_type: 'video.led.stopped' });
  tick(29999);
  assert.deepEqual(commands, [display]);
  tick(1);
  assert.deepEqual(commands, [display, { type: 'stop' }]);
  receive({ ...display, event_id: 'next' });
  dispose();
  tick(30000);
  assert.equal(commands.length, 3);
});

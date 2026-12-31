import assert from 'node:assert/strict';
import test from 'node:test';
import { getLedCommand } from '../src/ledSubscription.js';
import { createLedReceiver } from '../src/ledDisplay.js';
import { getGreetingLines } from '../src/greetings.js';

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
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const commands = [];
  const receiver = createLedReceiver(command => commands.push(command));
  return { ...receiver, commands, tick: ms => t.mock.timers.tick(ms) };
}

test('distinct events in a burst get separate display time and only the last timeout stops the screen', t => {
  const { receive, commands, tick, dispose } = screen(t);
  const first = { ...display, display_seconds: 1 };
  const second = { ...first, event_id: 'second' };
  const third = { ...first, event_id: null };
  receive(first);
  receive(second);
  receive(third);
  assert.deepEqual(commands, [first]);
  tick(400);
  assert.deepEqual(commands, [first, second]);
  tick(400);
  assert.deepEqual(commands, [first, second, third]);
  tick(999);
  assert.deepEqual(commands, [first, second, third]);
  tick(1);
  assert.deepEqual(commands.at(-1), { type: 'stop' });
  receive(first);
  receive(second);
  dispose();
  tick(2000);
  assert.equal(commands.length, 5);
});

test('larger bursts speed up without dropping receipts or blocking the next live event', t => {
  const { receive, commands, tick } = screen(t);
  const events = Array.from({ length: 12 }, (_, event_id) => ({ ...display, event_id }));
  events.forEach(receive);
  for (let i = 0; i < 100; i++) tick(10);
  assert.deepEqual(commands, events);
  tick(500);
  receive(display);
  assert.deepEqual(commands.at(-1), display);
});

test('a slow first paint cannot let the next event hide the first one', t => {
  const { receive, commands, tick, dispose } = screen(t);
  globalThis.requestAnimationFrame = callback => setTimeout(callback, 500);
  globalThis.cancelAnimationFrame = clearTimeout;
  t.after(() => {
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });
  const next = { ...display, event_id: 'next' };
  receive(display);
  receive(next);
  tick(500);
  assert.deepEqual(commands, [display]);
  tick(400);
  assert.deepEqual(commands, [display, next]);
  dispose();
  tick(30000);
  assert.equal(commands.length, 2);
});

test('camera VIP greetings use the building channel when scope IDs are absent', t => {
  const { receive, commands, tick } = screen(t);
  const birthday = {
    event_id: 'birthday-a',
    greeting_type: 'BIRTHDAY',
    display_message: 'Chúc mừng sinh nhật Nguyễn Văn A',
    display_seconds: 15,
    display_background_color: '#0B3D91',
    display_text_color: '#FFFFFF',
  };
  const event = {
    ...birthday,
    type: 'camera_vip_greeting.v1',
    message_type: 'CAMERA_VIP_GREETING',
    person_id: 'person-a',
    camera_id: 'camera-a',
    occurred_at: '2026-12-30T07:30:00Z',
  };
  const expected = { ...birthday, type: 'led_display.v1' };
  assert.deepEqual(getLedCommand(JSON.stringify(event), scope), expected);
  receive(JSON.stringify(getLedCommand(event, scope)));
  tick(14999);
  assert.deepEqual(commands, [expected]);
  tick(1);
  assert.deepEqual(commands, [expected, { type: 'stop' }]);
});

test('camera VIP greetings still validate supplied scope IDs and display fields', () => {
  const event = {
    ...display, type: 'camera_vip_greeting.v1', message_type: 'CAMERA_VIP_GREETING',
    building_id: 'a', project_id: 'b', message: 'Camera: Xin chào',
  };
  assert.deepEqual(getLedCommand(event, scope), display);
  for (const invalid of [
    { building_id: 'other' }, { project_id: 'other' }, { tenant_id: 'other' },
    { display_message: '' }, { display_seconds: 0 }, { type: 'camera_ai_event.v1' },
  ]) {
    assert.equal(getLedCommand({ ...event, ...invalid }, scope), null);
  }
});

test('all four greeting types reach the display and keep the configured timeout', t => {
  const { receive, commands, tick } = screen(t);
  const events = ['WELCOME_MORNING', 'WELCOME', 'BIRTHDAY', 'WELCOME_GROUP'].map(greeting_type => ({
    ...display, greeting_type, display_message: 'Hoàng Trung Thành',
  }));
  for (const event of events) receive(JSON.stringify(getLedCommand(event, scope)));
  tick(29999);
  assert.deepEqual(commands, events);
  tick(1);
  assert.deepEqual(commands.at(-1), { type: 'stop' });
});

test('unknown greeting types keep the original marquee message', () => {
  for (const greeting_type of ['OTHER', 'welcome', 'toString', ['WELCOME'], 1, null]) {
    assert.deepEqual(getLedCommand({ ...display, greeting_type }, scope), display);
  }
});

test('greetings style the supplied lines without inserting or replacing any text', () => {
  const single = ['brand', 'heading', 'name', 'title'];
  for (const [type, roles] of [
    ['WELCOME_MORNING', [...single, 'wish']],
    ['WELCOME', single],
    ['BIRTHDAY', [...single, 'wish']],
    ['WELCOME_GROUP', [...single, 'name', 'title', 'name', 'title']],
  ]) {
    const lines = roles.map((role, i) => ({ role, text: `Nội dung dòng ${i + 1}` }));
    const message = lines.map(line => line.text).join('\r\n');
    assert.deepEqual(getGreetingLines(type, message), lines);
    assert.deepEqual(getGreetingLines(type, 'Xin chào!'), [{ role: 'name', text: 'Xin chào!' }]);
  }
});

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

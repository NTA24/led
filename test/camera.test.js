import assert from 'node:assert/strict';
import test from 'node:test';
import { getLedCommand } from '../src/camera.js';

const scope = { buildingId: 'building-a', projectId: 'project-a', tenantId: 'tenant-a' };
const trigger = { type: 'camera_ai_event.v1', event_type: 'video.led.triggered' };
const stop = { type: 'camera_ai_event.v1', event_type: 'video.led.stopped' };

test('accepts camera LED events as objects or JSON, regardless of message text', () => {
  const event = {
    ...trigger,
    building_id: scope.buildingId,
    project_id: scope.projectId,
    message: 'CAM-01 - Sanh Giang Vo: Test LED',
  };
  assert.equal(getLedCommand(trigger, scope), 'trigger');
  assert.equal(getLedCommand(event, scope), 'trigger');
  assert.equal(getLedCommand(JSON.stringify(event), scope), 'trigger');
});

test('only the stop event can interrupt a welcome', () => {
  assert.equal(getLedCommand(stop, scope), 'stop');
  assert.equal(getLedCommand(JSON.stringify(stop), scope), 'stop');
  assert.equal(getLedCommand({ ...trigger, message: 'stop' }, scope), 'trigger');
  assert.equal(getLedCommand('stop', scope), null);
  assert.equal(getLedCommand({ ...stop, type: 'camera_alarm.v1' }, scope), null);
});

test('requires both exact event fields and ignores malformed publications', () => {
  for (const data of [
    null, '', '{', 'null', [], { message: 'Chào mừng thủ trưởng' },
    { type: trigger.type },
    { event_type: trigger.event_type },
    { ...trigger, type: 'camera_alarm.v1' },
    { ...trigger, event_type: 'VIDEO.LED.TRIGGERED' },
  ]) {
    assert.equal(getLedCommand(data, scope), null);
  }
});

test('ignores events carrying a different building, project or tenant', () => {
  for (const field of ['building_id', 'project_id', 'tenant_id']) {
    assert.equal(getLedCommand({ ...trigger, [field]: 'other' }, scope), null);
    assert.equal(getLedCommand({ ...stop, [field]: 'other' }, scope), null);
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { isLedTrigger } from '../src/camera.js';

const scope = { buildingId: 'building-a', projectId: 'project-a', tenantId: 'tenant-a' };
const trigger = { type: 'camera_ai_event.v1', event_type: 'video.led.triggered' };

test('accepts camera LED events as objects or JSON, regardless of message text', () => {
  const event = {
    ...trigger,
    building_id: scope.buildingId,
    project_id: scope.projectId,
    message: 'CAM-01 - Sanh Giang Vo: Test LED',
  };
  assert.equal(isLedTrigger(trigger, scope), true);
  assert.equal(isLedTrigger(event, scope), true);
  assert.equal(isLedTrigger(JSON.stringify(event), scope), true);
});

test('requires both exact event fields and ignores malformed publications', () => {
  for (const data of [
    null, '', '{', 'null', [], { message: 'Chào mừng thủ trưởng' },
    { type: trigger.type },
    { event_type: trigger.event_type },
    { ...trigger, type: 'camera_alarm.v1' },
    { ...trigger, event_type: 'VIDEO.LED.TRIGGERED' },
  ]) {
    assert.equal(isLedTrigger(data, scope), false);
  }
});

test('ignores events carrying a different building, project or tenant', () => {
  for (const field of ['building_id', 'project_id', 'tenant_id']) {
    assert.equal(isLedTrigger({ ...trigger, [field]: 'other' }, scope), false);
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { ledConfig } from '../src/config.js';
import { getLedCommand } from '../src/ledSubscription.js';

const scope = ledConfig({ VITE_BUILDING_ID: 'a', VITE_PROJECT_ID: 'b' });
const display = { type: 'led_display.v1', display_message: 'Welcome', display_seconds: 5 };

test('LED accepts only direct display publications, never legacy camera triggers or stops', () => {
  for (const event_type of ['video.led.triggered', 'video.led.stopped']) {
    const camera = { type: 'camera_ai_event.v1', event_type };
    assert.equal(getLedCommand(camera, scope), null);
    assert.equal(getLedCommand(JSON.stringify({ ...display, ...camera }), scope), null);
  }
  for (const value of [null, '', '{', 'null', [], 'trigger', 'stop', { message: 'Welcome' }]) {
    assert.equal(getLedCommand(value, scope), null);
  }
});

test('matches the building channel and rejects foreign scopes even inside a payload', () => {
  assert.equal(scope.channel, 'led:building-a');
  const scoped = { ...display, building_id: 'a', project_id: 'b', tenant_id: 'b' };
  assert.deepEqual(getLedCommand(scoped, scope), display);
  for (const field of ['building_id', 'buildingId', 'project_id', 'projectId', 'tenant_id', 'tenantId']) {
    const other = { [field]: 'other' };
    assert.equal(getLedCommand({ ...scoped, ...other }, scope), null);
    assert.equal(getLedCommand({ ...scoped, payload: other }, scope), null);
    assert.equal(getLedCommand({ ...scoped, data: other }, scope), null);
  }
});

test('a configured tenant overrides the default project tenant', () => {
  const config = ledConfig({ VITE_PROJECT_ID: 'b', VITE_TENANT_ID: 'c' });
  assert.deepEqual(getLedCommand({ ...display, tenant_id: 'c' }, config), display);
  assert.equal(getLedCommand({ ...display, tenant_id: 'b' }, config), null);
});

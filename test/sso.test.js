import assert from 'node:assert/strict';
import test from 'node:test';
import { UnauthorizedError } from 'centrifuge';
import { createSsoSession } from '../server/sso.js';

const env = { LED_SSO_USERNAME: 'display', LED_SSO_PASSWORD: 'test-only' };

test('open displays share one login and renew the session with a refresh token', async (t) => {
  const requests = [];
  const claims = Buffer.from(JSON.stringify({ tenant_id: 'test-tenant' })).toString('base64url');
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.protocol, 'https:');
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    requests.push(Object.fromEntries(options.body));
    return Response.json({
      access_token: `fixture.${claims}.${requests.length}`,
      expires_in: 300,
      refresh_token: 'test-refresh',
    });
  });
  const session = createSsoSession(env);
  const [a, b] = await Promise.all([session.getAccessToken(), session.getAccessToken()]);
  assert.equal(a, b);
  assert.equal(await session.getAccessToken(), a);
  assert.equal(session.getTenantId(), 'test-tenant');
  assert.notEqual(await session.getAccessToken(true), a);
  assert.deepEqual(requests, [
    { client_id: 'newgen-web', grant_type: 'password', username: 'display', password: 'test-only' },
    { client_id: 'newgen-web', grant_type: 'refresh_token', refresh_token: 'test-refresh' },
  ]);
});

test('a rejected login stops without retrying or passing through the response body', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('private', { status: 400 }));
  await assert.rejects(createSsoSession(env).getAccessToken(), (error) => {
    assert.ok(error instanceof UnauthorizedError);
    assert.ok(!error.message.includes('private'));
    return true;
  });
  assert.equal(fetch.mock.callCount(), 1);
});

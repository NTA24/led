import { UnauthorizedError } from 'centrifuge';
import { ssoConfig, tenantFromClaims } from '../src/config.js';

export function createSsoSession(env) {
  const { url, realm, clientId } = ssoConfig(env);
  const endpoint = new URL(`realms/${encodeURIComponent(realm)}/protocol/openid-connect/token`, `${url.replace(/\/+$/, '')}/`);
  if (endpoint.protocol !== 'https:') throw new Error('SSO requires HTTPS');

  let accessToken;
  let refreshToken;
  let expiresAt = 0;
  let pending;

  async function requestToken() {
    const grant = refreshToken
      ? { grant_type: 'refresh_token', refresh_token: refreshToken }
      : { grant_type: 'password', username: env.LED_SSO_USERNAME, password: env.LED_SSO_PASSWORD };
    const response = await fetch(endpoint, {
      method: 'POST',
      body: new URLSearchParams({ client_id: clientId, ...grant }),
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
    if (refreshToken && response.status === 400) {
      refreshToken = undefined;
      return requestToken();
    }
    if ([400, 401, 403].includes(response.status)) throw new UnauthorizedError();
    if (!response.ok) throw new Error('SSO unavailable');
    const data = await response.json();
    if (!data.access_token) throw new UnauthorizedError();
    accessToken = data.access_token;
    refreshToken = data.refresh_token;
    expiresAt = Date.now() + (data.expires_in - 30) * 1000;
    return accessToken;
  }

  return {
    getAccessToken(force = false) {
      if (pending) return pending;
      if (!force && Date.now() < expiresAt) return Promise.resolve(accessToken);
      pending = requestToken().finally(() => { pending = undefined; });
      return pending;
    },
    getTenantId() {
      const payload = accessToken.split('.')[1];
      return tenantFromClaims(JSON.parse(Buffer.from(payload, 'base64url').toString()));
    },
  };
}

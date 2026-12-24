import 'core-js/modules/es.promise.with-resolvers.js';
import 'core-js/modules/es.string.replace-all.js';
import 'core-js/modules/web.url-search-params.size.js';
import Keycloak from 'keycloak-js';
import { v4 as uuidv4 } from 'uuid';
import { ssoConfig, tenantFromClaims } from './config.js';

// Keycloak and the subscription API both require randomUUID, added in Chrome 92.
if (window.isSecureContext && !crypto.randomUUID) {
  crypto.randomUUID = () => uuidv4({ random: crypto.getRandomValues(new Uint8Array(16)) });
}

const sso = new Keycloak(ssoConfig(import.meta.env));

export function login() {
  return sso.init({
    onLoad: 'login-required',
    pkceMethod: 'S256',
    checkLoginIframe: false,
    redirectUri: location.origin + location.pathname,
  });
}

export async function getAccessToken(forceRefresh = false) {
  await sso.updateToken(forceRefresh ? -1 : 30);
  return sso.token;
}

export function getTenantId() {
  return import.meta.env.VITE_TENANT_ID || tenantFromClaims(sso.tokenParsed);
}

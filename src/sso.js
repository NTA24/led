import Keycloak from 'keycloak-js';
import { ssoConfig, tenantFromClaims } from './config.js';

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

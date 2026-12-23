export function cameraConfig(env) {
  return {
    wsUrl: env.VITE_CENTRIFUGO_WS_URL || 'wss://stg-api.newgenjsc.com/connection/websocket',
    apiUrl: (env.VITE_API_URL || 'https://stg-api.newgenjsc.com').replace(/\/+$/, ''),
    projectId: env.VITE_PROJECT_ID || '01a0d2c7-e807-78ed-a172-4ff13b231120',
    buildingId: env.VITE_BUILDING_ID || '01a0d469-7e87-7d13-88ab-e76e0f890e34',
    tenantId: env.VITE_TENANT_ID,
  };
}

export function ssoConfig(env) {
  return {
    url: env.VITE_SSO_URL || 'https://sso.newgenjsc.com',
    realm: env.VITE_SSO_REALM || 'dev',
    clientId: env.VITE_SSO_CLIENT_ID || 'newgen-web',
  };
}

export function tenantFromClaims(claims) {
  // Same default as b-prod's getAuthTenantId for accounts without tenant claims.
  return claims?.tenant_id || claims?.tenantId || claims?.tenant?.id || claims?.tenant?.ids?.[0] ||
    '6107d91f-c9a0-304b-8044-aa7d8c1443bd';
}

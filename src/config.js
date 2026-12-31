export const ledHeartbeatMs = 4000;
export const ledTimeoutMs = 3 * ledHeartbeatMs;

export function ledConfig(env) {
  const buildingId = env.VITE_BUILDING_ID || '01a0d469-7e87-7d13-88ab-e76e0f890e34';
  const projectId = env.VITE_PROJECT_ID || '01a0d2c7-e807-78ed-a172-4ff13b231120';
  return {
    wsUrl: env.VITE_CENTRIFUGO_WS_URL || 'wss://stg-api.newgenjsc.com/connection/websocket',
    projectId,
    buildingId,
    channel: `led:building-${buildingId}`,
    // Building publications in b-prod use the selected project as their tenant.
    tenantId: env.VITE_TENANT_ID || projectId,
  };
}

export function ssoConfig(env) {
  return {
    url: env.VITE_SSO_URL || 'https://sso.newgenjsc.com',
    realm: env.VITE_SSO_REALM || 'dev',
    clientId: env.VITE_SSO_CLIENT_ID || 'newgen-web',
  };
}

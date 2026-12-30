import { Centrifuge, SubscriptionState, UnauthorizedError } from 'centrifuge';
import { getLedDisplay } from './ledDisplay.js';

export function getLedCommand(data, { buildingId, projectId, tenantId }) {
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }

  if (!data || typeof data !== 'object') return null;
  for (const record of [data, data.data, data.payload]) {
    if (!record || typeof record !== 'object') continue;
    for (const [field, expected] of [
      ['building_id', buildingId], ['buildingId', buildingId],
      ['project_id', projectId], ['projectId', projectId],
      ['tenant_id', tenantId], ['tenantId', tenantId],
    ]) {
      if (record[field] != null && record[field] !== expected) return null;
    }
  }
  return getLedDisplay(data);
}

export function subscribeToLed(config, getAccessToken, onCommand, { onReady, onConnecting, onDenied } = {}) {
  let disposed = false;
  let connectedBefore = false;
  async function getToken() {
    const token = await getAccessToken(connectedBefore);
    if (disposed || !token) throw new UnauthorizedError();
    connectedBefore = true;
    return token;
  }
  const client = new Centrifuge(config.wsUrl, getAccessToken ? { getToken } : {});

  let subscription;
  function clearSubscription() {
    if (!subscription) return;
    subscription.removeAllListeners();
    client.removeSubscription(subscription);
    subscription = undefined;
  }
  client.on('connecting', () => {
    clearSubscription();
    onConnecting?.();
  });
  // Send LED subscribe separately after the connection acknowledgement.
  client.on('connected', () => {
    if (disposed) return;
    const sub = client.newSubscription(config.channel);
    subscription = sub;
    sub.on('publication', ({ data }) => {
      if (sub !== subscription || sub.state !== SubscriptionState.Subscribed) return;
      const command = getLedCommand(data, config);
      if (command) onCommand(command);
    });
    sub.on('error', () => console.error('Lỗi đăng ký kênh LED.'));
    sub.on('subscribing', () => onConnecting?.());
    sub.on('subscribed', () => {
      console.info('[Centrifugo] Subscribed:', config.channel);
      onReady?.();
    });
    sub.on('unsubscribed', () => {
      console.error('Đã ngừng nhận sự kiện LED.');
      onDenied?.();
    });
    sub.subscribe();
  });
  client.on('error', () => console.error('Lỗi kết nối Centrifugo.'));
  client.on('disconnected', () => {
    clearSubscription();
    console.error('Đã ngắt kết nối Centrifugo.');
    onDenied?.();
  });
  client.connect();

  return () => {
    disposed = true;
    clearSubscription();
    client.removeAllListeners();
    client.disconnect();
  };
}

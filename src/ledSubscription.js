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
  const client = new Centrifuge(config.wsUrl, {
    ...(getAccessToken && { getToken }),
    minReconnectDelay: 100,
    maxReconnectDelay: 3000,
  });

  let subscription;
  let since;
  let requestRecovery = true;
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
  // Subscribe after the connection acknowledgement. A new subscription needs
  // the previous one's position to recover publications from the outage.
  function subscribe() {
    if (disposed) return;
    const sub = client.newSubscription(config.channel, {
      recoverable: requestRecovery,
      since,
      minResubscribeDelay: 100,
      maxResubscribeDelay: 3000,
    });
    subscription = sub;
    sub.on('publication', ({ data, offset }) => {
      if (sub !== subscription || sub.state !== SubscriptionState.Subscribed) return;
      if (since && offset != null) since.offset = offset;
      const command = getLedCommand(data, config);
      if (command) onCommand(command);
    });
    sub.on('error', () => console.error('Lỗi đăng ký kênh LED.'));
    sub.on('subscribing', () => onConnecting?.());
    sub.on('subscribed', ({ recoverable, streamPosition, wasRecovering, recovered }) => {
      since = recoverable ? streamPosition : undefined;
      if (wasRecovering && !recovered) console.warn('[Centrifugo] LED history unavailable:', config.channel);
      console.info('[Centrifugo] Subscribed:', config.channel);
      onReady?.();
    });
    sub.on('unsubscribed', ({ code }) => {
      // Some namespaces allow live delivery only, or reject an expired position.
      if ((code === 103 && requestRecovery) || (code === 112 && since)) {
        if (code === 103) requestRecovery = false;
        since = undefined;
        clearSubscription();
        subscribe();
        return;
      }
      console.error('Đã ngừng nhận sự kiện LED.');
      onDenied?.();
    });
    sub.subscribe();
  }
  client.on('connected', subscribe);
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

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

  if (
    !data ||
    (data.building_id != null && data.building_id !== buildingId) ||
    (data.project_id != null && data.project_id !== projectId) ||
    (tenantId && data.tenant_id != null && data.tenant_id !== tenantId)
  ) return null;

  if (data.type === 'led_display.v1') return getLedDisplay(data);
  if (data.type !== 'camera_ai_event.v1') return null;
  if (data.event_type === 'video.led.stopped') return 'stop';
  if (data.event_type !== 'video.led.triggered') return null;

  // Only legacy triggers without any display fields use the fixed welcome.
  if (!('camera_event_id' in data || 'display_message' in data || 'display_seconds' in data)) {
    return 'trigger';
  }
  return getLedDisplay({
    type: 'led_display.v1',
    event_id: data.camera_event_id,
    display_message: data.display_message,
    display_seconds: data.display_seconds,
  });
}

async function requestSubscriptionToken(config, channel, getAccessToken, signal, retry = false) {
  const { apiUrl, buildingId, projectId, tenantId } = config;
  const accessToken = await getAccessToken(retry);
  if (!accessToken || signal.aborted) throw new UnauthorizedError();
  const response = await fetch(`${apiUrl}/author/centrifugo/subscription-token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      'X-Project-Id': projectId,
      'X-Request-Id': `Newgen-app:${crypto.randomUUID()}`,
      ...(tenantId && { 'X-Tenant-Id': tenantId }),
    },
    body: JSON.stringify({ channel, buildingId }),
    cache: 'no-store',
    signal,
  });

  if (response.status === 401 && !retry && !signal.aborted) {
    return requestSubscriptionToken(config, channel, getAccessToken, signal, true);
  }
  if ([400, 401, 403, 404].includes(response.status)) {
    throw new UnauthorizedError('Không có quyền đăng ký kênh camera.');
  }
  if (!response.ok) throw new Error('Không lấy được token kênh camera.');
  const payload = await response.json();
  const token = payload?.data?.token;
  if (payload?.success === false || typeof token !== 'string' || !token.trim()) {
    throw new Error('Token kênh camera không hợp lệ.');
  }
  return token.trim();
}

export function subscribeToCamera(config, getAccessToken, onCommand, { onReady, onConnecting, onDenied } = {}) {
  const channel = `camera:building-${config.buildingId}`;
  let disposed = false;
  let connectedBefore = false;
  const client = new Centrifuge(config.wsUrl, {
    getToken: async () => {
      const token = await getAccessToken(connectedBefore);
      if (disposed || !token) throw new UnauthorizedError();
      connectedBefore = true;
      return token;
    },
  });

  // Obtain a fresh grant for each connection, including after network loss.
  let clearSubscription;
  client.on('connected', () => {
    const controller = new AbortController();
    const subscription = client.newSubscription(channel, {
      getToken: () => requestSubscriptionToken(config, channel, getAccessToken, controller.signal),
    });
    subscription.on('publication', ({ data }) => {
      if (subscription.state !== SubscriptionState.Subscribed) return;
      const command = getLedCommand(data, config);
      if (command) onCommand(command);
    });
    subscription.on('error', () => console.error('Lỗi đăng ký kênh camera.'));
    subscription.on('subscribing', () => onConnecting?.());
    subscription.on('subscribed', () => {
      console.info('[Centrifugo] Subscribed:', channel);
      onReady?.();
    });
    subscription.on('unsubscribed', () => {
      console.error('Đã ngừng nhận sự kiện camera.');
      onDenied?.();
    });
    clearSubscription = () => {
      controller.abort();
      subscription.removeAllListeners();
      client.removeSubscription(subscription);
      clearSubscription = undefined;
    };
    subscription.subscribe();
  });
  client.on('connecting', () => {
    clearSubscription?.();
    onConnecting?.();
  });
  client.on('error', () => console.error('Lỗi kết nối Centrifugo.'));
  client.on('disconnected', () => {
    clearSubscription?.();
    console.error('Đã ngắt kết nối Centrifugo. Kiểm tra phiên SSO.');
    onDenied?.();
  });
  client.connect();

  return () => {
    disposed = true;
    clearSubscription?.();
    client.removeAllListeners();
    client.disconnect();
  };
}

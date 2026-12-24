import { useEffect, useState } from 'react';
import { cameraConfig } from '../config.js';
import { createLedReceiver } from '../ledDisplay.js';

export default function useCameraCentrifugo(dispatch) {
  const [error, setError] = useState('');

  useEffect(() => {
    const receiver = createLedReceiver(dispatch);
    let stream;
    let retryTimer;
    let disposed = false;
    let unsubscribe;

    function denied() {
      stream?.close();
      setError('Không thể đăng nhập hoặc đăng ký kênh camera.');
    }

    // Keep interactive SSO available for installations without a configured LED account.
    async function manualLogin() {
      stream.close();
      try {
        const { login, getAccessToken, getTenantId } = await import('../sso.js');
        if (disposed) return;
        if (!await login()) throw new Error('SSO');
        const { subscribeToCamera } = await import('../camera.js');
        if (disposed) return;
        const config = { ...cameraConfig(import.meta.env), tenantId: getTenantId() };
        unsubscribe = subscribeToCamera(config, getAccessToken, receiver.receive, { onDenied: denied });
      } catch {
        if (!disposed) setError('Không thể đăng nhập SSO.');
      }
    }

    function connect() {
      stream = new EventSource('/api/led');
      stream.addEventListener('subscription', ({ data }) => {
        const { state, channel } = JSON.parse(data);
        if (state === 'ready') {
          console.info('[Centrifugo] Subscribed through LED server:', channel);
          setError('');
        } else if (state === 'connecting') {
          console.info('[Centrifugo] Connecting:', channel);
        }
      });
      stream.onmessage = ({ data }) => {
        if (data === 'denied') return denied();
        if (data === 'manual') return void manualLogin();
        if (data === 'trigger' || data === 'stop' || data.startsWith('{')) receiver.receive(data);
      };
      stream.onerror = () => {
        if (disposed) return;
        console.warn('[Centrifugo] LED stream interrupted. Reconnecting.');
        // EventSource retries network errors itself, but stops after an HTTP error.
        if (stream.readyState === EventSource.CLOSED) {
          stream.close();
          clearTimeout(retryTimer);
          retryTimer = setTimeout(connect, 2000);
        }
      };
    }
    connect();

    return () => {
      disposed = true;
      receiver.dispose();
      clearTimeout(retryTimer);
      stream?.close();
      unsubscribe?.();
    };
  }, [dispatch]);

  return error;
}

import { useEffect, useState } from 'react';
import { cameraConfig } from '../config.js';

export default function useCameraCentrifugo(onTrigger) {
  const [error, setError] = useState('');

  useEffect(() => {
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
        unsubscribe = subscribeToCamera(config, getAccessToken, onTrigger, { onDenied: denied });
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
        if (data === 'trigger') onTrigger();
        if (data === 'denied') denied();
        if (data === 'manual') void manualLogin();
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
      clearTimeout(retryTimer);
      stream?.close();
      unsubscribe?.();
    };
  }, [onTrigger]);

  return error;
}

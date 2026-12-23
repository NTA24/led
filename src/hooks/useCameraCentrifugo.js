import { useEffect, useState } from 'react';
import { cameraConfig } from '../config.js';

export default function useCameraCentrifugo(onTrigger) {
  const [error, setError] = useState('');

  useEffect(() => {
    const stream = new EventSource('/api/led');
    let disposed = false;
    let unsubscribe;

    function denied() {
      stream.close();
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

    stream.onmessage = ({ data }) => {
      if (data === 'trigger') onTrigger();
      if (data === 'denied') denied();
      if (data === 'manual') void manualLogin();
    };
    stream.onerror = () => {
      if (stream.readyState === EventSource.CLOSED) setError('Không thể kết nối máy chủ LED.');
    };

    return () => {
      disposed = true;
      stream.close();
      unsubscribe?.();
    };
  }, [onTrigger]);

  return error;
}

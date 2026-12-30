import { useEffect, useState } from 'react';
import { connectLed } from '../ledConnection.js';
import { createLedReceiver } from '../ledDisplay.js';

export default function useLedCentrifugo(dispatch) {
  const [error, setError] = useState('');

  useEffect(() => {
    const receiver = createLedReceiver(dispatch);
    const disconnect = connectLed(receiver.receive, (state, channel) => {
      if (state === 'denied') {
        disconnect();
        setError('Không thể đăng ký kênh LED.');
      } else if (state === 'ready') {
        console.info('[Centrifugo] Subscribed through LED server:', channel);
        setError('');
      } else if (state === 'connecting') {
        console.info('[Centrifugo] Connecting:', channel);
      }
    });

    return () => {
      receiver.dispose();
      disconnect();
    };
  }, [dispatch]);

  return error;
}

import { useCallback, useState } from 'react';
import CelebrationEffects from './components/CelebrationEffects.jsx';
import LedMarquee from './components/LedMarquee.jsx';
import TransparentCanvas from './components/TransparentCanvas.jsx';
import ViettelLogo from './components/ViettelLogo.jsx';
import useLedWebSocket from './hooks/useLedWebSocket.js';

export default function App() {
  const [message, setMessage] = useState({ text: 'Chào mừng thủ trưởng', id: 0 });

  const showMessage = useCallback((text) => {
    setMessage((previous) => ({ text: text.trim(), id: previous.id + 1 }));
  }, []);

  useLedWebSocket(import.meta.env.VITE_WS_URL, showMessage);

  return (
    <TransparentCanvas>
      <CelebrationEffects />
      <ViettelLogo />
      {message.text && <LedMarquee key={message.id} text={message.text} />}
    </TransparentCanvas>
  );
}

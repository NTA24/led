import { useCallback, useState } from 'react';
import ContentInput from './components/ContentInput.jsx';
import LedMarquee from './components/LedMarquee.jsx';
import TransparentCanvas from './components/TransparentCanvas.jsx';
import useLedWebSocket from './hooks/useLedWebSocket.js';

export default function App() {
  const [message, setMessage] = useState({ text: '', id: 0 });

  const showMessage = useCallback((text) => {
    setMessage((previous) => ({ text: text.trim(), id: previous.id + 1 }));
  }, []);

  useLedWebSocket(import.meta.env.VITE_WS_URL, showMessage);

  return (
    <TransparentCanvas>
      <ContentInput onSubmit={showMessage} />
      {message.text && <LedMarquee key={message.id} text={message.text} />}
    </TransparentCanvas>
  );
}

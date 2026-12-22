import { useState } from 'react';
import ContentInput from './components/ContentInput.jsx';
import LedMarquee from './components/LedMarquee.jsx';
import TransparentCanvas from './components/TransparentCanvas.jsx';

export default function App() {
  const [message, setMessage] = useState({ text: '', id: 0 });

  function showMessage(text) {
    setMessage((previous) => ({ text, id: previous.id + 1 }));
  }

  return (
    <TransparentCanvas>
      <ContentInput onSubmit={showMessage} />
      {message.text && <LedMarquee key={message.id} text={message.text} />}
    </TransparentCanvas>
  );
}

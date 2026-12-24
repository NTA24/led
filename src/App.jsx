import { Fragment, useReducer } from 'react';
import CelebrationEffects from './components/CelebrationEffects.jsx';
import LedMarquee from './components/LedMarquee.jsx';
import TransparentCanvas from './components/TransparentCanvas.jsx';
import ViettelLogo from './components/ViettelLogo.jsx';
import useCameraCentrifugo from './hooks/useCameraCentrifugo.js';

function displayReducer(state, { type, run, display_message, display_seconds }) {
  if (type === 'led_display.v1') {
    return { run: state.run + 1, text: display_message, seconds: display_seconds };
  }
  if (type === 'trigger') return { run: state.run + 1, text: 'Chào mừng thủ trưởng' };
  // A late animationend from a previous run must not stop a new welcome.
  if (type === 'stop' || (type === 'complete' && run === state.run)) {
    return { run: state.run };
  }
  return state;
}

export default function App() {
  const [{ run, text, seconds }, dispatch] = useReducer(displayReducer, { run: 0 });
  const error = useCameraCentrifugo(dispatch);

  if (error) {
    return <p role="alert">{error} <a href={location.pathname}>Thử lại</a></p>;
  }

  return (
    <TransparentCanvas active={Boolean(text)}>
      {text && (
        <Fragment key={run}>
          <CelebrationEffects />
          <ViettelLogo />
          <LedMarquee text={text} seconds={seconds} onComplete={() => dispatch({ type: 'complete', run })} />
        </Fragment>
      )}
    </TransparentCanvas>
  );
}

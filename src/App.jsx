import { Fragment, useReducer } from 'react';
import CelebrationEffects from './components/CelebrationEffects.jsx';
import LedMarquee from './components/LedMarquee.jsx';
import TransparentCanvas from './components/TransparentCanvas.jsx';
import ViettelLogo from './components/ViettelLogo.jsx';
import useCameraCentrifugo from './hooks/useCameraCentrifugo.js';

export default function App() {
  const [trigger, showWelcome] = useReducer((count) => count + 1, 0);
  const error = useCameraCentrifugo(showWelcome);

  if (error) {
    return <p role="alert">{error} <a href={location.pathname}>Thử lại</a></p>;
  }

  return (
    <TransparentCanvas active={trigger > 0}>
      {trigger > 0 && (
        <Fragment key={trigger}>
          <CelebrationEffects />
          <ViettelLogo />
          <LedMarquee text="Chào mừng thủ trưởng" />
        </Fragment>
      )}
    </TransparentCanvas>
  );
}

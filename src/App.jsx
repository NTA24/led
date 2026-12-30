import { Fragment, useReducer } from 'react';
import CelebrationEffects from './components/CelebrationEffects.jsx';
import LedGreeting from './components/LedGreeting.jsx';
import LedMarquee from './components/LedMarquee.jsx';
import TransparentCanvas from './components/TransparentCanvas.jsx';
import ViettelLogo from './components/ViettelLogo.jsx';
import useLedCentrifugo from './hooks/useLedCentrifugo.js';

function displayReducer(state, action) {
  const { type } = action;
  if (type === 'led_display.v1') {
    return {
      run: state.run + 1,
      greetingType: action.greeting_type,
      text: action.display_message,
      seconds: action.display_seconds,
      backgroundColor: action.display_background_color,
      textColor: action.display_text_color,
    };
  }
  if (type === 'stop') {
    return { run: state.run };
  }
  return state;
}

export default function App() {
  const [display, dispatch] = useReducer(displayReducer, { run: 0 });
  const { run, greetingType, text, seconds, backgroundColor, textColor } = display;
  const error = useLedCentrifugo(dispatch);

  if (error) {
    return <p role="alert">{error} <a href={location.pathname}>Thử lại</a></p>;
  }

  return (
    <TransparentCanvas
      active={Boolean(text)}
      backgroundColor={backgroundColor ?? (greetingType ? '#c31030' : undefined)}
    >
      {greetingType ? (
        <LedGreeting key={run} type={greetingType} text={text} color={textColor} />
      ) : text && (
        <Fragment key={run}>
          <CelebrationEffects />
          <ViettelLogo />
          <LedMarquee text={text} color={textColor} seconds={seconds} />
        </Fragment>
      )}
    </TransparentCanvas>
  );
}

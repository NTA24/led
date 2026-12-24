import { useLayoutEffect, useRef } from 'react';
import './LedMarquee.css';

const scrollSpeed = 155; // px/s, about 20 seconds at 1600 × 900

export default function LedMarquee({ text, seconds, onComplete }) {
  const trackRef = useRef(null);
  const textRef = useRef(null);

  useLayoutEffect(() => {
    const track = trackRef.current;
    const label = textRef.current;

    function updateDuration() {
      if (seconds) {
        const overflow = label.offsetWidth - track.clientWidth;
        label.style.animationDuration = `${Math.min(seconds, Math.max(2, overflow / scrollSpeed))}s`;
        return;
      }
      const distance = track.clientWidth + label.offsetWidth;
      label.style.setProperty('--scroll-duration', `${distance / scrollSpeed}s`);
    }

    updateDuration();
    const observer = new ResizeObserver(updateDuration);
    observer.observe(track);
    observer.observe(label);

    return () => observer.disconnect();
  }, [text, seconds]);

  return (
    <div className={seconds ? 'led-marquee led-marquee--timed' : 'led-marquee'} ref={trackRef}>
      <span
        className="led-marquee__text"
        ref={textRef}
        onAnimationEnd={(event) => {
          if (!seconds && event.animationName === 'led-scroll') onComplete();
        }}
      >
        {text}
      </span>
    </div>
  );
}

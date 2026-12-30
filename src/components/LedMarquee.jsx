import { useLayoutEffect, useRef } from 'react';
import './LedMarquee.css';

const scrollSpeed = 155; // px/s, about 20 seconds at 1600 × 900

export default function LedMarquee({ text, color, seconds }) {
  const trackRef = useRef(null);
  const textRef = useRef(null);

  useLayoutEffect(() => {
    const track = trackRef.current;
    const label = textRef.current;

    function updateDuration() {
      const overflow = label.offsetWidth - track.clientWidth;
      label.style.animationDuration = `${Math.min(seconds, Math.max(2, overflow / scrollSpeed))}s`;
    }

    updateDuration();
    const observer = new ResizeObserver(updateDuration);
    observer.observe(track);
    observer.observe(label);

    return () => observer.disconnect();
  }, [text, seconds]);

  return (
    <div className="led-marquee" ref={trackRef}>
      <span
        className="led-marquee__text"
        style={color ? { color, WebkitTextStrokeWidth: 0 } : undefined}
        ref={textRef}
      >
        {text}
      </span>
    </div>
  );
}

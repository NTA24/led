import { useLayoutEffect, useRef } from 'react';
import './LedMarquee.css';

const scrollSpeed = 180;

export default function LedMarquee({ text }) {
  const trackRef = useRef(null);
  const textRef = useRef(null);

  useLayoutEffect(() => {
    const track = trackRef.current;
    const label = textRef.current;

    function updateDuration() {
      const distance = track.clientWidth + label.offsetWidth;
      label.style.setProperty('--scroll-duration', `${distance / scrollSpeed}s`);
    }

    updateDuration();
    const observer = new ResizeObserver(updateDuration);
    observer.observe(track);
    observer.observe(label);

    return () => observer.disconnect();
  }, [text]);

  return (
    <div className="led-marquee" ref={trackRef}>
      <span className="led-marquee__text" ref={textRef}>
        {text}
      </span>
    </div>
  );
}

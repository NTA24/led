import { useLayoutEffect, useRef } from 'react';
import { getGreetingLines } from '../greetings.js';
import './LedGreeting.css';

export default function LedGreeting({ type, text, color }) {
  const ref = useRef(null);
  const lines = getGreetingLines(type, text);

  useLayoutEffect(() => {
    const block = ref.current;
    function fit() {
      const scale = Math.min(1, window.innerHeight * 0.94 / block.offsetHeight);
      block.style.setProperty('--scale', scale);
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(block);
    observer.observe(block.parentElement);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="led-greeting" data-type={type} ref={ref} style={{ color }}>
      {lines.map((line, index) => (
        <div className={`led-greeting__${line.role}`} key={index}>{line.text}</div>
      ))}
    </div>
  );
}

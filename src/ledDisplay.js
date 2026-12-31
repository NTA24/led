import { greetingLayouts } from './greetings.js';

// Both publications use the same LED command over WebSocket and SSE.
export function getLedDisplay(data) {
  if (data?.type !== 'led_display.v1' && data?.type !== 'camera_vip_greeting.v1') return null;
  const { display_message, display_seconds } = data;
  if (
    typeof display_message !== 'string' || !display_message.trim() ||
    !Number.isInteger(display_seconds) || display_seconds < 1 || display_seconds > 3600
  ) return null;
  const display = { type: 'led_display.v1', display_message, display_seconds };
  if (greetingLayouts.has(data.greeting_type)) display.greeting_type = data.greeting_type;
  for (const field of ['event_id', 'camera_event_id', 'source_event_id']) {
    const id = data[field];
    if (typeof id === 'string' || Number.isSafeInteger(id) || id === null) display[field] = id;
  }
  for (const field of ['display_background_color', 'display_text_color']) {
    const color = data[field];
    if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) display[field] = color;
  }
  return display;
}

const normalHoldMs = 400;
const burstWindowMs = 1000;

export function createLedReceiver(dispatch) {
  const pending = [];
  let activeId;
  let shownAt = -Infinity;
  let holdMs = normalHoldMs;
  let frame;
  let advanceTimer;
  let stopTimer;

  function scheduleNext() {
    if (frame != null) return;
    clearTimeout(advanceTimer);
    const remaining = shownAt + holdMs - Date.now();
    advanceTimer = setTimeout(() => show(pending.shift()), Math.max(0, remaining));
  }

  function onFrame() {
    frame = undefined;
    shownAt = Date.now();
    if (pending.length) scheduleNext();
  }

  function show(display) {
    clearTimeout(stopTimer);
    activeId = display.event_id;
    if (!pending.length) holdMs = normalHoldMs;
    dispatch(display);
    stopTimer = setTimeout(() => dispatch({ type: 'stop' }), display.display_seconds * 1000);
    // The first paint can lag behind the DOM update on a cold browser.
    if (typeof requestAnimationFrame !== 'function') return onFrame();
    if (frame == null) frame = requestAnimationFrame(onFrame);
  }

  function receive(command) {
    if (typeof command === 'string') {
      try {
        command = JSON.parse(command);
      } catch {
        return;
      }
    }
    const display = getLedDisplay(command);
    if (!display) return;

    const sameEvent = activeId != null && activeId === display.event_id;
    const visibleLongEnough = frame == null && Date.now() - shownAt >= normalHoldMs;
    if (!pending.length && (sameEvent || visibleLongEnough)) {
      return show(display);
    }

    // Spread a burst across separate frames. Keep its faster pace until drained.
    pending.push(display);
    const interval = Math.max(80, Math.floor(burstWindowMs / pending.length));
    if (pending.length === 1 || interval < holdMs) {
      holdMs = Math.min(holdMs, interval);
      scheduleNext();
    }
  }

  function dispose() {
    if (frame != null) cancelAnimationFrame(frame);
    clearTimeout(advanceTimer);
    clearTimeout(stopTimer);
    pending.length = 0;
  }

  return { receive, dispose };
}

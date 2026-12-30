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

export function createLedReceiver(dispatch) {
  let timer;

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

    // Every receipt restarts the display, even when the payload is identical.
    clearTimeout(timer);
    timer = setTimeout(() => dispatch({ type: 'stop' }), display.display_seconds * 1000);
    dispatch(display);
  }

  return { receive, dispose: () => clearTimeout(timer) };
}

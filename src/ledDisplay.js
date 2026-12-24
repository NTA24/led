// Only forward the fields needed by the display over the public SSE stream.
export function getLedDisplay(data) {
  if (data?.type !== 'led_display.v1') return null;
  const { type, event_id, display_message, display_seconds } = data;
  if (
    typeof event_id !== 'string' || !event_id.trim() ||
    typeof display_message !== 'string' || !display_message.trim() ||
    !Number.isInteger(display_seconds) || display_seconds < 1 || display_seconds > 3600
  ) return null;
  return { type, event_id, display_message, display_seconds };
}

// Each screen keeps its own history across EventSource and Centrifugo reconnects.
export function createLedReceiver(dispatch) {
  const seen = new Set();
  let timer;

  function receive(command) {
    if (command === 'trigger' || command === 'stop') {
      clearTimeout(timer);
      dispatch({ type: command });
      return;
    }

    if (typeof command === 'string') {
      try {
        command = JSON.parse(command);
      } catch {
        return;
      }
    }
    const display = getLedDisplay(command);
    if (!display || seen.has(display.event_id)) return;
    seen.add(display.event_id);
    if (seen.size > 4096) seen.delete(seen.values().next().value);

    // Start the timer on receipt, independent of occurred_at, paint and scrolling.
    clearTimeout(timer);
    timer = setTimeout(() => dispatch({ type: 'stop' }), display.display_seconds * 1000);
    dispatch(display);
  }

  return { receive, dispose: () => clearTimeout(timer) };
}

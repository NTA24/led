// A100 can recreate its WebView while offline. Leave HDMI visible and retry
// the live page without caching the application, SSO responses or camera events.
function offlinePage() {
  return new Response(
    '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="5">' +
    '<style>html,body{background:transparent;margin:0}</style>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname !== '/' || url.search) return;

  event.respondWith(
    fetch(request)
      .then((response) => response.status >= 500 ? offlinePage() : response)
      .catch(offlinePage),
  );
});

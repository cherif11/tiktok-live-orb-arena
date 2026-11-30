// Minimal service worker for Orb Arena installability (PWA).
// Chrome only offers "Install app" when a manifest AND a service worker
// with a fetch handler exist. This worker does not cache anything: every
// request goes straight to the network, so the live game always loads
// the newest build.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', () => {
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  event.respondWith(fetch(event.request));
});

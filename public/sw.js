// Orb Arena service worker (PWA).
//
// THE BUG IT FIXES: the first version was network-only — every request
// went straight to the network with no fallback. On Render's free tier
// the server sleeps after ~15 min idle, so when the user tapped the
// installed home-screen shortcut (or Chrome tried to install), the
// start_url fetch hung on the ~50s cold start and the launch/install
// stalled forever ("Installing..." / shortcut never opens).
//
// This version caches the app shell, so the installed app opens
// instantly from cache even while the server is asleep, and the
// cache refreshes in the background whenever the network answers.
//
// Rules:
// - Navigation (the game page): stale-while-revalidate — serve the
//   cached shell immediately, refresh it from the network behind.
// - Static shell files (manifest, icons, /_next/static chunks,
//   /avatars photos): cache-first, network fallback.
// - /api/* (live gifts SSE + gift events): NEVER cached, network only.
// - Everything else: network only.
const CACHE_VERSION = 'orb-arena-v1';
const SHELL_URLS = [
  '/',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(SHELL_URLS))
      .catch(() => {
        // If the server is asleep during install, skip precaching —
        // the fetch handler still caches files as they load.
      })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
      )
  );
  self.clients.claim();
});

function isApiRequest(url) {
  return url.pathname.startsWith('/api/');
}

function isShellAsset(url) {
  return (
    url.pathname === '/manifest.webmanifest' ||
    url.pathname === '/sw.js' ||
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/avatars/') ||
    url.pathname.startsWith('/icon-') ||
    url.pathname === '/apple-touch-icon.png' ||
    url.pathname === '/favicon.ico'
  );
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return; // Third-party: untouched.
  if (event.request.method !== 'GET') return; // POSTs (gift events): untouched.
  if (isApiRequest(url)) return; // Live data: network only, never cached.

  // Navigation: serve the cached shell at once, refresh it behind.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const network = fetch(event.request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
    return;
  }

  // Shell assets: cache-first so the installed app works while asleep.
  if (isShellAsset(url)) {
    event.respondWith(
      caches.match(event.request).then(
        (cached) =>
          cached ||
          fetch(event.request).then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, copy));
            }
            return response;
          })
      )
    );
    return;
  }

  // Anything else: network only.
});

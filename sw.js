const CACHE = 'fakahany-v2';

// Compute the base path from the service worker's own registration URL.
// On GitHub Pages the SW is served from /<repo-name>/sw.js, so scope is
// /<repo-name>/. On a root domain it's just /.
const SCOPE = self.registration ? self.registration.scope : '/';
const BASE = SCOPE;

const SHELL_ASSETS = [
  `${BASE}`,
  `${BASE}index.html`,
  `${BASE}manifest.json`,
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL_ASSETS))
      .catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Navigation fallback: any page-level navigation request (deep link,
// standalone app launch, refresh) resolves to the cached index.html.
// This is what fixes the 404 on GitHub Pages when the app is opened
// independently from the icon.
self.addEventListener('fetch', (e) => {
  const req = e.request;

  // Only handle GET requests
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Same-origin only
  if (url.origin !== self.location.origin) return;

  // Navigation requests (HTML page loads) — serve cached shell, fall
  // back to index.html for deep links that don't exist as static files.
  if (req.mode === 'navigate') {
    e.respondWith(
      caches.match(`${BASE}index.html`).then((cached) => {
        if (cached) return cached;
        return fetch(`${BASE}index.html`).then((resp) => {
          if (resp && resp.status === 200) {
            const clone = resp.clone();
            caches.open(CACHE).then((c) => c.put(`${BASE}index.html`, clone));
          }
          return resp;
        }).catch(() => caches.match(`${BASE}`));
      })
    );
    return;
  }

  // Static assets — cache-first with network fallback
  e.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE).then((c) => c.put(req, clone));
          }
          return response;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});

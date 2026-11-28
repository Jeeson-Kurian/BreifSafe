/*
 * BriefSafe service worker: makes the app installable and usable offline.
 *
 * Caches only static assets: the app shell (same origin) and the OCR engine
 * and language data from jsDelivr. It never caches or intercepts API traffic,
 * and letter content is never stored: nothing here sees request bodies.
 */
const VERSION = 'briefsafe-v2';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/favicon-64.png', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function isCacheableAsset(url) {
  if (url.origin === self.location.origin) return true;
  // Tesseract.js worker, WASM core and language data.
  return url.hostname === 'cdn.jsdelivr.net' && /tesseract/.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (!isCacheableAsset(url)) return;

  // Navigations: network first so deploys show up, cached shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put('/index.html', copy));
          return response;
        })
        .catch(() => caches.match('/index.html')),
    );
    return;
  }

  // Static assets: cache first (Vite asset names are content-hashed).
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});

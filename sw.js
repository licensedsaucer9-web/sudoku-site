// Service worker: caches the app shell so the game opens offline.
// Bump VERSION when the precached files change.
const VERSION = 'v2';
const CACHE = 'sonniku-sudoku-' + VERSION;
const PRECACHE = [ './', './index.html', './manifest.webmanifest', './three.min.js', './expert-bank.js', './icon.svg', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png' ];
const NETWORK_TIMEOUT_MS = 4000;

// Cache keys are full URLs without query string.
const PRECACHE_KEYS = new Set(PRECACHE.map((url) => new URL(url, self.location.href).href));
const NETWORK_FIRST_KEYS = new Set(['./', './index.html', './manifest.webmanifest'].map((url) => new URL(url, self.location.href).href));
const INDEX_KEY = new URL('./index.html', self.location.href).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names
        .filter((name) => name.startsWith('sonniku-sudoku-') && name !== CACHE)
        .map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); }
    );
  });
}

async function networkFirst(request, key, isNavigation) {
  const cache = await caches.open(CACHE);
  try {
    const response = await withTimeout(fetch(request, { cache: 'no-cache' }), NETWORK_TIMEOUT_MS);
    if (response.ok && !response.redirected) cache.put(key, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(key);
    if (cached) return cached;
    if (isNavigation) {
      const page = await cache.match(INDEX_KEY);
      if (page) return page;
    }
    return Response.error();
  }
}

async function cacheFirst(request, key) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(key);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && !response.redirected) cache.put(key, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (!url.href.startsWith(self.registration.scope)) return;

  const key = url.origin + url.pathname;
  const isNavigation = request.mode === 'navigate';
  if (isNavigation || NETWORK_FIRST_KEYS.has(key)) {
    event.respondWith(networkFirst(request, key, isNavigation));
  } else if (PRECACHE_KEYS.has(key)) {
    event.respondWith(cacheFirst(request, key));
  }
});

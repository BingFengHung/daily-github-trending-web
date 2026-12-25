const CACHE_PREFIX = 'daily-github-trending-web-v';
const CACHE_NAME = `${CACHE_PREFIX}4`;
// Only migrate names actually used by this project in earlier releases.
const LEGACY_CACHE_NAMES = new Set(['docsify-pwa-v1', 'docsify-pwa-v2', 'docsify-pwa-v3']);
const isOwnedCache = name => LEGACY_CACHE_NAMES.has(name) ||
  (name.startsWith(CACHE_PREFIX) && /^\d+$/.test(name.slice(CACHE_PREFIX.length)));
const urlsToCache = [
  './',
  './index.html',
  './README.md',
  './_sidebar.md',
  './manifest.json',
  '//cdn.jsdelivr.net/npm/docsify@4/lib/themes/vue.css',
  '//cdn.jsdelivr.net/npm/docsify@4/lib/docsify.min.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(urlsToCache))
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.filter(name => name !== CACHE_NAME && isOwnedCache(name)).map(name => caches.delete(name))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  event.respondWith(
    fetch(event.request)
      .then(response => {
        if (response && response.status === 200 && event.request.url.startsWith('http')) {
          const responseToCache = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, responseToCache));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});

const CACHE = 'bgc-pwa-test-static-v1';
const scope = self.registration.scope;
const assets = ['offline.html', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'].map(path => new URL(path, scope).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(assets)));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('bgc-pwa-test-static-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('Authorization')) return;
  if (request.mode === 'navigate' && request.url === scope) {
    event.respondWith(fetch(request).catch(() => caches.open(CACHE).then(cache => cache.match(assets[0]))));
  } else if (assets.includes(request.url)) {
    event.respondWith(caches.open(CACHE).then(async cache => await cache.match(request.url) || fetch(request)));
  }
});

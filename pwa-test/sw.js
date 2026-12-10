const CACHE = 'bgc-pwa-test-static-v1';
const scope = self.registration.scope;
const assets = ['offline.html', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'].map(path => new URL(path, scope).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(assets)).then(() => self.skipWaiting()));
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

self.addEventListener('notificationclick', event => {
  if (event.notification.tag !== 'bgc-device-test' && !event.notification.tag.startsWith('bgc-remote-test-')) return;
  event.notification.close();
  event.waitUntil(openAppChat());
});

async function openAppChat() {
  const target = new URL('official-chat/?from=notification', scope);
  const windows = await self.clients.matchAll({type:'window'});
  for (const client of windows) {
    if (!client.url.startsWith(scope)) continue;
    const standalone = await new Promise(resolve => {
      const channel = new MessageChannel();
      const finish = value => { clearTimeout(timer); channel.port1.close(); resolve(value); };
      const timer = setTimeout(() => finish(false), 250);
      channel.port1.onmessage = event => finish(event.data === true);
      try { client.postMessage('bgc-standalone-window', [channel.port2]); }
      catch { finish(false); }
    });
    if (!standalone) continue;
    try {
      const chat = new URL(client.url).pathname === target.pathname ? client : await client.navigate(target.href);
      if (chat) return await chat.focus();
    } catch { /* The app may have been closed while checking its window. */ }
  }
  return self.clients.openWindow(target.href);
}

self.addEventListener('push', event => {
  let payload;
  try { payload = event.data?.json()?.data; } catch { return; }
  if (payload?.kind !== 'pilot-device-test' || !/^[a-zA-Z0-9]{20}$/.test(payload.requestId)) return;
  event.waitUntil(self.registration.showNotification('守夜人桌遊社', {
    body:'已收到社團發送的背景測試通知。點此前往官方聊天室。',
    tag:'bgc-remote-test-'+payload.requestId, icon:'/pwa-test/icon-192.png'
  }));
});

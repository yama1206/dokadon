const CACHE = 'dokadon-offline-preview-{{STUDIO_VERSION}}';
const FILES = [
  '/offline', '/offline.js', '/offline-store.js', '/preview.js', '/weapon-motions.js', '/style.css', '/game-rig.js',
  '/lib/three.module.min.js', '/lib/jsm/loaders/GLTFLoader.js', '/lib/jsm/utils/BufferGeometryUtils.js',
  '/lib/jsm/dokadon/weapon-motion.js',
  '/lib/jsm/dokadon/motion-timing.js',
  '/lib/jsm/dokadon/weapon-types.js',
  '/img/3d/hunter/base.glb', '/img/3d/hunter/base_front.webp', '/img/3d/hunter/base_back.webp',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('dokadon-offline-preview-') && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

async function offlineAsset(event) {
  const client = await self.clients.get(event.clientId);
  const offlinePage = client && new URL(client.url).pathname === '/offline';
  const cache = await caches.open(CACHE);
  if (offlinePage || new URL(event.request.url).pathname === '/offline') {
    return (await cache.match(event.request)) || fetch(event.request);
  }
  try {
    return await fetch(event.request);
  } catch (error) {
    const stored = await cache.match(event.request);
    if (stored) return stored;
    throw error;
  }
}

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (FILES.includes(url.pathname)) {
    event.respondWith(offlineAsset(event));
  } else if (event.request.mode === 'navigate' && url.pathname === '/') {
    event.respondWith(fetch(event.request).catch(async () => (await caches.open(CACHE)).match('/offline')));
  }
});


self.addEventListener('push', event => {
  const { batch, done, failed } = event.data.json();
  event.waitUntil(self.registration.showNotification('DOKADON Studio', {
    body: `防具の生成が終了しました。完了 ${done}件、失敗 ${failed}件。`,
    tag: batch,
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/#history'));
});

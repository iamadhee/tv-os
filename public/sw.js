const CACHE = 'tv-remote-v5';
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const page = await fetch('/remote', { cache: 'reload' });
      if (!page.ok) throw Error('Remote unavailable');
      const html = await page.clone().text();
      const assets = Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g), (m) => m[1]);
      await cache.addAll([
        ...assets,
        '/manifest.json',
        '/icon-192.png',
        '/icon-512.png',
        '/tv-remote-icon.svg',
      ]);
      await cache.put('/remote', page);
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith('tv-remote-') && name !== CACHE) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (
    url.origin !== location.origin ||
    event.request.method !== 'GET' ||
    url.pathname.startsWith('/api/')
  )
    return;
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const hit = await cache.match(event.request);
        if (hit) return hit;
        const response = await fetch(event.request);
        if (response.ok) await cache.put(event.request, response.clone());
        return response;
      })(),
    );
  } else if (/^\/remote\/?$/.test(url.pathname)) {
    event.respondWith(fetch(event.request).catch(() => caches.match('/remote')));
  }
});

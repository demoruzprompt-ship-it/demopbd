// Service worker: simpan rangka aplikasi sahaja. /api/ (data murid) TIDAK PERNAH disimpan pada peranti.
// Rangkaian dahulu, jadi deploy baharu terus dipakai; salinan simpanan hanya untuk masa tiada internet.
const CACHE = 'saps-rangka-v1';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/style.css', '/app.js'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('saps-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request);
      if (res.ok && !url.search) e.waitUntil(cache.put(e.request, res.clone()));
      return res;
    } catch (err) {
      const simpanan = await cache.match(e.request) || (e.request.mode === 'navigate' ? await cache.match('/') : null);
      if (simpanan) return simpanan;
      throw err;
    }
  })());
});

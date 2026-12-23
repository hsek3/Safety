/* Hanya menyimpan kerangka aplikasi & ikon. Data server (POST) tidak pernah di-cache. */
const CACHE = 'safety-patrol-v2';
const SHELL = ['./', 'index.html', 'style.css', 'script.js', 'api.js', 'xlsx.js', 'config.js', 'manifest.json',
  'assets/images/logo.png', 'assets/icons/icon-192.png', 'assets/icons/favicon.ico'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || (url.origin !== location.origin && url.hostname !== 'unpkg.com')) return;
  // Jaringan dulu agar pembaruan langsung terpakai; cache hanya saat offline.
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});

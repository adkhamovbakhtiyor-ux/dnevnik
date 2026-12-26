// Офлайн: страница берётся из сети, а без интернета — из кэша
const C = 'dnevnik-v19';
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(['./', 'index.html', 'style.css','js/planner.js','icon.svg','favicon.svg','fonts/prata-cyrillic.woff2','fonts/prata-latin.woff2','fonts/golos-cyrillic.woff2','fonts/golos-latin.woff2', 'js/core.js', 'js/today.js', 'js/money.js', 'js/sport.js', 'js/tracker.js', 'js/stats.js', 'js/settings.js', 'js/book.js','js/clock.js', 'js/main.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png']))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Dropbox — всегда напрямую
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(C).then((c) => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
});

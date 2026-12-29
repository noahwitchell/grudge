// Network-first so updates show up right away; cache is the offline fallback.
const CACHE = 'grudge-v6';
// everything the game needs, saved on the first visit so it works offline straight away
const FILES = ['./', 'css/app.css', 'manifest.json', 'icons/icon.svg', 'icons/icon-180-v2.png', 'icons/icon-512.png', 'js/ai.js', 'js/faces.js', 'js/lines.js', 'js/main.js', 'js/maps/earth.js', 'js/maps/isles.js', 'js/maps/ring.js', 'js/maps/shores.js', 'js/maps/world.js', 'js/odds.js', 'js/sim.js', 'js/sound.js', 'js/vendor/three.core.js', 'js/vendor/three.module.js', 'js/view.js', 'js/world.js'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('grudge-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    const copy = r.clone();
    caches.open(CACHE).then(c => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request)));
});

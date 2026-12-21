/* Păstrează aplicația disponibilă și fără internet. Datele rămân în Firestore, care are propriul cache offline. */
const V = 's4k-mxxkv26k';
const FILES = ['./', 'index.html', 'app.js', 'style.css', 'config.js', 'logo.png', 'icon-192.png', 'manifest.webmanifest', 'contract.html', 'contract.pdf'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(
    fetch(r, { cache: 'no-store' }).then(res => { const copy = res.clone(); caches.open(V).then(c => c.put(r, copy)); return res; })
      .catch(() => caches.match(r).then(m => m || caches.match('index.html')))
  );
});

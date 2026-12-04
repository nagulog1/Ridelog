// Offline shell: the app opens without a connection; API calls and map tiles always go to the network.
const C = 'ridelog-v3';
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(['/', '/index.html', '/manifest.webmanifest', '/icon.svg', '/icons/icon-192.png'])).catch(() => {})); self.skipWaiting() });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x))))); self.clients.claim() });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  const isPage = e.request.mode === 'navigate';
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const cl = r.clone(); caches.open(C).then(c => c.put(isPage ? '/index.html' : e.request, cl)) } return r })
    .catch(() => caches.match(isPage ? '/index.html' : e.request)));
});

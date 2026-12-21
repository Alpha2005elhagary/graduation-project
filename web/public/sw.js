const CACHE = 'ma3ak-v4';
const PRECACHE = ['/app/', '/app/manifest.json', '/app/icons/icon-192.png', '/app/icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).catch(() => {})).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

const saveCopy = (req, res) => {
  if (res && res.status === 200 && res.type === 'basic') {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
  }
  return res;
};

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Always try the network first for the app shell, so a new build is picked
  // up as soon as the user opens the tab.
  if (req.mode === 'navigate' || url.pathname === '/app/' || url.pathname === '/app/index.html') {
    event.respondWith(
      fetch(req)
        .then((res) => saveCopy(req, res))
        .catch(() => caches.match(req))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req).then((res) => saveCopy(req, res)).catch(() => cached);
      return cached || network;
    })
  );
});

const CACHE_NAME = 'spacesuite-pwa-v99';
const SHELL_ASSETS = [
  '/',
  '/manifest.webmanifest?v=10',
  '/js/gestures.js',
  '/js/dock-space.js',
  '/js/ui-icons.js',
  '/js/i18n.js',
  '/js/i18n-en.js',
  '/js/sound-test.js',
  '/assets/favicon.ico?v=10',
  '/assets/favicon.png?v=10',
  '/assets/icon-180.png?v=10',
  '/assets/icon-192.png?v=10',
  '/assets/icon-512.png?v=10',
  '/assets/icon-maskable-512.png?v=10',
  '/mesh-engine.js',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {})),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (
    url.pathname.startsWith('/assets/icon-') ||
    url.pathname.startsWith('/assets/favicon') ||
    url.pathname === '/favicon.ico' ||
    url.pathname === '/manifest.webmanifest'
  ) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(request)),
    );
  }
});

// Tocar un aviso regresa a la app
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((list) => (list[0] ? list[0].focus() : self.clients.openWindow('/'))),
  );
});

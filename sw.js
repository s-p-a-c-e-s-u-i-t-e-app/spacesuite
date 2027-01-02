const CACHE_NAME = 'spacesuite-pwa-v1057';
const SHELL_ASSETS = [
  '/',
  '/manifest.webmanifest?v=10',
  '/js/gestures.js',
  '/js/room-view.js',
  '/js/dock-space.js',
  '/js/zone-ask.js',
  '/js/socials.js',
  '/js/ui-icons.js',
  '/js/menu.js',
  '/js/mi-plan.js',
  '/js/login-extra.js',
  '/js/admin-control.js',
  '/js/i18n.js',
  '/js/i18n-en.js',
  '/js/sound-test.js',
  '/js/chat-media.js',
  '/js/chat-camera.js',
  '/assets/favicon.ico?v=10',
  '/assets/favicon.png?v=10',
  '/assets/icon-180.png?v=10',
  '/assets/icon-192.png?v=10',
  '/assets/icon-512.png?v=10',
  '/assets/icon-maskable-512.png?v=10',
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

// Avisos con la app cerrada: sonido y vibración del teléfono
self.addEventListener('push', (event) => {
  let note = {};
  try {
    note = event.data.json();
  } catch (_) {}
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      // Con la app a la vista ya suena dentro: el aviso de entrada llega callado
      const quiet = note.type === 'join' && list.some((c) => c.visibilityState === 'visible');
      return self.registration.showNotification(note.title || 'spaceSUITE', {
        body: note.body || '',
        icon: '/assets/icon-180.png',
        badge: '/assets/icon-180.png',
        tag: note.tag || 'spacesuite',
        renotify: !quiet,
        silent: quiet,
        ...(quiet ? {} : { vibrate: [200, 90, 200, 90, 300] }),
        data: { url: note.url || '/' },
      });
    }),
  );
});

// Tocar un aviso regresa a la app
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((list) => {
        const url = event.notification.data?.url || '/';
        if (!list[0]) return self.clients.openWindow(url);
        if (url.includes('open=chat')) list[0].postMessage({ open: 'chat' });
        return list[0].focus();
      }),
  );
});

const CACHE_NAME = 'carnet-v142';
const ASSETS = [
  '/',
  '/index.html',
  '/css/style.css?v=20261209g',
  '/js/i18n.js?v=20261206a',
  '/js/script.js?v=20261209l',
  '/js/phone-auth.js?v=20261205b',
  '/js/app-lock.js?v=20261128b',
  '/js/notifications.js?v=20261205a',
  '/js/visual-customizer.js?v=20261126b',
  '/js/storage-manager.js?v=20261202b',
  '/js/local-data-scope.js?v=20261207b',
  '/supabase.js',
  '/js/realtime.js?v=20261203c',
  '/js/messages.js?v=20261206b',
  '/js/stickers.js?v=20261205a',
  '/manifest.json?v=20261127-icon1',
  '/assets/icons/favicon.ico',
  '/assets/icons/favicon-32.png',
  '/assets/icons/apple-touch-icon.png',
  '/assets/icons/app-icon-192.png',
  '/assets/icons/app-icon-512.png',
  '/assets/images/couple.svg',
  '/vendor/supabase-js-2.120.0.js',
  '/vendor/tus-js-client-4.3.1.min.js?v=20261206a'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(async (cache) => {
        await cache.addAll(ASSETS);
        const availability = await Promise.all(ASSETS.map(async (asset) => ({
          asset,
          cached: !!await cache.match(asset)
        })));
        const missing = availability.filter((item) => !item.cached).map((item) => item.asset);
        if (missing.length) {
          throw new Error(`Precache incomplete; missing assets: ${missing.join(', ')}`);
        }
      })
      .then(() => self.skipWaiting())
      .catch((error) => caches.delete(CACHE_NAME).then(() => {
        console.error('Service worker installation aborted because precache failed.', error);
        throw error;
      }))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // Signed private Storage URLs are short-lived credentials. Keep external media
  // requests out of the app-shell cache entirely.
  if (new URL(event.request.url).origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request)
      .then((cached) => {
        const fetchPromise = fetch(event.request)
          .then((response) => {
            if (response && response.status === 200) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
            }
            return response;
          })
          .catch(() => cached);

        return cached || fetchPromise;
      })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const appClient = clients.find((client) => new URL(client.url).origin === self.location.origin);
      if (appClient) {
        return appClient.navigate(targetUrl).then((navigatedClient) => (navigatedClient || appClient).focus());
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});

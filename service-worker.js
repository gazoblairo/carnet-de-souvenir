const CACHE_NAME = 'carnet-v168';
const ASSETS = [
  '/',
  '/index.html',
  '/css/style.css?v=20261212i',
  '/js/i18n.js?v=20261206b',
  '/js/script.js?v=20261212b',
  '/js/personal-media.js?v=20261212g',
  '/js/personal-media-floating.js?v=20261212f',
  '/js/calls.js?v=20261211c',
  '/js/phone-auth.js?v=20261211a',
  '/js/app-lock.js?v=20261211a',
  '/js/notifications.js?v=20261211a',
  '/js/sounds.js?v=20261211a',
  '/js/call-audio.js?v=20261211b',
  '/js/call-push-config.js?v=20261211a',
  '/js/call-push.js?v=20261211a',
  '/assets/sounds/carnet-incoming-soft.wav',
  '/assets/sounds/carnet-incoming-bell.wav',
  '/assets/sounds/carnet-outgoing-classic.wav',
  '/assets/sounds/carnet-outgoing-gentle.wav',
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

  event.respondWith((async () => {
    let cached = null;

    try {
      const cache = await caches.open(CACHE_NAME);
      cached = await cache.match(event.request);
    } catch (error) {
      console.warn('Could not read the application cache:', error);
    }

    if (cached instanceof Response) {
      const refresh = fetch(event.request)
        .then(async (response) => {
          if (!(response instanceof Response) || response.status !== 200) return;
          const cache = await caches.open(CACHE_NAME);
          await cache.put(event.request, response.clone());
        })
        .catch((error) => {
          console.warn('Could not refresh the cached application resource:', error);
        });

      event.waitUntil?.(refresh);
      return cached;
    }

    try {
      const response = await fetch(event.request);
      if (!(response instanceof Response)) {
        throw new TypeError('The network returned a value that was not a Response.');
      }

      if (response.status === 200) {
        try {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(event.request, response.clone());
        } catch (error) {
          console.warn('Could not cache the application resource:', error);
        }
      }

      return response;
    } catch (error) {
      console.warn('Could not load the application resource:', event.request.url, error);

      if (event.request.mode === 'navigate') {
        try {
          const cache = await caches.open(CACHE_NAME);
          const offlinePage = await cache.match('/index.html');
          if (offlinePage instanceof Response) return offlinePage;
        } catch (fallbackError) {
          console.warn('Could not load the offline application page:', fallbackError);
        }

        return new Response(
          '<!doctype html><title>Notre Carnet hors ligne</title><p>Application momentanément indisponible hors ligne.</p>',
          {
            status: 503,
            statusText: 'Service Unavailable',
            headers: { 'Content-Type': 'text/html; charset=utf-8' }
          }
        );
      }

      return new Response('Application resource unavailable.', {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = new URL(event.notification.data?.url || '/', self.location.origin).href;
  const deletionRequestId = event.notification.data?.conversationDeletionRequestId;
  const deletionAction = event.action === 'accept-conversation-deletion'
    ? true
    : event.action === 'reject-conversation-deletion'
      ? false
      : null;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const appClient = clients.find((client) => new URL(client.url).origin === self.location.origin);
      if (appClient) {
        return appClient.navigate(targetUrl).then((navigatedClient) => {
          const target = navigatedClient || appClient;
          if (deletionRequestId && deletionAction !== null) {
            target.postMessage({
              type: 'conversation-deletion-response',
              requestId: deletionRequestId,
              accept: deletionAction
            });
          }
          return target.focus();
        });
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});

self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data?.json() || {}; } catch { payload = {}; }
  if (payload.type !== 'incoming-call' || !payload.callId) return;
  const callId = String(payload.callId);
  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const visible = clients.some(client => client.visibilityState === 'visible');
    if (visible) return;
    if (!payload.checkUrl || !payload.checkToken || !payload.checkKey) return;
    let available = false;
    try {
      const response = await fetch(payload.checkUrl, {
        method: 'POST', headers: { 'Content-Type': 'application/json', apikey: payload.checkKey, Authorization: `Bearer ${payload.checkKey}` },
        body: JSON.stringify({ token: payload.checkToken })
      });
      available = response.ok && (await response.json()).available === true;
    } catch (error) { console.warn('Could not verify the call before showing its notification.', error); }
    if (!available) return;
    await self.registration.showNotification(payload.title || 'Appel entrant', {
      body: payload.callType === 'video' ? 'Appel vidéo entrant' : 'Appel audio entrant',
      icon: '/assets/icons/app-icon-192.png',
      badge: '/assets/icons/app-icon-192.png',
      tag: `carnet-call-${callId}`,
      renotify: false,
      silent: false,
      data: { url: `/?incomingCall=${encodeURIComponent(callId)}`, callId, type: 'incoming-call' }
    });
  })());
});

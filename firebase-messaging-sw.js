/* Firebase Web Push worker. Keep this public Firebase app config in sync with js/02-firebase-config.js. */
importScripts('/vendor/firebase/firebase-app-compat.js');
importScripts('/vendor/firebase/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyDipGTQS0jPqKBJnFgEZ4tBA3QGC2Xotx8',
  authDomain: 'heroapp-cc053.firebaseapp.com',
  projectId: 'heroapp-cc053',
  storageBucket: 'heroapp-cc053.firebasestorage.app',
  messagingSenderId: '991029808496',
  appId: '1:991029808496:web:18c0b97c8dec11f7db13b5',
  measurementId: 'G-YN3V70ZNE2',
});

const messaging = firebase.messaging();
messaging.onBackgroundMessage(({ data = {} }) => {
  const title = data.title || 'Hero update';
  return self.registration.showNotification(title, {
    body: data.body || 'There is a new announcement in Hero.',
    icon: '/hero-push-icon.svg',
    badge: '/hero-push-icon.svg',
    data: { url: data.url || '/' },
    tag: 'hero-announcement',
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data && event.notification.data.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.focus();
        if ('navigate' in client && client.url !== target) await client.navigate(target);
        return;
      }
    }
    await clients.openWindow(target);
  })());
});

/* ---------- Offline shell ----------
   Lets Hero reopen when the classroom Wi-Fi drops.
   - Pages: network first; the last good copy is the offline fallback.
     Steward pages (which include the admin panel markup) are never cached.
   - Versioned assets (?v=hash) and /vendor/: cache first, since their URLs change when their content does.
   - Everything else on this site: network first with a cached fallback.
   API calls and other sites (map tiles, Firebase) are never touched. */
const SHELL_CACHE = 'hero-shell-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('hero-shell-') && name !== SHELL_CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function putSafely(request, response) {
  try {
    if (!response || !response.ok || response.type !== 'basic') return;
    const cache = await caches.open(SHELL_CACHE);
    await cache.put(request, response);
  } catch (_) { /* storage full or unavailable: skip caching */ }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname === '/firebase-messaging-sw.js') return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        const copy = response.clone();
        event.waitUntil((async () => {
          const text = await copy.text();
          // Steward pages carry the admin panel; keep them off the disk.
          if (text.includes('HERO_ADMIN_PANEL_START') || text.includes('launch-locked')) return;
          await putSafely(new Request('/'), new Response(text, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
        })());
        return response;
      } catch (_) {
        const cached = await caches.match('/', { cacheName: SHELL_CACHE });
        return cached || new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Hero is offline</title><body style="font-family:system-ui;padding:40px;text-align:center"><h1>You\'re offline</h1><p>Hero will load again when your connection returns.</p></body>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  const versioned = url.searchParams.has('v') || url.pathname.startsWith('/vendor/');
  if (versioned) {
    event.respondWith((async () => {
      const cached = await caches.match(request, { cacheName: SHELL_CACHE });
      if (cached) return cached;
      const response = await fetch(request);
      event.waitUntil(putSafely(request, response.clone()));
      return response;
    })());
    return;
  }

  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      event.waitUntil(putSafely(request, response.clone()));
      return response;
    } catch (error) {
      const cached = await caches.match(request, { cacheName: SHELL_CACHE });
      if (cached) return cached;
      throw error;
    }
  })());
});

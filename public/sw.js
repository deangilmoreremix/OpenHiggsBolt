// public/sw.js — service worker for SmartVideo GO push notifications.
// Served at /sw.js. Self-contained (no imports) so it works as a static worker.

const CACHE_NAME = 'smartvideo-notifications-v1';
const DEFAULT_ICON = '/favicon.svg';
const DEFAULT_URL = '/timeline';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(['/sw.js']))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
});

self.addEventListener('push', (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      data = {};
    }
  }
  const title = data.title || 'SmartVideo GO';
  const options = {
    body: data.body || '',
    tag: data.tag || 'smartvideo-notification',
    icon: data.icon || DEFAULT_ICON,
    badge: data.badge || DEFAULT_ICON,
    data: { url: data.url || DEFAULT_URL },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url =
    (event.notification.data && event.notification.data.url) || DEFAULT_URL;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(
      (clients) => {
        for (const client of clients) {
          try {
            if (new URL(client.url).origin === new URL(url, self.location.origin).origin) {
              return client.focus();
            }
          } catch {
            // ignore malformed client urls
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(url);
        }
      }
    )
  );
});

self.addEventListener('notificationclose', (event) => {
  // Best-effort hook: read state is driven by the server. Keep the SW out of
  // data mutations so tabs stay consistent via BroadcastChannel instead.
  void event;
});

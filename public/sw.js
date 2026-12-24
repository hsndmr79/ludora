// Ludora servis calisani: ana ekrana eklenebilir uygulama ve telefona bildirim.
// Hicbir seyi onbellege almaz; istekler her zaman dogrudan internetten gelir (guncellemeler hemen gorunur).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

const windows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });

self.addEventListener('push', (e) => {
  let m = null;
  try {
    m = e.data && e.data.json();
  } catch {
    /* bozuk mesaj */
  }
  if (!m || !m.body) return;
  e.waitUntil(
    windows().then((list) => {
      // Uygulama ekrandaysa oyuncu zaten goruyor
      if (list.some((c) => c.visibilityState === 'visible')) return;
      return self.registration.showNotification(m.title || 'Ludora', {
        body: m.body,
        tag: m.tag,
        renotify: !!m.tag,
        icon: '/ludora-icon-192.png',
        data: m.data || {},
      });
    }),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  e.waitUntil(
    windows().then((list) => {
      const c = list[0];
      if (c) {
        c.postMessage({ type: 'ludora-open', game: d.game, roomId: d.roomId });
        return c.focus();
      }
      return self.clients.openWindow(d.roomId ? `/?masa=${encodeURIComponent(d.roomId)}&oyun=${encodeURIComponent(d.game || '')}` : '/');
    }),
  );
});

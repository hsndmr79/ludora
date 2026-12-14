// Ludora: ana ekrana eklenebilir uygulama icin en sade servis calisani.
// Hicbir seyi onbellege almaz; istekler her zaman dogrudan internetten gelir (guncellemeler hemen gorunur).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

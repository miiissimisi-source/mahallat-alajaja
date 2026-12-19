const CACHE = 'mahallat-alajaja-v25-facilities';
const FILES = ['./facilities.js','./facilities.css','./assets/poster22/0.jpg','./assets/poster22/1.jpg','./assets/poster22/2.jpg','./assets/poster22/3.jpg','./assets/poster22/4.jpg','./assets/poster22/5.jpg','./assets/poster22/6.jpg','./assets/poster22/7.jpg','./assets/poster22/8.jpg','./assets/poster22/9.jpg','./assets/poster22/10.jpg','./assets/category-backgrounds/0.jpg','./assets/category-backgrounds/1.jpg','./assets/category-backgrounds/2.jpg','./assets/category-backgrounds/3.jpg','./assets/category-backgrounds/4.jpg','./assets/category-backgrounds/5.jpg','./assets/category-backgrounds/6.jpg','./assets/category-backgrounds/7.jpg','./assets/category-backgrounds/8.jpg','./assets/category-backgrounds/9.jpg','./assets/category-backgrounds/10.jpg','./','./index.html','./style.css','./app.js','./manifest.webmanifest','./icon.svg','./assets/homebiz-sweets.jpg','./assets/homebiz-sewing.jpg','./assets/homebiz-gifts.jpg','./assets/homebiz-perfume.jpg','./assets/homebiz-food.jpg','./assets/homebiz-crafts.jpg','./assets/homebiz-reference.webp','./assets/clothes.jpg','./assets/food.jpg','./assets/barber.jpg','./assets/building.jpg','./assets/groceries.jpg','./assets/pharmacy.jpg','./assets/services.jpg','./assets/produce.jpg','./assets/electronics.jpg','./assets/sweets.jpg','./assets/transport.jpg','./assets/homebiz.jpg','./assets/admin-login-reference.png','./assets/admin-dashboard-reference.png','./assets/add-shop-design-reference.png','./assets/shop-detail-design-reference.webp'];
self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(event.request, {cache: 'no-store'});
      if (response && response.ok) cache.put(event.request, response.clone());
      return response;
    } catch (error) {
      const cached = await cache.match(event.request);
      if (cached) return cached;
      throw error;
    }
  })());
});

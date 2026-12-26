const CACHE = 'baladiya-jebala-v30';
const FILES = [
 './','./index.html','./style.css','./app.js','./facilities.js','./facilities.css',
 './manifest.webmanifest','./icon.svg',
 './hero.jpg','./add-banner.jpg','./admin-login-reference.png','./admin-dashboard-reference.png',
 './add-shop-design-reference.png','./shop-detail-design-reference.webp',
 './homebiz-reference.webp','./homebiz-sweets.jpg','./homebiz-sewing.jpg',
 './homebiz-gifts.jpg','./homebiz-perfume.jpg','./homebiz-food.jpg','./homebiz-crafts.jpg',
 './clothes.jpg','./food.jpg','./barber.jpg','./building.jpg','./groceries.jpg',
 './pharmacy.jpg','./services.jpg','./produce.jpg','./electronics.jpg','./sweets.jpg',
 './transport.jpg','./homebiz.jpg',
 './0.jpg','./1.jpg','./2.jpg','./3.jpg','./4.jpg','./5.jpg',
 './6.jpg','./7.jpg','./8.jpg','./9.jpg','./10.jpg'
];
self.addEventListener('install', event => {
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await Promise.all(FILES.map(async path=>{
   try { const response=await fetch(path,{cache:'no-store'}); if(response.ok) await cache.put(path,response); }
   catch(error) { /* keep installation alive if an optional image is unavailable */ }
  }));
  await self.skipWaiting();
 })());
});
self.addEventListener('activate', event => {
 event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)));
  await self.clients.claim();
 })());
});
self.addEventListener('fetch', event => {
 if(event.request.method!=='GET') return;
 const url=new URL(event.request.url);
 if(url.origin!==self.location.origin) return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  try {
   const response=await fetch(event.request,{cache:'no-store'});
   if(response&&response.ok) cache.put(event.request,response.clone());
   return response;
  } catch(error) {
   const cached=await cache.match(event.request);
   if(cached) return cached;
   throw error;
  }
 })());
});

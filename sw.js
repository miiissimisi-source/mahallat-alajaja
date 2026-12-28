const CACHE = 'baladiya-jebala-v41';
const FILES = [
 './','./index.html','./style.css','./app.js','./home-promotions.js','./facilities.js','./facilities.css',
 './manifest.webmanifest','./icon.svg','./file_000000002f2891f48d2c5a8b8cec13ba.png',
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

self.addEventListener('push', event => {
 event.waitUntil((async()=>{
  let data={};
  try{data=event.data?event.data.json():{}}catch(_){data={body:event.data?.text?.()||''}}
  const title=String(data.title||'بلدية جبالة');
  const options={
   body:String(data.body||'لديك إشعار جديد من بلدية جبالة'),
   icon:data.icon||'./icon.svg',
   badge:data.badge||'./icon.svg',
   tag:'baladiya-jebala-notice',
   renotify:true,
   data:{url:data.url||'/'}
  };
  await self.registration.showNotification(title,options);
 })());
});
self.addEventListener('notificationclick', event => {
 event.notification.close();
 event.waitUntil((async()=>{
  let target=new URL(event.notification.data?.url||'/',self.location.origin);
  if(target.origin!==self.location.origin)target=new URL('/',self.location.origin);
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of windows){
   if('focus'in client){await client.focus();if('navigate'in client)await client.navigate(target.href);return;}
  }
  if(self.clients.openWindow)await self.clients.openWindow(target.href);
 })());
});

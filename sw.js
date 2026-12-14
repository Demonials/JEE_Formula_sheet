const CACHE_NAME="formion-offline-v3";
const CORE_FILES=[
 "./","./index.html","./style.css","./enhancements.css","./social.css",
 "./data.js","./app.js","./enhancements.js","./cloud.js","./social.js","./firebase-config.js",
 "./assets/formion-mark.svg","./manifest.webmanifest"
];
self.addEventListener("install",event=>{
 event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(CORE_FILES)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith("formion-offline-")&&key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
 const request=event.request;
 if(request.method!=="GET")return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin)return;
 if(request.mode==="navigate"){
  event.respondWith(fetch(request).then(response=>{
   const copy=response.clone();
   caches.open(CACHE_NAME).then(cache=>cache.put("./index.html",copy));
   return response;
  }).catch(()=>caches.match("./index.html").then(cached=>cached||caches.match("./"))));
  return;
 }
 event.respondWith(caches.match(request).then(cached=>{
  if(cached)return cached;
  return fetch(request).then(response=>{
   if(response&&response.ok&&response.type==="basic"){
    const copy=response.clone();
    caches.open(CACHE_NAME).then(cache=>cache.put(request,copy));
   }
   return response;
  });
 }));
});

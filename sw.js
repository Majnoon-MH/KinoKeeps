const CACHE_NAME='kinokeeps-shell-v3';
const POSTER_CACHE='kinokeeps-posters-v1';
const SHELL=['./','./index.html','./styles.css','./app.js','./manifest.webmanifest','./assets/icon.svg','./assets/firebase-bridge.js'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE_NAME).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('kinokeeps-shell-')&&k!==CACHE_NAME).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const req=event.request;if(req.method!=='GET')return;const url=new URL(req.url);
 if(url.hostname==='image.tmdb.org'){event.respondWith(caches.open(POSTER_CACHE).then(async cache=>{const cached=await cache.match(req);if(cached)return cached;try{const response=await fetch(req);if(response.ok||response.type==='opaque')cache.put(req,response.clone());return response;}catch{return cached||Response.error();}}));return;}
 if(url.origin===self.location.origin){event.respondWith(caches.match(req).then(cached=>cached||fetch(req).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(c=>c.put(req,copy));}return response;}).catch(()=>caches.match('./index.html'))));}
});

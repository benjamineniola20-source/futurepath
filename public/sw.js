const CACHE_NAME = "scholarstep-shell-v3";
const APP_BASE = new URL(self.registration.scope).pathname;
const APP_ENTRY = APP_BASE.endsWith("/") ? APP_BASE : APP_BASE + "/";
self.addEventListener("install", (event) => {
 event.waitUntil((async () => {
  const cache = await caches.open(CACHE_NAME);
  const response = await fetch(new Request(APP_ENTRY, {cache:"reload"}));
  if (!response.ok) throw new Error("ScholarStep app shell could not be cached");
  await cache.put(APP_ENTRY, response.clone());
  const html = await response.text();
  const assets = new Set([APP_BASE+"manifest.webmanifest",APP_BASE+"icon.png"]);
  for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
   const value=match[1];
   if (!value || /^(https?:|data:|#)/i.test(value)) continue;
   const url=new URL(value,new URL(APP_ENTRY,self.location.origin));
   if(url.origin===self.location.origin && url.pathname.startsWith(APP_BASE)) assets.add(url.href);
  }
  await Promise.allSettled([...assets].map(async url=>{const res=await fetch(url,{cache:"reload"});if(res.ok)await cache.put(url,res);}));
  await self.skipWaiting();
 })());
});
self.addEventListener("activate", (event) => {
 event.waitUntil((async () => {
  const names=await caches.keys();
  await Promise.all(names.filter(name=>name.startsWith("scholarstep-shell-")&&name!==CACHE_NAME).map(name=>caches.delete(name)));
  await self.clients.claim();
 })());
});
self.addEventListener("fetch", (event) => {
 const request=event.request;
 if(request.method!=="GET"||new URL(request.url).origin!==self.location.origin)return;
 const url=new URL(request.url);
 if(url.pathname.includes("/rest/v1/")||url.pathname.includes("/auth/v1/")||url.pathname.includes("/functions/v1/"))return;
 if(request.mode==="navigate"){
  event.respondWith((async()=>{
   try{const response=await fetch(request);const cache=await caches.open(CACHE_NAME);await cache.put(APP_ENTRY,response.clone());return response;}
   catch{return (await caches.match(APP_ENTRY))||Response.error();}
  })());return;
 }
 if(url.pathname.startsWith(APP_BASE)){
  event.respondWith((async()=>{
   const cache=await caches.open(CACHE_NAME);const cached=await cache.match(request);
   if(cached)return cached;
   try{const response=await fetch(request);if(response.ok)await cache.put(request,response.clone());return response;}catch{return Response.error();}
  })());
 }
});

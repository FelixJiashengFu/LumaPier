const cacheName='lumapier-web-__REV__'
const paths=['./','./index.html','./install.js','./app.webmanifest','./icon.png']
const urls=paths.map(p=>new URL(p,self.registration.scope).href)
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(paths)).then(()=>self.skipWaiting()))
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const name of await caches.keys())if(name.startsWith('lumapier-web-')&&name!==cacheName)await caches.delete(name)
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET') return
  const url=new URL(event.request.url)
  url.search='';url.hash=''
  if(!urls.includes(url.href)) return
  event.respondWith(caches.open(cacheName).then(async c=>await c.match(url.href)||fetch(event.request)))
})

const version='tote-shell-v1-21',assets=['./','index.html','style.css','bank.js','scheduler.js','engine.js','account.js','playback.js','review.js','vocab.js','library.js','app.js','ink.js','storage.js','phonetic.js','general.js','app.webmanifest','icon.svg','guest-voice.json']
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(assets.map(path=>new Request(new URL(path,self.location),{cache:'reload'})))).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('tote-shell-')&&k!==version).map(k=>caches.delete(k)))))
self.onfetch=e=>{
 if(e.request.method==='GET'&&assets.some(f=>new URL(f,self.location).href===e.request.url))
 e.respondWith(caches.open(version).then(cache=>cache.match(e.request)).then(hit=>hit||fetch(e.request)))
}

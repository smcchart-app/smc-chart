const V='smcc-v88';const SHELL=['./','index.html','style.css','lib.js','market-status.js','zoneai.js','smc.js','app.js','ind2.js','ind2ui.js','ind3.js','lightweight-charts.js','tester.js','master.js','sltp.js','pattern.js','avwap.js','fav.js','sync.js','tuck.js','menu.js','theme.js','ctype.js','watch.js','axes.js','unhalt.js','aichat.js','hl.js','dbar.js','scan.js','scanhl.js','wfilter.js','cdown.js','upd.js','deadui.js','sharex.js','manifest.webmanifest','icon-192.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then((c)=>Promise.all(SHELL.map((u)=>fetch(u,{cache:'no-cache'}).then((r)=>{if(!r.ok)throw new Error('fetch '+u);return c.put(u,r)})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()).then(()=>self.clients.matchAll().then((cs)=>cs.forEach((c)=>c.postMessage({type:'smcc-version',v:V})))))});
/* v53: منع الكاش القديم نهائياً على الموبايل — صفحات التنقل network-first بلا HTTP cache،
   وملفات النسخة (SHELL) cache-first من كاش الإصدار الحالي (بيتبدل كل إصدار)،
   وأي GET تاني على نفس الدومين network-first بلا HTTP cache. */
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/')||u.pathname.startsWith('/app/'))return;
  const path=u.pathname==='/'?'./':u.pathname.replace(/^\//,'');
  const inShell=SHELL.includes(path);
  if(e.request.mode==='navigate'){
    e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put('./',c));return r}).catch(()=>caches.match('./')));
    return;
  }
  if(inShell){
    e.respondWith(caches.match(e.request).then(m=>m||fetch(e.request,{cache:'no-cache'}).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put(e.request,c));return r})));
    return;
  }
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request)));
});

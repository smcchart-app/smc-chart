/* v148: نسخة واحدة متسقة لكل الملفات — كاش باسم الإصدار، والملفات بتتطلب بنفس ?v،
   والكاش القديم بيتمسح في activate مع skipWaiting + clients.claim، والسو بيقول نسخته للصفحة. */
const V='smcc-v148';
const SHELL=['./','index.html','style.css?v=148','lib.js?v=148','smc.js?v=148','app.js?v=148','dtext.js?v=148','drtpl.js?v=148','market-status.js?v=148','ind2.js?v=148','ind2ui.js?v=148','ind3.js?v=148','ind4.js?v=148','lightweight-charts.js?v=148','upd.js?v=148','auth.js?v=148','manifest.webmanifest','icon-192.png','tvbar.js?v=148','nav.js?v=148','ctype.js?v=148','dbar.js?v=148','sync.js?v=148'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then((c)=>Promise.all(SHELL.map((u)=>fetch(u,{cache:'no-cache'}).then((r)=>{if(!r.ok)throw new Error('fetch '+u);return c.put(u,r)})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()).then(()=>self.clients.matchAll().then((cs)=>cs.forEach((c)=>c.postMessage({type:'smcc-version',v:V})))))});
self.addEventListener('message',(e)=>{const d=e.data||{};if(d.type==='smcc-who'){const r=e.source;if(r&&r.postMessage)r.postMessage({type:'smcc-version',v:V})}else if(d.type==='smcc-skip'){self.skipWaiting()}});
/* أي ملف بإصدار مختلف عن إصدار الـSW بيتجاب من الشبكة (مافيش خلط بين نسختين) */
const verOf=(u)=>{const m=/[?&]v=([0-9]+)/.exec(u.search);return m?('v'+m[1]):''};
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/')||u.pathname.startsWith('/app/'))return;
  const path=u.pathname==='/'?'./':u.pathname.replace(/^\//,'');
  const reqVer=verOf(u), swVer='v148';
  if(e.request.mode==='navigate'){
    e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put('./',c));return r}).catch(()=>caches.match('./')));
    return;
  }
  if(reqVer&&reqVer!==swVer){e.respondWith(fetch(e.request,{cache:'no-cache'}).catch(()=>caches.match(e.request)));return}
  const key=reqVer?path+'?v='+reqVer.slice(1):path;
  const inShell=SHELL.includes(key)||SHELL.includes(path);
  if(inShell){
    e.respondWith(caches.match(key).then(m=>m||caches.match(e.request)).then(m=>m||fetch(e.request,{cache:'no-cache'}).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put(key,c));return r})));
    return;
  }
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request)));
});

/* v149: نسخة واحدة متسقة لكل الملفات — كاش باسم الإصدار، والملفات بتتطلب بنفس ?v،
   والكاش القديم بيتمسح في activate مع skipWaiting + clients.claim، والسو بيقول نسخته للصفحة. */
const V='smcc-v186';
const SHELL=['./','index.html','style.css?v=153','lib.js?v=153','smc.js?v=153','app.js?v=153','dtext.js?v=153','drtpl.js?v=153','market-status.js?v=153','ind2.js?v=153','ind2ui.js?v=153','ind3.js?v=153','ind4.js?v=153','lightweight-charts.js?v=153','upd.js?v=153','auth.js?v=153','manifest.webmanifest','icon-192.png','tvbar.js?v=153','nav.js?v=153','ctype.js?v=153','dbar.js?v=153','sync.js?v=153'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then((c)=>Promise.all(SHELL.map((u)=>fetch(u,{cache:'no-cache'}).then((r)=>{if(!r.ok)throw new Error('fetch '+u);return c.put(u,r)})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()).then(()=>self.clients.matchAll().then((cs)=>cs.forEach((c)=>c.postMessage({type:'smcc-version',v:V})))))});
self.addEventListener('message',(e)=>{const d=e.data||{};if(d.type==='smcc-who'){const r=e.source;if(r&&r.postMessage)r.postMessage({type:'smcc-version',v:V})}else if(d.type==='smcc-skip'){self.skipWaiting()}});
/* أي ملف بإصدار مختلف عن إصدار الـSW بيتجاب من الشبكة (مافيش خلط بين نسختين) */
const verOf=(u)=>{const m=/[?&]v=([0-9]+)/.exec(u.search);return m?('v'+m[1]):''};
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/')||u.pathname.startsWith('/app/'))return;
  const path=u.pathname==='/'?'./':u.pathname.replace(/^\//,'');
  const reqVer=verOf(u), swVer='v169';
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

/* شريط الأدوات المفضلة: ضغطة طويلة على أي أداة رسم تضيفها/تشيلها، والشريط عايم وتحركه بإيدك ومكانه بيتحفظ. */
(function () {
  const T = Object.fromEntries(TOOLS);
  /* v61: تصحيح ضيق فقط — سجل تالف (مش مصفوفة) أو إحداثيات مش أرقام. المفضلات والترتيب والإخفاء المقصود بتتحفظ زي ما هي */
  { const fv = store.get('favs', null); if (fv !== null && !Array.isArray(fv)) store.set('favs', null); const ps = store.get('favPos', null); if (ps && !(isFinite(ps.x) && isFinite(ps.y))) store.set('favPos', null); }
  let favs = store.get('favs', null); if (favs === null) { favs = ['trend', 'hline', 'fib', 'rect']; store.set('favs', favs); } favs = favs.filter((k) => T[k] && k !== 'select'); let pos = store.get('favPos', null); let off = !!store.get('favHide', 0);
  const bar = document.createElement('div'); bar.id = 'favBar'; document.body.appendChild(bar);
  const saveF = () => store.set('favs', favs);
  let dragging = false;
  function place() {
    const W = window.innerWidth, H = window.innerHeight, r = bar.getBoundingClientRect();
    /* v93: المكان الافتراضي بيتحسب تحت شيبس المؤشرات مباشرةً — قبل كده كان y=120 وده كان بيغطي الشيبس على الموبايل (شكوى المستخدم 2026-12-23) */
    let defX = 70, defY = 120;
    try { const pn = S && S.act; const lg = pn && pn.el && pn.el.querySelector('.lg'); if (lg && lg.getBoundingClientRect().height > 4) { const lr = lg.getBoundingClientRect(); defX = Math.max(6, Math.round(lr.left + 8)); defY = Math.round(lr.bottom + 8); } } catch (e) {}
    let x = pos ? pos.x : defX, y = pos ? pos.y : defY;
    /* طلب المستخدم: حرية سحب كاملة حتى فوق محور السعر — بس جزء من الشريط يفضل ظاهر عشان يقدر يمسكه */
    /* v62: الشريط كله لازم يبقى جوه الشاشة بهامش 6px (تحميل/سحب/تدوير). لو مكانه المحفوظ برا بيتصحح ويتحفظ */
    const M = 6, rw = r.width || 60, rh = r.height || 60; const nx = Math.max(M, Math.min(W - rw - M, x)), ny = Math.max(M, Math.min(H - rh - M, y)); bar.style.left = nx + 'px'; bar.style.top = ny + 'px';
    if (pos && !dragging && (Math.abs(nx - pos.x) > 1 || Math.abs(ny - pos.y) > 1) && r.width) { pos = { x: nx, y: ny }; store.set('favPos', pos); }
  }
  window.addEventListener('resize', () => { if (!bar.hidden) place(); });
  /* لو الشريط المحفوظ مكانه برا الشاشة (مثلا بعد تغيير حجم الشاشة/قفل البانل) نرجعه لمكانه الافتراضي */
  ['load', 'orientationchange', 'pageshow'].forEach((ev) => window.addEventListener(ev, () => setTimeout(() => { if (!bar.hidden) place(); }, 80)));
  [300, 900, 2000].forEach((t) => setTimeout(() => { if (!bar.hidden) place(); }, t));
  if (window.visualViewport) visualViewport.addEventListener('resize', () => { if (!bar.hidden) place(); });
  function render() {
    bar.hidden = off || !favs.length; bar.innerHTML = '';
    if (!favs.length) { markStars(); return; }
    const hd = document.createElement('div'); hd.className = 'fh'; hd.title = 'اسحب لتحريك الشريط'; hd.textContent = '⋮⋮';
    favs.forEach((k) => { const b = document.createElement('button'); b.dataset.fav = k; b.title = T[k] + ' (اضغط طويل للإزالة)'; b.innerHTML = `<svg viewBox="0 0 24 24">${SVG[k]}</svg>`; b.classList.toggle('on', S.tool === k); bar.appendChild(b); });
    bar.appendChild(hd);
    markStars(); place();
    /* سحب الشريط من المقبض */
    hd.onpointerdown = (e) => { e.preventDefault(); dragging = true; const r = bar.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; try { hd.setPointerCapture(e.pointerId); } catch (er) {}
      hd.onpointermove = (m) => { pos = { x: m.clientX - dx, y: m.clientY - dy }; place(); };
      hd.onpointerup = hd.onpointercancel = () => { dragging = false; hd.onpointermove = hd.onpointerup = hd.onpointercancel = null; const r2 = bar.getBoundingClientRect(); pos = { x: r2.left, y: r2.top }; store.set('favPos', pos); }; };
  }
  function markStars() { $$('#tools .dgrid [data-tool]').forEach((b) => b.classList.toggle('isfav', favs.includes(b.dataset.tool))); }
  function toggleFav(k) { const i = favs.indexOf(k); if (i >= 0) { favs.splice(i, 1); toast('اتشالت من المفضلة: ' + T[k]); } else { favs.push(k); toast('★ اتضافت للمفضلة: ' + T[k]); } saveF(); render(); try { window._favTgSync && window._favTgSync(); } catch (e) {} try { navigator.vibrate && navigator.vibrate(20); } catch (e) {} }
  /* ضغط طويل (500ms) من غير تحريك */
  let lp = null, fired = false;
  function arm(e, k) { fired = false; const x = e.clientX, y = e.clientY; clearTimeout(lp); lp = setTimeout(() => { fired = true; toggleFav(k); }, 500); arm.x = x; arm.y = y; }
  document.addEventListener('pointerdown', (e) => { const b = e.target.closest && e.target.closest('#tools .dgrid [data-tool], #favBar [data-fav]'); if (b) arm(e, b.dataset.tool || b.dataset.fav); }, true);
  document.addEventListener('pointermove', (e) => { if (lp && Math.hypot(e.clientX - arm.x, e.clientY - arm.y) > 10) { clearTimeout(lp); lp = null; } }, true);
  ['pointerup', 'pointercancel'].forEach((ev) => document.addEventListener(ev, () => { clearTimeout(lp); lp = null; }, true));
  document.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('#tools, #favBar')) e.preventDefault(); }, true);
  /* منع الضغطة العادية بعد الضغط الطويل، وتفعيل الأداة من الشريط */
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('#tools .dgrid [data-tool], #favBar [data-fav]'); if (!b) return;
    if (fired) { fired = false; e.stopImmediatePropagation(); e.preventDefault(); return; }
    if (b.dataset.fav) { e.stopImmediatePropagation(); const p = S.act; if (p && p.rp && p.rp.state === 'pick') return; setTool(S.tool === b.dataset.fav ? 'select' : b.dataset.fav); }
  }, true);
  { const _st = window.setTool; window.setTool = function (t) { const r = _st.apply(this, arguments); $$('#favBar [data-fav]').forEach((b) => b.classList.toggle('on', b.dataset.fav === S.tool)); return r; }; }
  window.addEventListener('resize', place);
  /* زرار ⭐ في بانل الأدوات: إظهار/إخفاء شريط المفضلة (طلب المستخدم 2026-12-08) */
  const tl = document.getElementById('tools');
  if (tl && !document.getElementById('favTog')) {
    const tg = document.createElement('button'); tg.id = 'favTog'; tg.textContent = '⭐'; tg.title = 'شريط الأدوات المفضلة: إظهار/إخفاء';
    const syncTg = () => tg.classList.toggle('on', !off && favs.length);
    tg.onclick = () => { off = !off; store.set('favHide', off ? 1 : 0); if (!off && !favs.length) { favs = ['trend', 'hline', 'fib', 'rect']; store.set('favs', favs); } render(); syncTg(); };
    tl.appendChild(tg); syncTg();
    window._favTgSync = syncTg;
  }
  render();
})();

/* v143/v144: شريط أدوات الرسم العائم زي تطبيق تريدنج فيو بالظبط (طلب المستخدم 2026-12-30).
   v144: المغناطيس بقى 3 حالات (ضعيف / قوي / ملغي) وبيتحفظ الاختيار.
   v145: المغناطيس اتشال من الشريط العائم (مكانه البار الجانبي بس)، والشريط نفسه بقى يتسحب بالصباع وبيتحفظ مكانه.
   شريط واحد فوق الشارت: خط اتجاه · فرشاة · مغناطيس · خط أفقي · شعاع · قناة موازية · شعاع أفقي · مستطيل · ⋯
   نفس ترتيب أيقونات تريدنج فيو في اللقطة اللي بعتها، والمغناطيس مفتاح جوه الشريط نفسه. */
/* v150: زر إظهار/إخفاء للشريط في القائمة الجانبية (نفس مكان ⭐)، وسحب الشريط من أي حتة فيه — مش من المقبض بس. */
/* v146: دفاعي — لو أي اعتمادية (TOOLS / SVG / setTool / Pane / S / store) لسه مجتش،
   بنستنى load وبعدها نعيد المحاولة، وأي سطر بيفشل ما يوقفش باقي الشريط. */
(function () {
  function deps() {
    try {
      return typeof TOOLS !== 'undefined' && typeof SVG !== 'undefined' && typeof Pane !== 'undefined'
        && typeof S !== 'undefined' && typeof store !== 'undefined' && typeof setTool === 'function';
    } catch (e) { return false; }
  }
  function boot() {
    try {
      if (document.getElementById('tvbar')) return true;
      if (!deps()) return false;
      init();
      return !!document.getElementById('tvbar');
    } catch (e) {
      try { console.warn('tvbar: تعذر التهيئة', e && e.message); } catch (_) {}
      return false;
    }
  }
  if (boot()) return;
  window.addEventListener('load', () => {
    if (boot()) return;
    [150, 500, 1200, 2500, 5000, 9000].forEach((t) => setTimeout(boot, t));
  });
  function init() {
  const IC = {
    trend: '<path d="M4.6 17.6L18.6 7.2"/><circle cx="4.6" cy="17.6" r="2.3"/><circle cx="18.6" cy="7.2" r="2.3"/><path d="M8.6 20.4L11.8 18"/>',
    brush: '<path d="M4 17.2l3-5.4 2.9 2.6 3.2-6 3.4 3"/><circle cx="19.4" cy="9.6" r="2"/>',
    hline: '<circle cx="5" cy="12" r="2.3"/><path d="M7.4 12H21"/>',
    ray: '<circle cx="4.6" cy="17.4" r="2.3"/><path d="M6.6 16L19.6 5.6"/><rect x="13.4" y="15" width="6.4" height="5.2" rx="1.8"/>',
    channel: '<path d="M3 8.6h18M3 12.6h18M3 16.6h18"/><circle cx="4" cy="19.8" r="2.1"/>',
    hray: '<circle cx="4.6" cy="12" r="2.3"/><path d="M7 12h13.6"/><path d="M17.4 9.2L20.6 12l-3.2 2.8"/>',
    rect: '<rect x="4.8" y="6.4" width="14.4" height="11.2" rx="1.6"/><circle cx="4.8" cy="6.4" r="2.1"/><circle cx="19.2" cy="6.4" r="2.1"/><circle cx="4.8" cy="17.6" r="2.1"/><circle cx="19.2" cy="17.6" r="2.1"/>',
    magnet: '<path d="M6.6 4.4v7.2a5.4 5.4 0 0010.8 0V4.4"/><path d="M6.6 4.4h3.6v7.2a1.8 1.8 0 003.6 0V4.4h3.6"/>',
    more: '<circle cx="6" cy="7" r="1.5"/><circle cx="12" cy="7" r="1.5"/><circle cx="18" cy="7" r="1.5"/><circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/><circle cx="6" cy="17" r="1.5"/><circle cx="12" cy="17" r="1.5"/><circle cx="18" cy="17" r="1.5"/>',
  };
  const bar = document.createElement('div');
  bar.id = 'tvbar'; bar.dir = 'ltr'; bar.hidden = true;
  /* ترتيب الأيقونات زي تريدنج فيو: أول ٨ أدوات + ⋯ */
  /* v150: الفرشاة الحرة اتشالت من الشريط العائم بطلب المستخدم — لسه موجودة في قسم «خطوط» في القائمة الجانبية وفي ⋯ كل الأدوات. */
  const BTNS = [['trend', 'خط اتجاه'], ['hline', 'خط أفقي'], ['ray', 'شعاع'], ['channel', 'قناة موازية'], ['hray', 'شعاع أفقي'], ['rect', 'مستطيل'], ['__more', 'كل الأدوات']];
  const gripHTML = '<span class="tvb-grip" title="اسحب الشريط لأي مكان" aria-label="مقبض سحب الشريط">⠿</span>';
  bar.innerHTML = gripHTML + BTNS.map(([k, t]) => `<button class="tvb" type="button" ${k[0] === '_' ? `id="tv${k.slice(2)}"` : `data-tool="${k}"`} title="${t}" aria-label="${t}"><svg viewBox="0 0 24 24">${IC[k[0] === '_' ? (k === '__mag' ? 'magnet' : 'more') : k]}</svg></button>`).join('');
  document.body.appendChild(bar);
  ['pointerdown', 'touchstart', 'click', 'dblclick'].forEach((ev) => bar.addEventListener(ev, (e) => e.stopPropagation()));

  /* v145: المغناطيس بقى في البار الجانبي بس (#sbMag). اتشال من هنا خالص كمان عشان خطأ
     «magMode is not defined» اللي ظهر على الحي لما tvbar.js اشتغل قبل app.js. */

  /* ---- اختيار الأداة ---- */
  /* v152: دالة واحدة للاختيار، بينداء من click ومن ضغطة اللمس (شوف dragInit) */
  function pickTool(t) {
    const p = S.act; if (p && p.rp && p.rp.state === 'pick') return;
    if (S.tool === t) { setTool('select'); } else { setTool(t); }
    paint();
  }
  bar.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.tvb[data-tool]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    pickTool(b.dataset.tool);
  });
  function paint() {
    bar.querySelectorAll('.tvb[data-tool]').forEach((b) => b.classList.toggle('on', S.tool === b.dataset.tool));
  }
  try { const _st = window.setTool; if (typeof _st === 'function') window.setTool = function () { const r = _st.apply(this, arguments); try { paint(); } catch (e) {} return r; }; } catch (e) {}

  /* ---- ⋯ كل الأدوات ---- */
  const more = document.createElement('div'); more.id = 'tvmorePanel'; more.hidden = true; more.dir = 'rtl';
  document.body.appendChild(more);
  const T = Object.fromEntries(TOOLS);
  more.innerHTML = '<div class="tvm-h">كل أدوات الرسم</div><div class="tvm-g"></div>';
  const grid = more.querySelector('.tvm-g');
  TOOLS.forEach(([k, t]) => {
    if (k === 'select') return;
    const b = document.createElement('button'); b.type = 'button'; b.dataset.tool = k;
    b.innerHTML = `<svg viewBox="0 0 24 24">${SVG[k] || ''}</svg><i>${t}</i>`;
    b.onclick = () => { more.hidden = true; setTool(k); paint(); };
    grid.appendChild(b);
  });
  const extra = document.createElement('div'); extra.className = 'tvm-x';
  extra.innerHTML = '<button type="button" id="tvmFav">شريط المفضلة</button><button type="button" id="tvmUndo">↶ تراجع</button><button type="button" id="tvmDel">🗑 حذف المحدد</button>';
  more.appendChild(extra);
  ['pointerdown', 'touchstart', 'click'].forEach((ev) => more.addEventListener(ev, (e) => e.stopPropagation()));
  more.querySelector('#tvmUndo').onclick = () => { more.hidden = true; S.act && S.act.undoRedo(-1); };
  more.querySelector('#tvmDel').onclick = () => { more.hidden = true; S.act && S.act.delSel(); };
  more.querySelector('#tvmFav').onclick = () => { more.hidden = true; const tg = document.getElementById('favTog'); if (tg) tg.click(); else toast('شريط المفضلة مش متاح'); };
  function toggleMore() {
    if (!more.hidden) { more.hidden = true; return; }
    const r = bar.getBoundingClientRect();
    more.hidden = false;
    const h = more.offsetHeight || 300, w = more.offsetWidth || 300;
    more.style.left = Math.max(6, Math.min(window.innerWidth - w - 6, r.right - w)) + 'px';
    more.style.top = (r.bottom + 6 + h > window.innerHeight - 60 ? Math.max(60, r.top - h - 6) : r.bottom + 6) + 'px';
  }
  bar.querySelector('#tvmore').onclick = (e) => { e.preventDefault(); e.stopPropagation(); toggleMore(); };
  /* v152: الضغط على زر ⋯ نفسه بيتساب لمعالجه (يفتح/يقفل) — قبل كده كان بيتقفل هنا وبعدين يتفتح تاني فما كانش بيقفل أبدًا */
  document.addEventListener('click', (e) => { if (!more.hidden && !more.contains(e.target) && !e.target.closest('#tvmorePanel') && !(e.target.closest && e.target.closest('#tvmore'))) more.hidden = true; }, true);

  /* ---- المكان: فوق الشارت في البانل النشط + سحب حر (v145) ---- */
  let tpos = store.get('tvbarPos', null);
  if (tpos && !(isFinite(tpos.x) && isFinite(tpos.y))) tpos = null;
  /* v150: حالة الإظهار/الإخفاء بتتحفظ (زي شريط المفضلة) */
  let off = !!store.get('tvbarHide', 0);
  function clampPos(wrap) {
    if (!tpos) return;
    const W = wrap.clientWidth || 0, H = wrap.clientHeight || 0;
    const bw = bar.offsetWidth || 240, bh = bar.offsetHeight || 38;
    tpos = { x: Math.max(2, Math.min(tpos.x, Math.max(2, W - bw - 2))), y: Math.max(2, Math.min(tpos.y, Math.max(2, H - bh - 2))) };
  }
  function place() {
    const p = S && S.act; const wrap = p && p.el && p.el.querySelector('.wrap');
    if (!wrap) { bar.hidden = true; return; }
    if (bar.parentNode !== wrap) wrap.appendChild(bar);
    if (off) { bar.hidden = true; return; }
    const W = wrap.clientWidth || 0;
    if (W < 160) { bar.hidden = true; return; }
    bar.hidden = false;
    if (tpos) { clampPos(wrap); bar.style.left = tpos.x + 'px'; bar.style.top = tpos.y + 'px'; bar.style.right = 'auto'; }
    else { bar.style.left = ''; bar.style.top = ''; bar.style.right = ''; }
  }
  /* v150: سحب الشريط من أي حتة فيه (الأزرار والفراغ والمقبض).
     لو الحركة أقل من ٦ بكسل تبقى ضغطة عادية (اختيار أداة)، ولو أكتر تبقى سحب وبنلغي الضغطة اللي بعدها. */
  (function dragInit() {
    let dg = null, sup = false;
    bar.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const wrap = bar.parentNode; if (!wrap) return;
      const wr = wrap.getBoundingClientRect(), r = bar.getBoundingClientRect();
      dg = { dx: e.clientX - r.left, dy: e.clientY - r.top, wr, id: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, btn: (e.target.closest && e.target.closest('.tvb')) || null };
      /* v152: مفيش setPointerCapture هنا — الـcapture بيخلي هدف الـclick هو الشريط مش الزرار،
         فكل أزرار الشريط بتموت (الباج اللي الفحص لقاه). الـcapture بقى في أول حركة بعد العتبة. */
    }, true);
    bar.addEventListener('pointermove', (e) => {
      if (!dg || e.pointerId !== dg.id) return;
      if (!dg.moved && Math.hypot(e.clientX - dg.sx, e.clientY - dg.sy) < 10) return;
      if (!dg.moved) { dg.moved = true; bar.classList.add('dragging'); try { bar.setPointerCapture(dg.id); } catch (er) {} }
      const wrap = bar.parentNode; if (!wrap) return;
      const x = e.clientX - dg.wr.left - dg.dx, y = e.clientY - dg.wr.top - dg.dy;
      tpos = { x, y }; clampPos(wrap);
      bar.style.left = tpos.x + 'px'; bar.style.top = tpos.y + 'px'; bar.style.right = 'auto';
      e.preventDefault(); e.stopPropagation();
    }, true);
    const end = (e) => {
      if (!dg) return;
      bar.classList.remove('dragging');
      const moved = dg.moved, btn = dg.btn;
      if (moved) { try { store.set('tvbarPos', tpos); } catch (er) {} }
      dg = null;
      try { e.stopPropagation(); } catch (er) {}
      /* v152: بنعتمد على click العادي للضغطة (بقى سليم بعد ما شيلنا الـcapture من pointerdown).
         لو الحركة عدّت العتبة يبقى سحب — وبنلغي الـclick اللي بييجي بعده. */
      if (moved) { sup = true; setTimeout(() => { sup = false; }, 150); }
    };
    bar.addEventListener('pointerup', end, true);
    bar.addEventListener('pointercancel', end, true);
    /* بعد سحب حقيقي بنلغي ضغطة الزرار اللي بتيجي بعده (مش عايزين السحب يختار أداة) */
    bar.addEventListener('click', (e) => { if (sup) { sup = false; e.preventDefault(); e.stopPropagation(); } }, true);
  })();
  try {
    const _act = Pane.prototype.setActive;
    Pane.prototype.setActive = function () { const r = _act.apply(this, arguments); try { place(); } catch (e) {} return r; };
    const _render = Pane.prototype.render;
    Pane.prototype.render = function () { const r = _render.apply(this, arguments); try { if (!bar.hidden) place(); } catch (e) {} return r; };
  } catch (e) { /* v146: باتشات الـrender ما توقفش الشريط */ }
  window.addEventListener('resize', () => setTimeout(place, 60));
  window.addEventListener('orientationchange', () => setTimeout(place, 200));
  [200, 900, 2200].forEach((t) => setTimeout(place, t));

  /* ---- v150: زر الإظهار/الإخفاء في القائمة الجانبية (زي #favTog بتاع المفضلة) ---- */
  function syncTog() {
    const tg = document.getElementById('tvTog'); if (!tg) return;
    tg.classList.toggle('on', !off);
    tg.title = off ? 'شريط أدوات الرسم مخفي — دوس لإظهاره' : 'شريط أدوات الرسم ظاهر — دوس لإخفائه';
    tg.setAttribute('aria-pressed', off ? 'false' : 'true');
  }
  function setOff(v, quiet) {
    off = !!v; try { store.set('tvbarHide', off ? 1 : 0); } catch (e) {}
    if (off) { try { more.hidden = true; } catch (e) {} bar.classList.remove('dragging'); }
    place(); syncTog();
    if (!quiet) toast(off ? 'شريط الأدوات اتخفي — ترجّعه من الزر اللي تحت ⭐ في القائمة الجانبية' : 'شريط الأدوات رجع');
  }
  window._tvTogSync = syncTog;
  window._tvSetOff = setOff;
  {
    const tl = document.getElementById('tools');
    if (tl && !document.getElementById('tvTog')) {
      const tg = document.createElement('button'); tg.id = 'tvTog'; tg.type = 'button';
      tg.innerHTML = '<svg viewBox="0 0 24 24"><rect x="2.8" y="7.6" width="18.4" height="8.8" rx="2.6"/><circle cx="7.6" cy="12" r="1.05"/><circle cx="12" cy="12" r="1.05"/><circle cx="16.4" cy="12" r="1.05"/></svg>';
      tg.onclick = (e) => { e.preventDefault(); e.stopPropagation(); setOff(!off); };
      tl.appendChild(tg);
      syncTog();
      /* v152: مكانه تحت ⭐ بالظبط — ⭐ بتتحط بعدنا، فبنرتب نفسنا بعدها كل ما القائمة تتغير */
      const placeTog = () => {
        const n = document.getElementById('tools'); if (!n) return;
        const me = document.getElementById('tvTog'); if (!me || me.parentNode !== n) return;
        const fv = document.getElementById('favTog');
        if (fv && fv.parentNode === n) { if (fv.nextSibling !== me) n.insertBefore(me, fv.nextSibling); }
        else if (me !== n.lastElementChild) n.appendChild(me);
      };
      [0, 150, 500, 1200, 2500].forEach((t) => setTimeout(placeTog, t));
      try { new MutationObserver(() => placeTog()).observe(tl, { childList: true }); } catch (e) {}
    }
  }
  place(); paint();
  }
})();

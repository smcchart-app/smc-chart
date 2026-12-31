/* شريط إعدادات عائم للرسمة المحددة بشكل تريدنج فيو (v51 — طلب المستخدم 2026-12-08).
   بيظهر فوق الرسمة المحددة فيه الأساسيات بس: ⋯ كل الإعدادات، 🗑 حذف، ∠/⬍ تسوية (ترند/شعاع/سهم)،
   نمط الخط، السمك، T لون النص (نصوص)، ✎ لون القلم، مد الخط (ترند/شعاع)، ✥ تحريك (لمس)، ✓ تم.
   وحدة منفصلة: بتحل محل شريط التلميح القديم في وضع التحديد بس، وكل الإعدادات التفصيلية لسه في ⚙ (openDrawOpts). */
(function () {
  const bar = document.createElement('div'); bar.id = 'dbar'; bar.hidden = true;
  const _updateHint = updateHint;
  const canStraight = (t) => ['trend', 'ray', 'arrow'].includes(t);
  const canExt = (t) => ['trend', 'ray'].includes(t);
  ['pointerdown', 'touchstart', 'click', 'dblclick'].forEach((ev) => bar.addEventListener(ev, (e) => e.stopPropagation()));
  /* v157: التسوية بتتنفذ على pointerdown/touchstart مباشرة — اللمس على الموبايل كان بيضيع
     لأن الشريط بيتبني من جديد بين touchstart والـclick فالمتصفح مابيوصّلش الحدث للزرار الجديد */
  (function alignTouch() {
    let last = 0;
    const fire = (e) => {
      const t = e.target && e.target.closest ? e.target.closest('#dbAng') : null;
      if (!t) return;
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      const now = Date.now(); if (now - last < 500) return; last = now;
      if (typeof window.__smcAlign === 'function') window.__smcAlign('auto');
    };
    bar.addEventListener('pointerdown', fire, true);
    bar.addEventListener('touchstart', fire, {capture: true, passive: false});
  })();

  let dpos = store.get('dbarPos', null); if (dpos && !(isFinite(dpos.x) && isFinite(dpos.y))) dpos = null;
  function build(p) {
    const d = p.sel; if (!d) return; const T = d.type, tch = matchMedia('(pointer:coarse)').matches;
    const ds = d.ds == null ? (d.dash ? 1 : 0) : d.ds, w = d.w == null ? 1.5 : d.w;
    const col = toHex(d.color || '#2962ff');
    /* v144: ترتيب تريدنج فيو بالظبط: ⋯ · حذف · تعديل الزاوية · السُمك · لون النص · لون الخط · نسخ · تمديد/شعاع · مقبض سحب */
    const tc = toHex(d.tc || d.color);
    const ext = canExt(T) ? (d.exr !== false && d.exr !== undefined ? !!d.exr : !!d.exr) : !!d.exl;
    let h = '<span class="dbh" id="dbH" title="اسحب الشريط لأي مكان">⠿</span>';
    h += '<button class="db" id="dbSet" title="كل الإعدادات (قفل · ترتيب · شفافية · تعديل الزاوية)">⋯</button>';
    h += '<button class="db" id="dbDel" title="حذف" style="color:#ff9e9c">🗑</button>';
    /* v173: ∠ بقت زرار التسوية (طلب المستخدم) — تعديل الزاوية بالسحب اتنقل لـ ⋯ */
    if (['trend', 'ray', 'arrow', 'channel', 'fork', 'fib', 'fibext', 'pos'].includes(T)) h += '<button class="db" id="dbAng" title="تسوية الخط: مايل أفقي → أفقي · مايل رأسي → رأسي (النقطة الأولى ثابتة)">∠</button>';
    if (T !== 'text') h += `<button class="db dbw" id="dbW" title="سُمك الخط">${(+w).toString().replace(/\.0$/, '')}px</button>`;
    h += `<label class="db dbc" title="لون النص" style="border-bottom:3px solid ${tc}">T<input type="color" id="dbTc" value="${tc}"></label>`;
    h += `<label class="db dbc" title="لون الخط" style="border-bottom:3px solid ${col}">✎<input type="color" id="dbCc" value="${col}"></label>`;
    h += '<button class="db" id="dbDup" title="نسخ الرسمة">⧉</button>';
    /* v170: أسهم التمديد (⇥) اتشالت من الشريط العائم بطلب المستخدم — التمديد لسه في ⋯ الإعدادات */
    if (false) h += '';
    if (['trend', 'ray', 'arrow', 'channel', 'fork', 'fib', 'fibext', 'pos'].includes(T)) {
      /* v149: رجّعنا زرارَي التسوية — النقطة الأولى (بداية الرسم) هي الثابتة */

    }
    h += `<button class="db ${p.moveMode ? 'on' : ''}" id="dbGrip" title="مقبض سحب — اسحب الرسمة كلها">✥</button>`;
    bar.innerHTML = h; bar._d = d;
    const g = (id) => bar.querySelector('#' + id), upd = () => { p.saveDr(); p.sig = null; };
    g('dbSet').onclick = () => openDrawOpts(p);
    g('dbDel').onclick = () => p.delSel();
    const ang = g('dbAng');
    if (ang) ang.onclick = (e) => { if (e) { e.preventDefault(); e.stopPropagation(); } if (typeof window.__smcAlign === 'function') window.__smcAlign('auto'); };
    const wB = g('dbW');
    if (wB) wB.onclick = () => {
      const WS = [1, 1.5, 2, 3, 4, 6], cur = d.w == null ? 1.5 : d.w;
      let i = WS.findIndex((x) => x > cur + 0.001); if (i < 0) i = 0;
      d.w = WS[i]; wB.textContent = (+d.w).toString().replace(/\.0$/, '') + 'px'; upd();
    };
    const tcc = g('dbTc');
    if (tcc) tcc.oninput = () => { d.tc = tcc.value; tcc.parentNode.style.borderBottomColor = tcc.value; upd(); };
    const cc = g('dbCc');
    if (cc) cc.oninput = () => { d.color = cc.value; cc.parentNode.style.borderBottomColor = cc.value; const c2 = $('#colorIn'); if (c2) c2.value = cc.value; upd(); };
    const dupB = g('dbDup');
    if (dupB) dupB.onclick = () => {
      const c = JSON.parse(JSON.stringify(d));
      c.id = 'd' + Math.random().toString(36).slice(2, 9);
      const rng = (p.data && p.data.length > 20) ? Math.abs(p.data[p.data.length - 1].high - p.data[0].low) : 0;
      const off = rng ? rng * 0.004 : 0;
      c.pts = (c.pts || []).map((q) => ({ t: q.t, p: q.p + off }));
      if (c.pts[0] && c.pts[0].t) { const dt = p.data && p.data.length > 2 ? Math.abs(p.data[p.data.length - 1].t - p.data[p.data.length - 2].t) : 0; c.pts = c.pts.map((q) => ({ t: q.t + dt * 3, p: q.p })); }
      p.drawings.push(c); p.saveDr(); p.sel = c; p.sig = null; syncSel(); build(p); place(p); toast('اتنسخت');
    };
    const extB = g('dbExt');
    if (extB) extB.onclick = () => {
      if (['trend', 'ray'].includes(T)) { d.exr = !(d.exr !== false); if (d.exr === false) d.exl = d.exl; }
      else if (T === 'hline' || T === 'hray' || T === 'rect') { d.exl = !d.exl; d.exr = d.exl; }
      extB.classList.toggle('on', ['trend', 'ray'].includes(T) ? d.exr !== false : !!d.exl);
      upd(); toast('التمديد: ' + ((['trend', 'ray'].includes(T) ? d.exr !== false : !!d.exl) ? 'شغال' : 'مقفول'));
    };
    const grip = g('dbGrip');
    if (grip) grip.onclick = () => { p.moveMode = !p.moveMode; grip.classList.toggle('on', p.moveMode); toast(p.moveMode ? 'مقبض السحب: اسحب الرسمة كلها' : 'المقبض اتقفل'); };
  }

  /* v168: على الموبايل لوحة المراقبة ثابتة (fixed) وبتمسك اللمس فوق الشريط —
     فبنرفع الشريط فوقها، وبنخفيه لو اللوحة مفتوحة فعلاً */
  function sideOpenMobile() {
    try {
      const side = document.getElementById('side');
      if (!side) return false;
      const cs = getComputedStyle(side);
      if (cs.position !== 'fixed') return false;
      if (side.classList.contains('hide')) return false;
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
      const r = side.getBoundingClientRect();
      return r.width > 4 && r.height > 4;
    } catch (e) { return false; }
  }
  function place(p) {
    if (bar.hidden || !p || !p.sel) return;
    if (sideOpenMobile()) { bar.style.display = 'none'; return; }
    bar.style.display = '';
    if (bar._d !== p.sel) build(p);
    const wrap = p.el.querySelector('.wrap'); if (!wrap) return;
    if (bar.parentNode !== wrap) wrap.appendChild(bar);
    const P = p.scr(p.sel).filter((q) => q.x != null && q.y != null);
    const W = wrap.clientWidth, bw = bar.offsetWidth || 280, bh = bar.offsetHeight || 40; bar.style.maxWidth = Math.max(120, W - 8) + 'px';
    let x, y;
    if (dpos) { x = Math.max(4, Math.min(dpos.x, W - bw - 4)); y = Math.max(4, Math.min(dpos.y, wrap.clientHeight - bh - 4)); if (Math.abs(x - dpos.x) > 1 || Math.abs(y - dpos.y) > 1) { dpos = { x, y }; store.set('dbarPos', dpos); } }
    else if (!P.length) { x = (W - bw) / 2; y = 6; }
    else {
      const xs = P.map((q) => q.x), ys = P.map((q) => q.y);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, top = Math.min(...ys), bot = Math.max(...ys);
      x = Math.max(4, Math.min(cx - bw / 2, W - bw - 4));
      y = top - bh - 12; if (y < 4) y = bot + 12; y = Math.max(4, Math.min(y, wrap.clientHeight - bh - 4));
    }
    bar.style.left = x + 'px'; bar.style.top = y + 'px';
  }

  /* v150: سحب شريط الرسمة نفسها من المقبض ⠿ — مكانه بيتحفظ (dbarPos) زي باقي الأشرطة العائمة */
  (function barDrag() {
    let dd = null;
    bar.addEventListener('pointerdown', (e) => {
      const hd = e.target.closest && e.target.closest('#dbH'); if (!hd) return;
      const wrap = bar.parentNode; if (!wrap) return;
      const wr = wrap.getBoundingClientRect(), r = bar.getBoundingClientRect();
      dd = { dx: e.clientX - r.left, dy: e.clientY - r.top, wr };
      try { hd.setPointerCapture(e.pointerId); } catch (er) {}
      bar.classList.add('dragging');
      e.preventDefault(); e.stopPropagation();
      const mv = (m) => {
        if (!dd) return;
        const W = wrap.clientWidth, bw = bar.offsetWidth || 280, bh = bar.offsetHeight || 40;
        const x = m.clientX - dd.wr.left - dd.dx, y = m.clientY - dd.wr.top - dd.dy;
        dpos = { x: Math.max(4, Math.min(x, W - bw - 4)), y: Math.max(4, Math.min(y, wrap.clientHeight - bh - 4)) };
        bar.style.left = dpos.x + 'px'; bar.style.top = dpos.y + 'px';
        m.preventDefault(); m.stopPropagation();
      };
      const up = () => {
        if (!dd) return;
        dd = null; bar.classList.remove('dragging');
        try { if (dpos) store.set('dbarPos', dpos); } catch (er) {}
        hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up); hd.removeEventListener('pointercancel', up);
      };
      hd.addEventListener('pointermove', mv); hd.addEventListener('pointerup', up); hd.addEventListener('pointercancel', up);
    }, true);
  })();

  updateHint = function () {
    const p = S.act, h = document.getElementById('hint');
    if (p && p.sel && S.tool === 'select' && !(p.rp && p.rp.state === 'pick')) {
      if (h) h.hidden = true;
      const wrap = p.el.querySelector('.wrap'); if (wrap && bar.parentNode !== wrap) wrap.appendChild(bar);
      build(p); bar.hidden = false; place(p);
    } else { bar.hidden = true; _updateHint.apply(null, arguments); }
  };
  const _render = Pane.prototype.render;
  Pane.prototype.render = function () { const r = _render.apply(this, arguments); try { if (!bar.hidden && this === S.act) place(this); } catch (e) {} return r; };
})();

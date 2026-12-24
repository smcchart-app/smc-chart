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

  let dpos = store.get('dbarPos', null); if (dpos && !(isFinite(dpos.x) && isFinite(dpos.y))) dpos = null;
  function build(p) {
    const d = p.sel; if (!d) return; const T = d.type, tch = matchMedia('(pointer:coarse)').matches;
    const ds = d.ds == null ? (d.dash ? 1 : 0) : d.ds, w = d.w == null ? 1.5 : d.w;
    const col = toHex(d.color || '#2962ff');
    let h = '<span class="db dbh" id="dbHd" title="اسحب لتحريك الشريط (ضغطتين = رجوع للوضع التلقائي)">⠿</span><button class="db" id="dbSet" title="كل الإعدادات">⋯</button><button class="db" id="dbDel" title="حذف" style="color:#ff9e9c">🗑</button>';
    if (canStraight(T)) h += '<button class="db" id="dbHz" title="تسوية أفقية: النقطة الأولى تفضل مكانها والتانية تتحرك لنفس سعرها">∠</button><button class="db" id="dbVt" title="تسوية رأسية: النقطة الأولى تفضل مكانها والتانية تتحرك لنفس وقتها">⬍</button>';
    if (T !== 'text') h += `<button class="db" id="dbDs" title="نمط الخط">${['—', '– –', '⋯'][ds] || '—'}</button><button class="db dbw" id="dbW" title="سمك الخط">${w}px</button>`;
    h += `<label class="db dbc" title="${T === 'text' ? 'لون النص' : 'لون القلم'}" style="border-bottom:3px solid ${col}">${T === 'text' ? 'T' : '✎'}<input type="color" id="dbCc" value="${col}"></label>`;
    if (canExt(T)) { const st = d.exl && d.exr ? '⇤⇥' : d.exl ? '⇤' : (d.exr !== false ? '⇥' : '▭'); h += `<button class="db" id="dbEx" title="مد الخط">${st}</button>`; }
    /* v108: تحكم القناة المتوازية من الشريط — خط المنتصف والعرض */
    h += `<button class="db" id="dbTpl" title="قوالب الرسم">▤</button>`;
    if (T === 'channel') { h += `<button class="db ${d.mid === false ? '' : 'on'}" id="dbMid" title="خط المنتصف المتقطع (اضغط للإظهار/الإخفاء)">◍</button><button class="db dbw" id="dbWm" title="عرض القناة أقل">−</button><button class="db dbw" id="dbWp" title="عرض القناة أكتر">+</button>`; }
    /* v108: النص — تعديل النص وموضعه، وأي رسمة ليها عنوان */
    if (T === 'text') { const POSN = { inside: 'داخل', above: 'فوق', below: 'تحت', right: 'يمين', left: 'شمال' }; h += `<button class="db" id="dbTxt" title="تعديل النص">✎</button><button class="db dbw" id="dbFsM" title="حجم النص أصغر">A−</button><button class="db dbw" id="dbFs" title="حجم النص (اضغط للإعدادات)">${d.fs == null ? 13 : d.fs}px</button><button class="db dbw" id="dbFsP" title="حجم النص أكبر">A+</button><button class="db dbw" id="dbPos" title="موضع الكتابة (اضغط للتغيير)">${POSN[d.tpos || 'inside'] || 'داخل'}</button>`; }
    else { h += `<button class="db" id="dbLb" title="${d.label ? 'تعديل العنوان: ' + d.label : 'إضافة عنوان على الرسمة'}">T</button>`; }
    if (tch) h += `<button class="db ${p.moveMode ? 'on' : ''}" id="dbMv" title="وضع التحريك: اسحب في أي مكان والرسمة بتتحرك">✥</button>`;
    h += '<button class="db" id="dbOk" title="تم">✓</button>';
    bar.innerHTML = h; bar._d = d;
    const g = (id) => bar.querySelector('#' + id), upd = () => { p.saveDr(); p.sig = null; };
    g('dbSet').onclick = () => openDrawOpts(p);
    g('dbDel').onclick = () => p.delSel();
    g('dbOk').onclick = () => { p.sel = null; p.moveMode = false; p.sig = null; syncSel(); };
    const hd = g('dbHd'); if (hd) {
      hd.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); const wrap = bar.parentNode, wr = wrap.getBoundingClientRect(), r = bar.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; try { hd.setPointerCapture(e.pointerId); } catch (er) {}
        hd.onpointermove = (m) => { dpos = { x: m.clientX - wr.left - dx, y: m.clientY - wr.top - dy }; place(p); };
        hd.onpointerup = hd.onpointercancel = () => { hd.onpointermove = hd.onpointerup = hd.onpointercancel = null; if (dpos) store.set('dbarPos', dpos); }; };
      hd.ondblclick = () => { dpos = null; store.set('dbarPos', null); place(p); };
    }
    const hz = g('dbHz'), vt = g('dbVt');
    if (hz) hz.onclick = () => { if (window.__smcAlign) { window.__smcAlign('h'); return; } const a = d.pts; if (a.length >= 2 && !d.locked) { a[1].p = a[0].p; upd(); toast('نقطة البداية ثابتة — نقطة النهاية اتحركت'); } };
    if (vt) vt.onclick = () => { if (window.__smcAlign) { window.__smcAlign('v'); return; } const a = d.pts; if (a.length >= 2 && !d.locked) { a[1].t = a[0].t; upd(); toast('نقطة البداية ثابتة — نقطة النهاية اتحركت'); } };
    const dsB = g('dbDs'); if (dsB) dsB.onclick = () => { const cur = d.ds == null ? (d.dash ? 1 : 0) : d.ds; d.ds = (cur + 1) % 3; delete d.dash; dsB.textContent = ['—', '– –', '⋯'][d.ds]; upd(); };
    const wB = g('dbW'); if (wB) wB.onclick = () => { const WS = [1, 1.5, 2, 3, 4, 6], cur = d.w == null ? 1.5 : d.w; const i = WS.findIndex((x) => x >= cur); d.w = WS[(i + 1) % WS.length]; wB.textContent = d.w + 'px'; upd(); };
    const cc = g('dbCc'); if (cc) cc.oninput = () => { d.color = cc.value; cc.parentNode.style.borderBottomColor = cc.value; const c2 = $('#colorIn'); if (c2) c2.value = cc.value; upd(); };
    /* v108 */
    const tpB = g('dbTpl'); if (tpB) tpB.onclick = () => { if (window.DRTPL) window.DRTPL.popup(tpB, p); };
    const midB = g('dbMid'); if (midB) midB.onclick = () => { d.mid = d.mid === false ? true : false; upd(); build(p); place(p); };
    const wm = g('dbWm'); if (wm) wm.onclick = () => { const w = p.chanW ? p.chanW(d) : (d.cw || 0); d.cw = w * 0.8; upd(); };
    const wp = g('dbWp'); if (wp) wp.onclick = () => { const w = p.chanW ? p.chanW(d) : (d.cw || 0); d.cw = w * 1.25; upd(); };
    const tx = g('dbTxt'); if (tx) tx.onclick = () => { if (window.DTXT) window.DTXT.edit(p, d); };
    const FS = [1, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 56, 72];
    const stepFs = (dir) => { const cur = d.fs == null ? 13 : d.fs; let i = FS.findIndex((x) => x >= cur); if (i < 0) i = FS.length - 1; i = Math.max(0, Math.min(FS.length - 1, i + dir)); d.fs = FS[i]; if (typeof S !== 'undefined' && S.drD) { S.drD.fs = d.fs; try { saveDrD(); } catch (e) {} } upd(); build(p); place(p); };
    const fm = g('dbFsM'); if (fm) fm.onclick = () => stepFs(-1);
    const fp = g('dbFsP'); if (fp) fp.onclick = () => stepFs(1);
    const fsB = g('dbFs'); if (fsB) fsB.onclick = () => openDrawOpts(p);
    const posB = g('dbPos'); if (posB) posB.onclick = () => { const L = ['inside', 'above', 'below', 'right', 'left']; const i = L.indexOf(d.tpos || 'inside'); d.tpos = L[(i + 1) % L.length]; if (typeof S !== 'undefined' && S.drD) { S.drD.tpos = d.tpos; try { saveDrD(); } catch (e) {} } upd(); build(p); place(p); };
    const lbB = g('dbLb'); if (lbB) lbB.onclick = () => { if (window.DTXT) window.DTXT.editLabel(p, d); };
    const ex = g('dbEx'); if (ex) ex.onclick = () => { const r = d.exr !== false, l = !!d.exl; if (r && !l) { d.exl = true; d.exr = true; ex.textContent = '⇤⇥'; } else if (r && l) { d.exl = true; d.exr = false; ex.textContent = '⇤'; } else if (!r && l) { d.exl = false; d.exr = false; ex.textContent = '▭'; } else { d.exl = false; d.exr = true; ex.textContent = '⇥'; } upd(); };
    const mv = g('dbMv'); if (mv) mv.onclick = () => { p.moveMode = !p.moveMode; mv.classList.toggle('on', p.moveMode); };
  }

  function place(p) {
    if (bar.hidden || !p || !p.sel) return;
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

/* v76 — «تحليل منطقة»: المستخدم يسحب مستطيل على الشارت ويختار مدرسة (SMC / ICT / دعم ومقاومة / فيبوناتشي)،
   فالأداة ترسم المناطق ذات الصلة وتطلع شرح عربي + سيناريوهين (صاعد وهابط) بمستوى إبطال لكل واحد.
   كل الحساب بقواعد محلية على الشموع — مفيش أي إرسال لأي خدمة خارجية.
   موديول مستقل: مش بيلمس smc.js ولا «استراتيجيتي» ولا إعدادات محفوظة. */
(function () {
  'use strict';
  const ZA = { armed: null, busy: false, school: 'smc' };
  const SCHOOLS = { smc: 'SMC', ict: 'ICT', sr: 'دعم ومقاومة', fib: 'فيبوناتشي' };
  const COL = { ob: '#f7a600', fvg: '#ef5350', bos: '#9db9ff', liq: '#26a69a', sr: '#b388ff', fib: '#00bcd4', sel: '#8892a4' };

  function P(v) { try { return fmtP(v); } catch (e) { return String(Math.round(v * 100) / 100); } }
  function keyOf(sym) { return sym ? sym.k + ':' + sym.s : ''; }

  /* ---------- أدوات حساب ---------- */
  function swings(c, k) {
    const out = [];
    for (let i = k; i < c.length - k; i++) {
      let hi = true, lo = true;
      for (let j = i - k; j <= i + k; j++) { if (j === i) continue; if (c[j].high >= c[i].high) hi = false; if (c[j].low <= c[i].low) lo = false; }
      if (hi) out.push({ i, p: c[i].high, type: 'H' });
      if (lo) out.push({ i, p: c[i].low, type: 'L' });
    }
    return out;
  }
  function clusterLevels(sw, tol) {
    const lv = [];
    sw.forEach((s) => {
      const hit = lv.find((l) => Math.abs(l.p - s.p) <= tol);
      if (hit) { hit.n++; hit.p = (hit.p * (hit.n - 1) + s.p) / hit.n; hit.last = Math.max(hit.last, s.i); }
      else lv.push({ p: s.p, n: 1, last: s.i, type: s.type });
    });
    return lv.sort((a, b) => b.n - a.n);
  }

  /* ---------- المحرك ---------- */
  function analyse(pane, rect, school) {
    const c = pane.data || [];
    if (c.length < 30) return { error: 'الشارت لسه ما حمّلش شموع كفاية.' };
    const a = rect.pts[0], b = rect.pts[1];
    const t1 = Math.min(a.t, b.t), t2 = Math.max(a.t, b.t);
    const pHi = Math.max(a.p, b.p), pLo = Math.min(a.p, b.p);
    let i1 = c.findIndex((x) => x.time >= t1); if (i1 < 0) i1 = c.length - 1;
    let i2 = c.findIndex((x) => x.time > t2); i2 = i2 < 0 ? c.length - 1 : i2 - 1;
    if (i2 - i1 < 5) { i1 = Math.max(0, i1 - 5); i2 = Math.min(c.length - 1, i2 + 5); }
    const seg = c.slice(i1, i2 + 1);
    const lo = Math.min(pLo, ...seg.map((x) => x.low));
    const hi = Math.max(pHi, ...seg.map((x) => x.high));
    const last = c[c.length - 1].close;
    const res = { school, i1, i2, lo, hi, zones: [], levels: [], lines: [], notes: [] };

    const S = (typeof SMC !== 'undefined' && SMC.computeSMC) ? SMC.computeSMC(c) : null;
    const inRange = (idx) => idx >= i1 - 2 && idx <= i2 + 2;
    const overlaps = (top, bot) => bot <= hi && top >= lo;

    if (school === 'smc' || school === 'ict') {
      if (S) {
        S.obs.filter((o) => inRange(o.idx) && overlaps(o.top, o.bottom)).forEach((o) => res.zones.push({ kind: 'ob', dir: o.dir, top: o.top, bottom: o.bottom, idx: o.idx, label: (o.dir === 1 ? 'Order Block صاعد' : 'Order Block هابط') + (o.fresh ? ' (جديد)' : '') }));
        S.fvgs.filter((f) => inRange(f.idx) && overlaps(f.top, f.bottom)).forEach((f) => res.zones.push({ kind: 'fvg', dir: f.dir, top: f.top, bottom: f.bottom, idx: f.idx, label: (f.dir === 1 ? 'FVG صاعد' : 'FVG هابط') }));
        if (school === 'smc') {
          S.events.filter((e) => inRange(e.to)).slice(-4).forEach((e) => {
            res.lines.push({ kind: 'bos', p: e.price, idx: e.to, label: (e.kind || 'BOS') + (e.dir === 1 ? ' صاعد' : ' هابط') });
          });
          S.eqs.filter((q) => inRange(q.to)).slice(-4).forEach((q) => res.lines.push({ kind: 'liq', p: q.price, idx: q.to, label: q.type === 'EQH' ? 'قمم متساوية (سيولة فوق)' : 'قيعان متساوية (سيولة تحت)' }));
        } else {
          S.grabs.filter((g) => inRange(g.idx)).slice(-3).forEach((g) => res.lines.push({ kind: 'liq', p: g.price, idx: g.idx, label: 'سحب سيولة ' + (g.dir === 1 ? 'من قاع' : 'من قمة') }));
          S.eqs.filter((q) => inRange(q.to)).slice(-3).forEach((q) => res.lines.push({ kind: 'liq', p: q.price, idx: q.to, label: q.type === 'EQH' ? 'سيولة فوق قمم متساوية' : 'سيولة تحت قيعان متساوية' }));
        }
      }
    }
    if (school === 'sr' || school === 'smc' || school === 'ict') {
      const sw = swings(c, 2).filter((s) => inRange(s.i));
      const tol = (hi - lo) * 0.006 || 1e-9;
      const lv = clusterLevels(sw, tol).slice(0, school === 'sr' ? 6 : 3);
      lv.forEach((l) => res.levels.push({ kind: 'sr', p: l.p, n: l.n, label: (l.type === 'H' ? 'مقاومة' : 'دعم') + ' (' + l.n + ' لمسة)' }));
    }
    if (school === 'fib') {
      let hiI = i1, loI = i1;
      for (let i = i1; i <= i2; i++) { if (c[i].high > c[hiI].high) hiI = i; if (c[i].low < c[loI].low) loI = i; }
      const up = hiI > loI;
      const h = c[hiI].high, l = c[loI].low, d = h - l;
      [0.382, 0.5, 0.618, 0.786].forEach((r) => res.levels.push({ kind: 'fib', p: up ? h - d * r : l + d * r, r, label: 'فيب ' + (r * 100).toFixed(1) + '%' }));
      res.lines.push({ kind: 'fib', p: h, label: 'قمة الموجة' }); res.lines.push({ kind: 'fib', p: l, label: 'قاع الموجة' });
      res.fibDir = up ? 'up' : 'down';
    }
    res.last = last;
    return res;
  }

  /* ---------- الشرح والسيناريوهات ---------- */
  function narrate(r, pane) {
    const sym = pane.sym.s, tf = pane.tf.toUpperCase();
    const name = SCHOOLS[r.school];
    const f = (v) => P(v);
    const lines = [];
    lines.push(`<div class="za-h">تحليل منطقة · ${sym} · ${tf} · مدرسة ${name}</div>`);
    lines.push(`<div class="za-sub">المنطقة المحددة: من ${f(r.lo)} لـ ${f(r.hi)} · ${r.i2 - r.i1 + 1} شمعة · آخر سعر ${f(r.last)}</div>`);
    const ob = r.zones.filter((z) => z.kind === 'ob'), fvg = r.zones.filter((z) => z.kind === 'fvg');
    const parts = [];
    if (ob.length) parts.push(`${ob.length} Order Block (${ob.map((z) => f(z.bottom) + '–' + f(z.top)).join(' · ')})`);
    if (fvg.length) parts.push(`${fvg.length} فجوة FVG`);
    if (r.levels.length) parts.push(`${r.levels.length} مستوى أفقي`);
    lines.push(`<div class="za-p">داخل المنطقة: ${parts.length ? parts.join('، ') : 'مفيش مناطق واضحة من المدرسة دي'}. ${r.zones.length === 0 && r.levels.length === 0 ? 'جرّب تحدد منطقة أوسع شوية أو مدرسة تانية.' : ''}</div>`);

    // مستويات مرجعية للسيناريوهات
    const rng = Math.max(r.hi - r.lo, Math.abs(r.last) * 0.002);
    const all = [...new Set([...r.zones.flatMap((z) => [z.top, z.bottom]), ...r.levels.map((l) => l.p), r.hi, r.lo].filter((x) => isFinite(x)))].sort((a, b) => a - b);
    const above = all.filter((x) => x > r.last + rng * 0.05);
    const below = all.filter((x) => x < r.last - rng * 0.05);
    const res1 = above.length ? above[0] : r.hi + rng * 0.5;
    const res2 = above.length > 1 ? above[1] : res1 + rng * 0.8;
    const sup1 = below.length ? below[below.length - 1] : r.lo - rng * 0.5;
    const sup2 = below.length > 1 ? below[below.length - 2] : sup1 - rng * 0.8;
    const pos = r.last > r.hi ? 'السعر دلوقتي فوق المنطقة المحددة' : r.last < r.lo ? 'السعر دلوقتي تحت المنطقة المحددة' : 'السعر دلوقتي جوّه المنطقة المحددة';
    lines.push(`<div class="za-sub">${pos} · أقرب مقاومة ${f(res1)} · أقرب دعم ${f(sup1)}</div>`);
    lines.push(`<div class="za-s up"><b>السيناريو الصاعد:</b> إغلاق شمعة فوق ${f(res1)} يفتح الطريق لـ ${f(res2)}. <b>إبطال السيناريو:</b> إغلاق تحت ${f(sup1)}.</div>`);
    lines.push(`<div class="za-s dn"><b>السيناريو الهابط:</b> إغلاق شمعة تحت ${f(sup1)} يوجّه الحركة لـ ${f(sup2)}. <b>إبطال السيناريو:</b> إغلاق فوق ${f(res1)}.</div>`);
    lines.push(`<div class="za-note">الحساب من شموع الشارت بقواعد ${name} — وصف تحليلي مش توصية شراء أو بيع.</div>`);
    return lines.join('');
  }

  /* ---------- الرسم على الشارت ---------- */
  function drawZones(pane, r, rect) {
    const tStart = pane.data[r.i1] ? pane.data[r.i1].time : rect.pts[0].t;
    const tEnd = pane.data[r.i2] ? pane.data[r.i2].time : rect.pts[1].t;
    pane.drawings = (pane.drawings || []).filter((d) => !d.za);
    r.zones.forEach((z) => {
      pane.drawings.push({ id: 'za' + Math.random().toString(36).slice(2, 8), za: r.school, type: 'rect', color: z.kind === 'ob' ? COL.ob : COL.fvg, pts: [{ t: tStart, p: z.top }, { t: tEnd, p: z.bottom }] });
    });
    r.levels.forEach((l) => {
      pane.drawings.push({ id: 'za' + Math.random().toString(36).slice(2, 8), za: r.school, type: 'hline', color: l.kind === 'fib' ? COL.fib : COL.sr, pts: [{ t: tStart, p: l.p }] });
    });
    pane.saveDr(); pane.sig = null;
  }

  /* ---------- الواجهة ---------- */
  function panel(html, mount) {
    try {
      modal(`<div class="za">${html}<div style="margin-top:10px;text-align:end"><button class="btn" id="zaClose">تم</button></div></div>`, (box) => {
        const b = box.querySelector('#zaClose'); if (b) b.onclick = () => { closeModal(); if (S.act) S.act.sig = null; };
        if (mount) mount(box);
      });
    } catch (e) {}
  }

  function pickSchool() {
    panel(`<div class="za-h">تحليل منطقة بالـAI — اختار المدرسة</div>
      <div class="za-grid">
        ${Object.keys(SCHOOLS).map((k) => `<button class="za-b" data-s="${k}"><b>${SCHOOLS[k]}</b><span>${k === 'smc' ? 'Order Blocks + FVG + BOS/CHoCH' : k === 'ict' ? 'FVG + سيولة + سحب سيولة' : k === 'sr' ? 'دعم ومقاومة بعدد اللمسات' : 'تصحيح الموجة 38–78%'}</span></button>`).join('')}
      </div>
      <div class="za-note">بعد الاختيار اسحب مستطيل على المنطقة اللي عايز تحللها.</div>`, (box) => {
      box.querySelectorAll('.za-b').forEach((b) => (b.onclick = () => { closeModal(); arm(b.dataset.s); }));
    });
  }

  function arm(school) {
    ZA.armed = school;
    try { setTool('rect'); } catch (e) {}
    try { toast('اسحب مستطيل على المنطقة · ' + SCHOOLS[school]); } catch (e) {}
    const h = document.getElementById('hint'); if (h) { h.hidden = false; h.innerHTML = '<span>اسحب مستطيل على المنطقة اللي عايز تحللها (' + SCHOOLS[school] + ')</span>'; }
  }

  function run(pane, dr) {
    ZA.busy = true;
    try {
      const r = analyse(pane, dr, ZA.armed || ZA.school);
      if (r.error) { panel('<div class="za-h">تحليل منطقة</div><div class="za-p">' + r.error + '</div>'); return; }
      drawZones(pane, r, dr);
      pane.zaHideSmc = true;
      pane.sel = null; pane.sig = null;
      panel(narrate(r, pane));
    } catch (e) {
      panel('<div class="za-h">تحليل منطقة</div><div class="za-p">حصل خطأ في الحساب: ' + String(e.message || e).slice(0, 80) + '</div>');
    } finally {
      ZA.armed = null; ZA.busy = false;
      try { setTool('select'); } catch (e) {}
      const h = document.getElementById('hint'); if (h) h.hidden = true;
    }
  }

  function hook() {
    if (typeof Pane !== 'function') return;
    const _add = Pane.prototype.add;
    Pane.prototype.add = function (d) {
      const out = _add.apply(this, arguments);
      if (ZA.armed && !ZA.busy && d && d.type === 'rect' && d.pts && d.pts.length >= 2) run(this, d);
      return out;
    };
    const _draw = Pane.prototype.drawSMC;
    if (typeof _draw === 'function' && !_draw.__za) {
      const w = function () { if (this.zaHideSmc) return; return _draw.apply(this, arguments); };
      w.__za = true; Pane.prototype.drawSMC = w;
    }
    const _bt = window.buildTools;
    if (typeof _bt === 'function' && !_bt.__za) {
      const w = function () { const r = _bt.apply(this, arguments); addBtn(); return r; };
      w.__za = true; window.buildTools = w;
    }
    addBtn();
  }

  function addBtn() {
    const n = document.getElementById('tools');
    if (!n || document.getElementById('zaBtn')) return;
    const b = document.createElement('button');
    b.id = 'zaBtn'; b.title = 'تحليل منطقة (SMC/ICT/دعم ومقاومة/فيب)'; b.textContent = '🎯';
    b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); pickSchool(); };
    n.appendChild(b);
  }

  function css() {
    const s = document.createElement('style');
    s.textContent = `
    .za{font-size:13px;line-height:1.7;max-width:620px}
    .za-h{font-weight:700;font-size:14px;margin-bottom:4px}
    .za-sub{color:var(--mut);font-size:11px;margin-bottom:8px}
    .za-p{margin:6px 0}
    .za-s{border-inline-start:3px solid var(--line);padding:6px 8px;margin:6px 0;background:rgba(255,255,255,.03);border-radius:6px}
    .za-s.up{border-color:var(--up)} .za-s.dn{border-color:var(--dn)}
    .za-note{color:var(--mut);font-size:11px;margin-top:8px}
    .za-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}
    .za-b{display:flex;flex-direction:column;gap:2px;align-items:flex-start;text-align:start;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--panel);cursor:pointer;color:var(--tx)}
    .za-b:hover{border-color:var(--acc)}
    .za-b span{font-size:11px;color:var(--mut)}
    @media (max-width:560px){.za-grid{grid-template-columns:1fr}}
    `;
    document.head.appendChild(s);
  }

  function panesList() { try { return (typeof S !== 'undefined' && S.panes) ? S.panes : []; } catch (e) { return []; } }
  function restoreSmc() { panesList().forEach((p) => { if (p.zaHideSmc) { p.zaHideSmc = false; p.sig = null; } }); }

  (function wrapClose() {
    const c = window.closeModal;
    if (typeof c === 'function' && !c.__za) {
      const w = function () { restoreSmc(); return c.apply(this, arguments); };
      w.__za = true; window.closeModal = w;
    }
  })();

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { css(); hook(); });
  else { css(); hook(); }
  window.ZoneAI = { pickSchool: pickSchool, analyse: analyse, run: run };
})();

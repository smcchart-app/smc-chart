/* أدوات الأنماط متعددة النقاط: رأس وكتفين، مثلث، علم، XABCD */
(function () {
  const PAT = { tri: { n: 3, name: 'مثلث' }, flag: { n: 4, name: 'علم' }, hs: { n: 5, name: 'رأس وكتفين' }, xabcd: { n: 5, name: 'XABCD' } };
  TOOLS.push(['tri', 'مثلث'], ['flag', 'علم'], ['hs', 'رأس وكتفين'], ['xabcd', 'نموذج XABCD']);
  Object.assign(SVG, {
    tri: '<path d="M4 18 L12 6 L20 18 Z"/>',
    flag: '<path d="M6 20 L6 4"/><path d="M6 5 L18 8.5 L18 13.5 L6 10.5"/>',
    hs: '<path d="M3 17 L7 9 L10 13.5 L12 5 L14 13.5 L17 9 L21 17"/><path d="M7.5 16 L16.5 16" stroke-dasharray="3 2"/>',
    xabcd: '<path d="M3 6 L8 18 L13 8 L18 16 L21 9"/><circle cx="3" cy="6" r="1.5"/><circle cx="8" cy="18" r="1.5"/><circle cx="13" cy="8" r="1.5"/><circle cx="18" cy="16" r="1.5"/><circle cx="21" cy="9" r="1.5"/>'
  });
  HINTS.tri = 'مثلث: حدد 3 قمم بالترتيب'; HINTS.flag = 'علم: نقطتين للسارية ثم نقطتين لجسم العلم'; HINTS.hs = 'رأس وكتفين: 5 نقاط (كتف، عنق، رأس، عنق، كتف)'; HINTS.xabcd = 'XABCD: حدد النقاط X ثم A ثم B ثم C ثم D';

  /* قسم "أنماط" في قائمة الرسم */
  const body = document.getElementById('drawBody'), nav = document.getElementById('tools');
  let sec, sh;
  if (body && nav) {
    sec = document.createElement('div'); sec.className = 'dsec';
    sh = document.createElement('button'); sh.className = 'dst'; sh.innerHTML = '<b>▸</b><span class="f">أنماط</span><span class="shl">أنماط</span>'; sh.title = 'أنماط';
    const g = document.createElement('div'); g.className = 'dgrid';
    Object.keys(PAT).forEach((k) => { const b = document.createElement('button'); b.dataset.tool = k; b.title = PAT[k].name; b.innerHTML = `<svg viewBox="0 0 24 24">${SVG[k]}</svg><i>${PAT[k].name}</i>`; b.onclick = () => { const p = S.act; if (p && p.rp && p.rp.state === 'pick') return; setTool(k); if (matchMedia('(pointer:coarse)').matches) setDrawOpen(false); }; g.appendChild(b); });
    sh.onclick = () => { const o = !sec.classList.contains('o'); sec.classList.toggle('o', o); sh.firstChild.textContent = o ? '▾' : '▸'; nav.classList.toggle('open', !!document.querySelector('#tools .dsec.o')); };
    sec.appendChild(sh); sec.appendChild(g); body.appendChild(sec);
    { const _sdo = window.setDrawOpen; window.setDrawOpen = function (o) { _sdo && _sdo(o); if (!o && sec) { sec.classList.remove('o'); sh.firstChild.textContent = '▸'; nav.classList.toggle('open', !!document.querySelector('#tools .dsec.o')); } }; }
  }

  /* وضع النقاط بالتتابع */
  const wrapPane = (p) => {
    if (!p || p._patW) return; p._patW = true;
    const _pl = p.place;
    p.place = (x, y) => {
      const tool = S.tool; if (!PAT[tool]) return _pl(x, y);
      const pt = p.snap(x, y); if (pt.t == null || pt.p == null) return;
      const d = p.draft;
      if (!d || d.type !== tool || !d.ppts) { p.draft = { type: tool, ppts: [pt], pts: [pt, pt], color: S.color, sx: x, sy: y, down: !p.tap }; p.sig = null; updateHint(); return; }
      d.ppts.push(pt); d.pts = [pt, pt]; d.sx = x; d.sy = y; d.down = false;
      if (d.ppts.length >= PAT[tool].n) { p.draft = null; p.sig = null; p.add({ type: tool, pts: d.ppts, color: d.color }); return; }
      p.sig = null; updateHint();
    };
  };
  S.panes.forEach(wrapPane);
  { const _bp = window.buildPanes; if (typeof _bp === 'function') window.buildPanes = function () { const r = _bp.apply(this, arguments); S.panes.forEach(wrapPane); return r; }; }

  /* إنهاء بالسحب (نقطة لكل سحبة) */
  { const _fin = Pane.prototype.finish;
    Pane.prototype.finish = function () {
      const d = this.draft;
      if (d && d.ppts) {
        const pt = d.pts[1], last = d.ppts[d.ppts.length - 1];
        if (pt && pt.t != null && (pt.t !== last.t || pt.p !== last.p)) d.ppts.push(pt);
        if (d.ppts.length >= PAT[d.type].n) { this.draft = null; this.sig = null; this.add({ type: d.type, pts: d.ppts, color: d.color }); return; }
        d.down = false; d.pts = [d.ppts[d.ppts.length - 1], d.ppts[d.ppts.length - 1]]; this.sig = null; updateHint(); return;
      }
      return _fin.apply(this, arguments);
    }; }

  /* تحديد بجسم الشكل */
  { const _hit = Pane.prototype.hit;
    Pane.prototype.hit = function (x, y) {
      const r = _hit.apply(this, arguments); if (r) return r;
      const LT = (matchMedia('(pointer:coarse)').matches ? 16 : 8) * 1.4;
      for (let k = this.drawings.length - 1; k >= 0; k--) {
        const d = this.drawings[k]; if (!PAT[d.type]) continue;
        const P = this.scr(d); if (P.some((q) => q.x == null || q.y == null)) continue;
        for (let i = 0; i < P.length - 1; i++) if (segDist(x, y, P[i].x, P[i].y, P[i + 1].x, P[i + 1].y) < LT) return { d, h: -1 };
        if (d.type === 'tri' && P.length > 2 && segDist(x, y, P[2].x, P[2].y, P[0].x, P[0].y) < LT) return { d, h: -1 };
      }
      return null;
    }; }

  /* الرسم */
  { const _ds = Pane.prototype.drawShape;
    Pane.prototype.drawShape = function (ctx, d, sel, W, draft) {
      if (!PAT[d.type]) return _ds.apply(this, arguments);
      const dd = d.ppts ? { ...d, pts: draft ? d.ppts.concat([d.pts[1]]) : d.ppts } : d;
      const P = this.scr(dd); if (P.length < 2 || P.some((q) => q.x == null || q.y == null)) return;
      const base = d.color || '#2962ff', col = d.la != null && d.la < 1 ? hexA(base, d.la) : base;
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = d.w || 1.5; ctx.setLineDash(dashOf(d));
      if (sel) { ctx.shadowColor = col; ctx.shadowBlur = 10; }
      const line = (a, b) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); };
      const lab = (t, q, dy) => { ctx.font = '600 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const w = ctx.measureText(t).width + 6; ctx.fillStyle = 'rgba(19,23,34,.8)'; ctx.fillRect(q.x - w / 2, q.y + dy - 7, w, 14); ctx.fillStyle = col; ctx.fillText(t, q.x, q.y + dy); };
      const poly = (close) => { ctx.beginPath(); P.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); if (close && P.length > 2) ctx.closePath(); };
      if (d.type === 'tri') { if (P.length > 2) { ctx.globalAlpha = d.fa == null ? 0.12 : d.fa; poly(true); ctx.fill(); ctx.globalAlpha = 1; } poly(true); ctx.stroke(); }
      else if (d.type === 'flag') { line(P[0], P[1]); if (P.length > 3) { const q4 = { x: P[1].x + P[3].x - P[2].x, y: P[1].y + P[3].y - P[2].y }; ctx.globalAlpha = d.fa == null ? 0.15 : d.fa; ctx.beginPath(); ctx.moveTo(P[1].x, P[1].y); ctx.lineTo(P[2].x, P[2].y); ctx.lineTo(P[3].x, P[3].y); ctx.lineTo(q4.x, q4.y); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; ctx.stroke(); } else if (P.length > 2) line(P[1], P[2]); }
      else if (d.type === 'hs') { poly(false); ctx.stroke(); if (P.length > 3) { ctx.save(); ctx.setLineDash([4, 3]); const dx = P[3].x - P[1].x, dy2 = P[3].y - P[1].y, ex = (a, b2, m) => ({ x: a.x + dx * m, y: a.y + dy2 * m }); line(ex(P[1], 0, -0.6), ex(P[1], 0, 1.6)); ctx.restore(); } if (P.length > 2) lab('رأس', P[2], P[2].y < Math.min(P[0].y, P[4] ? P[4].y : P[2].y) ? -13 : 13); lab('كتف', P[0], -12); if (P.length > 4) lab('كتف', P[4], -12); }
      else if (d.type === 'xabcd') { ctx.save(); ctx.setLineDash([5, 3]); poly(false); ctx.stroke(); ctx.restore(); const NM = ['X', 'A', 'B', 'C', 'D']; P.forEach((q, i) => { if (i < 5) lab(NM[i], q, i % 2 ? 12 : -12); }); const pr = dd.pts; if (pr.length > 1) { const r = (i, j, k) => Math.abs(pr[j].p - pr[i].p) / Math.max(Math.abs(pr[k].p - pr[i].p), 1e-12); const put = (t, i, j) => { if (P[j]) lab(t, { x: (P[i].x + P[j].x) / 2, y: (P[i].y + P[j].y) / 2 }, -8); }; if (pr.length > 2) put(r(1, 2, 0).toFixed(2), 1, 2); if (pr.length > 3) put(r(2, 3, 1).toFixed(2), 2, 3); if (pr.length > 4) { put(r(3, 4, 2).toFixed(2), 3, 4); lab('AD/XA ' + (Math.abs(pr[4].p - pr[0].p) / Math.max(Math.abs(pr[1].p - pr[0].p), 1e-12)).toFixed(2), P[4], 24); } } }
      ctx.shadowBlur = 0; ctx.setLineDash([]);
      if (sel && !draft) this.hpts(d, P).forEach((q) => { ctx.fillStyle = '#131722'; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, matchMedia('(pointer:coarse)').matches ? 10 : 6, 0, 7); ctx.fill(); ctx.stroke(); });
    }; }
})();

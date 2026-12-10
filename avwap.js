/* VWAP مثبت (Anchored VWAP): نقرة واحدة على شمعة البداية، والخط بيتحسب منها لآخر الشارت. بيشتغل بس لو فيه بيانات حجم. */
(function () {
  TOOLS.push(['avwap', 'VWAP مثبت']);
  Object.assign(SVG, { avwap: '<path d="M4 19 L4 5"/><circle cx="4" cy="19" r="1.6"/><path d="M4 15 C9 16 10 8 14 9 C17 9.6 17 13 21 12"/>' });
  HINTS.avwap = 'VWAP مثبت: اضغط على الشمعة اللي يبدأ الحساب منها (قمّة/قاع مهم). محتاج بيانات حجم، فمش شغال على رموز من غير حجم';

  const wrapPane = (p) => {
    if (!p || p._avwW) return; p._avwW = true;
    const _pl = p.place;
    p.place = (x, y) => {
      if (S.tool !== 'avwap') return _pl(x, y);
      const pt = p.snap(x, y); if (pt.t == null || pt.p == null) return;
      const i0 = p.idxOfTime(pt.t); const hasVol = p.data.slice(Math.max(0, i0), Math.min(p.data.length, i0 + 20)).some((c) => c.volume > 0);
      if (!hasVol) { toast('مفيش بيانات حجم للرمز ده، VWAP المثبت مش متاح عليه'); endTool(); return; }
      p.add({ type: 'avwap', pts: [{ t: pt.t, p: pt.p }], color: S.color });
    };
  };
  S.panes.forEach(wrapPane);
  { const _bp = window.buildPanes; if (typeof _bp === 'function') window.buildPanes = function () { const r = _bp.apply(this, arguments); S.panes.forEach(wrapPane); return r; }; }

  function calc(p, d) {
    const i0 = p.idxOfTime(d.pts[0].t); if (i0 == null || i0 < 0) return null;
    const n = p.data.length; if (d._vw && d._vw.i0 === i0 && d._vw.n === n) return d._vw.v;
    let pv = 0, vv = 0; const v = [];
    for (let i = i0; i < n; i++) { const c = p.data[i], vol = c.volume || 0; pv += ((c.high + c.low + c.close) / 3) * vol; vv += vol; v.push(vv > 0 ? pv / vv : null); }
    d._vw = { i0, n, v }; return v;
  }

  /* زرار في قسم الأنماط */
  { const g = document.querySelector('#tools .dsec:last-child .dgrid');
    if (g) { const b = document.createElement('button'); b.dataset.tool = 'avwap'; b.title = 'VWAP مثبت'; b.innerHTML = `<svg viewBox="0 0 24 24">${SVG.avwap}</svg><i>VWAP مثبت</i>`; b.onclick = () => { const p = S.act; if (p && p.rp && p.rp.state === 'pick') return; setTool('avwap'); if (matchMedia('(pointer:coarse)').matches) setDrawOpen(false); }; g.appendChild(b); } }

  /* تحديد قريب من الخط */
  { const _hit = Pane.prototype.hit;
    Pane.prototype.hit = function (x, y) {
      const r = _hit.apply(this, arguments); if (r) return r;
      const LT = (matchMedia('(pointer:coarse)').matches ? 16 : 8) * 1.4;
      for (let k = this.drawings.length - 1; k >= 0; k--) {
        const d = this.drawings[k]; if (d.type !== 'avwap') continue;
        const v = calc(this, d); if (!v) continue; const ts = this.chart.timeScale();
        let px = null, py = null;
        for (let i = 0; i < v.length; i++) { if (v[i] == null) continue; const qx = ts.logicalToCoordinate(d._vw.i0 + i), qy = this.series.priceToCoordinate(v[i]); if (qx == null || qy == null) continue; if (px != null && segDist(x, y, px, py, qx, qy) < LT) return { d, h: -1 }; px = qx; py = qy; }
      }
      return null;
    }; }

  /* الرسم */
  { const _ds = Pane.prototype.drawShape;
    Pane.prototype.drawShape = function (ctx, d, sel, W) {
      if (d.type !== 'avwap') return _ds.apply(this, arguments);
      const v = calc(this, d); if (!v) return;
      const base = d.color || '#ff9800', col = d.la != null && d.la < 1 ? hexA(base, d.la) : base;
      const ts = this.chart.timeScale();
      ctx.strokeStyle = col; ctx.lineWidth = (d.w || 1.5) + (sel ? 1 : 0); ctx.setLineDash(dashOf(d)); if (sel) { ctx.shadowColor = col; ctx.shadowBlur = 10; }
      ctx.beginPath(); let started = false, ly = null;
      for (let i = 0; i < v.length; i++) { if (v[i] == null) continue; const qx = ts.logicalToCoordinate(d._vw.i0 + i), qy = this.series.priceToCoordinate(v[i]); if (qx == null || qy == null) continue; if (!started) { ctx.moveTo(qx, qy); started = true; } else ctx.lineTo(qx, qy); ly = qy; }
      ctx.stroke(); ctx.setLineDash([]); ctx.shadowBlur = 0;
      if (ly != null) { const last = v[v.length - 1]; if (last != null) tag(ctx, 'AVWAP ' + fmtP(last), W - 4, ly - 10, base); }
      if (sel) { const a = this.scr(d)[0]; if (a && a.x != null) { ctx.fillStyle = '#131722'; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a.x, a.y, matchMedia('(pointer:coarse)').matches ? 10 : 6, 0, 7); ctx.fill(); ctx.stroke(); } }
    }; }
})();

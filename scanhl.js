/* تمييز إشارة الماسح على الشارت (طلب المستخدم 2026-12-08):
   لما يختار رمز من الماسح، الشارت يفتح على نفس الفريم ويرسم المنطقة المعنية (OB/FVG) بتمييز واضح
   وعلامة BOS/CHoCH في مكانها، ويمرر الشارت لمكانها. وحدة منفصلة monkey-patch زي باقي الوحدات. */
(function () {
  function idxOf(p, t) {
    if (t == null) return null; const d = p.data; let lo = 0, hi = d.length - 1;
    if (!d.length || t < d[0].time) return t < (d[0] && d[0].time) ? 0 : null;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (d[m].time <= t) lo = m; else hi = m - 1; }
    return lo;
  }
  function hlOf(p) {
    const hl = window.__scanHL;
    if (!hl || !p || !p.data || !p.data.length) return null;
    try { if (symKey(p.sym) !== hl.key || p.tf !== hl.tf) return null; } catch (e) { return null; }
    return hl;
  }
  function drawHL(p, ctx, ps) {
    const hl = hlOf(p); if (!hl) return;
    const ts = p.chart.timeScale(), X = (i) => ts.logicalToCoordinate(i), Y = (v) => p.series.priceToCoordinate(v);
    const bs = ts.options().barSpacing || 8, right = X(p.data.length - 1) + bs * 14;
    const zi = hl.zone ? idxOf(p, hl.zone.time) : null;
    if (hl.zone && zi != null) {
      const z = hl.zone, x1 = X(zi), y1 = Y(z.top), y2 = Y(z.bottom);
      if (x1 != null && y1 != null && y2 != null) {
        const c = z.dir > 0 ? '#26a69a' : '#ef5350';
        ctx.fillStyle = z.dir > 0 ? 'rgba(38,166,154,0.28)' : 'rgba(239,83,80,0.28)';
        ctx.fillRect(x1, y1, right - x1, y2 - y1);
        ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.strokeRect(x1, y1, right - x1, y2 - y1);
        ctx.font = '700 11px sans-serif'; const t = 'منطقة الماسح: ' + z.t + (z.dir > 0 ? ' طلب' : ' عرض');
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        const w = ctx.measureText(t).width + 8;
        ctx.fillStyle = 'rgba(19,23,34,.85)'; ctx.fillRect(x1 + 2, Math.min(y1, y2) + 2, w, 16);
        ctx.fillStyle = c; ctx.fillText(t, x1 + 6, Math.min(y1, y2) + 4);
      }
    }
    const ei = hl.ev ? idxOf(p, hl.ev.time) : null;
    if (hl.ev && ei != null) {
      const e = hl.ev, x = X(ei), y = Y(e.price);
      if (x != null && y != null) {
        const c = e.dir > 0 ? '#26a69a' : '#ef5350';
        ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fillStyle = c; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
        const t = e.kind + ' ' + (e.dir > 0 ? '▲' : '▼');
        ctx.font = '800 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const w = ctx.measureText(t).width + 10, ly = e.dir > 0 ? y - 22 : y + 22;
        ctx.fillStyle = 'rgba(19,23,34,.9)'; ctx.fillRect(x - w / 2, ly - 9, w, 18);
        ctx.strokeStyle = c; ctx.lineWidth = 1; ctx.strokeRect(x - w / 2, ly - 9, w, 18);
        ctx.fillStyle = c; ctx.fillText(t, x, ly);
      }
    }
  }
  /* نلف drawSMC بدل ما نغيره */
  function hook() {
    const proto = typeof S !== 'undefined' && S.panes && S.panes[0] && S.panes[0].constructor && S.panes[0].constructor.prototype;
    if (!proto || proto._scanHL) return !!proto;
    const orig = proto.drawSMC;
    proto.drawSMC = function (ctx, ps) { orig.call(this, ctx, ps); try { drawHL(this, ctx, ps); } catch (e) {} };
    const os = proto.setSymbol;
    proto.setSymbol = function (sym, keepTf) { if (window.__scanHL) { try { if (symKey(sym) !== window.__scanHL.key) window.__scanHL = null; } catch (e) {} } return os.call(this, sym, keepTf); };
    proto._scanHL = 1;
    return true;
  }
  if (!hook()) document.addEventListener('DOMContentLoaded', hook);
  /* تمرير الشارت لمكان الإشارة بعد تحميل البيانات — بنأكده كذا مرة عشان load() بترجع
     العرض الافتراضي بعد التحميل (fix) وكانت بتلغي التمرير على الموبايل */
  setInterval(() => {
    try { const tb = document.getElementById('tfBtn'); if (tb && S.act && tb.textContent.indexOf(S.act.tf) !== 0) refreshTop(); } catch (e) {}
    const hl = window.__scanHL;
    if (!hl || (hl.scrollN || 0) >= 6 || typeof S === 'undefined' || !S.panes || !S.panes[0]) return;
    const p = S.panes[0];
    try {
      if (symKey(p.sym) !== hl.key || p.tf !== hl.tf || !p.data.length) return;
      const idx = hl.ev ? idxOf(p, hl.ev.time) : (hl.zone ? idxOf(p, hl.zone.time) : null);
      if (idx == null) { hl.scrollN = 6; return; }
      p.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, idx - 35), to: Math.min(p.data.length + 12, idx + 45) });
      hl.scrollN = (hl.scrollN || 0) + 1;
    } catch (e) {}
  }, 400);
})();

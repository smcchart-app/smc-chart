/* ثيم فاتح/غامق موحد (بند 7): زرار 🌙/☀ في الشريط فوق، بيحوّل ألوان الواجهة (متغيرات CSS) والشارتات (الرئيسي والفرعية) وبيتحفظ الاختيار. */
(function () {
  S.theme = store.get('theme', 'dark');
  const D = { bg: '#131722', tx: '#b2b5be', grid: '#1c202b', border: '#2a2e39', xh: '#6a6d78' };
  const L = { bg: '#ffffff', tx: '#2a2e39', grid: '#f0f3fa', border: '#d6d9e0', xh: '#9598a1' };
  const mainOpts = (t) => ({
    layout: { background: { type: 'solid', color: t.bg }, textColor: t.tx },
    grid: { vertLines: { color: t.grid }, horzLines: { color: t.grid } },
    rightPriceScale: { borderColor: t.border },
    timeScale: { borderColor: t.border },
    crosshair: { mode: 0, vertLine: { color: t.xh, width: 1, style: 3, labelBackgroundColor: t.border }, horzLine: { color: t.xh, width: 1, style: 3, labelBackgroundColor: t.border } },
  });
  const subOpts = (t) => ({
    layout: { background: { type: 'solid', color: t.bg }, textColor: t.tx },
    grid: { vertLines: { color: t.grid }, horzLines: { color: t.grid } },
    rightPriceScale: { borderColor: t.border },
    timeScale: { borderColor: t.border },
  });
  function apply() {
    const light = S.theme === 'light';
    document.body.classList.toggle('light', light);
    const t = light ? L : D;
    S.panes.forEach((p) => {
      try { p.chart.applyOptions(mainOpts(t)); } catch (e) {}
      ['rsi', 'stoch', 'atr', 'macd'].forEach((k) => { const ch = p['ch_' + k]; if (ch) try { ch.applyOptions(subOpts(t)); } catch (e) {} });
      p.sig = null;
    });
    const b = document.getElementById('btnTheme'); if (b) { b.textContent = light ? '☀' : '🌙'; b.classList.toggle('on', light); }
  }
  const btn = document.createElement('button'); btn.id = 'btnTheme'; btn.className = 'tb'; btn.title = 'الثيم فاتح/غامق';
  btn.onclick = () => { S.theme = S.theme === 'light' ? 'dark' : 'light'; store.set('theme', S.theme); apply(); };
  const anchor = document.getElementById('btnFs') || document.getElementById('btnPanel');
  anchor.parentNode.insertBefore(btn, anchor);
  apply();
})();

/* المشاركة والتصدير: بيصوّر الشارت الحالي (شموع/خط/مساحة + مستويات SMC + المؤشرات) كصورة PNG
   ويشاركها من الموبايل (Web Share) أو ينزّلها على الديسكتوب. مفيش أي سيرفر ولا رفع لأي مكان. */
(function () {
  function stamp() {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function fmtP(v) {
    if (!(v > 0)) return '';
    const a = Math.abs(v);
    const dp = a >= 1000 ? 2 : a >= 1 ? 3 : 6;
    return v.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: dp });
  }
  function build(pane) {
    const dead = !!(pane.dead && pane.errMsg);
    const wrap = pane.wrap, W = wrap.clientWidth, H = wrap.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const headH = 54, footH = 30;
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * dpr); cv.height = Math.round((H + headH + footH) * dpr);
    const c = cv.getContext('2d');
    c.scale(dpr, dpr);
    c.fillStyle = '#131722'; c.fillRect(0, 0, W, H + headH + footH);
    /* الشارت نفسه */
    try { const shot = pane.chart.takeScreenshot(); c.drawImage(shot, 0, headH, W, H); } catch (e) {}
    /* طبقة SMC والرسم اليدوي فوقه */
    try { c.drawImage(pane.cv, 0, headH, W, H); } catch (e) {}
    /* هيدر */
    const sym = (pane.sym && (pane.sym.s || pane.sym.sym)) || '';
    const last = !dead && pane.data && pane.data[pane.data.length - 1];
    c.fillStyle = '#131722'; c.fillRect(0, 0, W, headH);
    c.fillStyle = '#d1d4dc'; c.font = '700 16px -apple-system,Segoe UI,Roboto,Tahoma,sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'left';
    c.fillText(sym, 12, 20);
    const symW = c.measureText(sym).width;
    c.fillStyle = '#787b86'; c.font = '600 12px -apple-system,Segoe UI,Roboto,Tahoma,sans-serif';
    c.fillText(String(pane.tf || '').toUpperCase(), 12 + symW + 16, 21);
    if (dead) {
      c.fillStyle = '#ef5350'; c.font = '700 13px -apple-system,Segoe UI,Roboto,Tahoma,sans-serif';
      c.fillText('غير متاح', 12, 40);
    } else if (last) {
      const up = last.close >= last.open;
      c.fillStyle = up ? '#26a69a' : '#ef5350'; c.font = '600 13px -apple-system,Segoe UI,Roboto,Tahoma,sans-serif';
      const pct = last.open ? ((last.close - last.open) / last.open) * 100 : 0;
      c.fillText(fmtP(last.close) + '  ' + (pct >= 0 ? '+' : '') + pct.toFixed(2) + '%', 12, 40);
      c.fillStyle = '#787b86'; c.font = '500 11px -apple-system,Segoe UI,Roboto,Tahoma,sans-serif';
      c.fillText('O ' + fmtP(last.open) + '   H ' + fmtP(last.high) + '   L ' + fmtP(last.low) + '   C ' + fmtP(last.close), 150, 40);
    }
    c.textAlign = 'right'; c.fillStyle = '#d1d4dc'; c.font = '700 13px -apple-system,Segoe UI,Roboto,Tahoma,sans-serif';
    c.fillText('SMC Chart', W - 12, 20);
    c.fillStyle = '#787b86'; c.font = '500 11px -apple-system,Segoe UI,Roboto,Tahoma,sans-serif';
    c.fillText(stamp(), W - 12, 40);
    /* لافتة «غير متاح» جوه الصورة نفسها */
    if (dead) {
      const bw = Math.min(W - 40, 300), bh = 84, bx = (W - bw) / 2, by = headH + (H - bh) / 2;
      c.fillStyle = 'rgba(19,23,34,.94)'; c.strokeStyle = '#2a2e39'; c.lineWidth = 1;
      c.beginPath();
      if (c.roundRect) c.roundRect(bx, by, bw, bh, 10); else c.rect(bx, by, bw, bh);
      c.fill(); c.stroke();
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#ef5350'; c.font = '700 15px -apple-system,Segoe UI,Roboto,Tahoma,sans-serif';
      c.fillText('الرمز غير متاح', bx + bw / 2, by + 26);
      c.fillStyle = '#d1d4dc'; c.font = '600 12px -apple-system,Segoe UI,Roboto,Tahoma,sans-serif';
      c.fillText(sym + ' — مفيش بيانات', bx + bw / 2, by + 50);
      c.fillStyle = '#787b86'; c.font = '500 11px -apple-system,Segoe UI,Roboto,Tahoma,sans-serif';
      c.fillText('جرّب رمز تاني أو فريم تاني', bx + bw / 2, by + 68);
      c.textAlign = 'left';
    }
    /* فوتر */
    c.textAlign = 'center'; c.fillStyle = '#5d606b'; c.font = '500 11px -apple-system,Segoe UI,Roboto,Tahoma,sans-serif';
    c.fillText('أداة دراسة وتحليل فقط، مش نصيحة شراء أو بيع · SMC Chart', W / 2, H + headH + footH / 2);
    return cv;
  }
  function nameFor(pane) {
    const sym = ((pane.sym && (pane.sym.s || pane.sym.sym)) || 'chart').replace(/[^\w.\-]/g, '');
    return 'smc-' + sym + '-' + String(pane.tf || '').toUpperCase() + '-' + Date.now() + '.png';
  }
  function toastMsg(t) { try { toast(t); } catch (e) {} }
  async function share(pane) {
    if (!pane) return;
    if (!pane.dead && (!pane.data || !pane.data.length)) { toastMsg('مفيش بيانات تتصور'); return; }
    const cv = build(pane);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    if (!blob) { toastMsg('تعذر تجهيز الصورة'); return; }
    const file = new File([blob], nameFor(pane), { type: 'image/png' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'SMC Chart' });
        return;
      }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    toastMsg('اتنزلت صورة الشارت');
  }
  const host = document.getElementById('tfs'); if (!host) return;
  const b = document.createElement('button');
  b.id = 'btnShare'; b.className = 'tb'; b.title = 'مشاركة صورة الشارت'; b.textContent = '📤 مشاركة';
  b.onclick = (e) => { e.stopPropagation(); share(S.act || S.panes[0]); };
  host.appendChild(b);
  window.__smcShare = share;
  window.__smcBuild = build;
})();

/* عداد الوقت المتبقي لإغلاق الشمعة الحالية تحت تسمية السعر على المحور (طلب المستخدم 2026-12-09).
   وحدة منفصلة: عنصر DOM بس، مفيش أي تغيير في الرسم أو المؤشرات. بيتحدث كل ثانية.
   v129 (طلب المستخدم 2026-12-27): رجع على محور السعر تحت لافتة السعر مباشرة، مش جوه الشارت،
   وبيتزحزح لتحت/لفوق لو مكانه وقع على رقم من أرقام المحور عشان ما يغطيش أي رقم. */
(function () {
  const css = document.createElement('style'); css.textContent = '.cdn{position:absolute;z-index:6;pointer-events:none;text-align:center;font:600 10px/14px sans-serif;color:#fff;background:#363a45;border-radius:3px;padding:0 2px;direction:ltr;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden}.cdn.up{background:#26a69a}.cdn.dn{background:#ef5350}'; document.head.appendChild(css);
  const fmt = (s) => { s = Math.max(0, Math.floor(s)); const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60, z = (n) => String(n).padStart(2, '0'); return d ? d + 'd ' + z(h) + ':' + z(m) + ':' + z(x) : h ? z(h) + ':' + z(m) + ':' + z(x) : z(m) + ':' + z(x); };
  const isCrypto = (p) => !!(p.sym && (p.sym.k === 'c' || /USDT|USDC|BUSD|FDUSD/i.test(String(p.sym.s || p.sym))));
  /* نطاقات النصوص (أرقام المحور ولافتة السعر) من بكسل محور السعر نفسه — إحداثيات نسبةً لـ .wrap */
  /* نطاقات النصوص (أرقام المحور + لافتة السعر) من بكسل محور السعر.
     v130: المسح كان بيحصل في كل فريم سحب (getImageData على المحور كله) — بقى محدود بـ٤ مرات في الثانية
     والنتيجة بتتخزن، فالسحب الأفقي ما بيعملش أي مسح بكسلات. */
  function axisBands(p, wrap) {
    try {
      const cs = wrap.querySelectorAll('canvas'), wr = wrap.getBoundingClientRect();
      let cv = null;
      for (let i = 0; i < cs.length; i++) { const r = cs[i].getBoundingClientRect(); if (r.width > 24 && r.width < 130 && r.height > 150) { cv = cs[i]; break; } }
      if (!cv) return [];
      const rr = cv.getBoundingClientRect(), dpr = cv.width / rr.width, top = rr.top - wr.top;
      const img = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      p._cdnScans = (p._cdnScans || 0) + 1;
      /* الثيم الفاتح: المحور خلفيته بيضا والأرقام غامقة — فبنعكس معيار "النص" (كان بيلقط الخلفية كلها) */
      const bgLum = (img[0] + img[1] + img[2]) / 3, lightAxis = bgLum > 140;
      const isInk = lightAxis ? (r, g, b) => (r + g + b) < 620 : (r, g, b) => (r > 90 && g > 90 && b > 90);
      const bands = []; let s = null, prev = null;
      for (let yy = 0; yy < cv.height; yy++) {
        let c = 0;
        for (let xx = 0; xx < cv.width; xx++) { const k = (yy * cv.width + xx) * 4; if (isInk(img[k], img[k + 1], img[k + 2])) { if (++c > 2) break; } }
        if (c <= 2) continue;
        const cy = yy / dpr + top;
        if (s === null) { s = cy; prev = cy; } else if (cy - prev <= 1.5) { prev = cy; } else { bands.push([s, prev]); s = cy; prev = cy; }
      }
      if (s !== null) bands.push([s, prev]);
      return bands;
    } catch (e) { return []; }
  }
  let tick = function () {
    const now = Date.now() / 1000;
    ((typeof S !== 'undefined' && S.panes) || []).forEach((p) => {
      try {
        const wrap = p.el && p.el.querySelector('.wrap'); if (!wrap || !p.data || !p.data.length) return;
        let el = p._cdn; if (!el || el.parentNode !== wrap) { el = p._cdn = document.createElement('div'); el.className = 'cdn'; wrap.appendChild(el); }
        const ivl = p.ivl(), last = p.data[p.data.length - 1], rem = last.time + ivl - now;
        /* فريمات يوم وأكبر لغير الكريبتو: وقت الإغلاق بيختلف حسب السوق، فمنعرضش رقم غلط */
        if ((ivl >= 86400 && !isCrypto(p)) || rem > ivl + 5 || rem < -120) { el.hidden = true; return; }
        const y = p.p2y(last.close), sz = p.plotSize(), aw = wrap.clientWidth - sz.w;
        if (y == null || aw < 24) { el.hidden = true; return; }
        el.hidden = false; el.textContent = fmt(rem); el.className = 'cdn ' + (last.close >= last.open ? 'up' : 'dn');
        /* النص الطويل (ساعات:دقائق:ثواني) بياخد خط أصغر عشان ما يتقطعش جوه عرض المحور */
        el.style.fontSize = el.textContent.length > 5 ? '9px' : '10px';
        const H = 14, W = Math.max(26, Math.min(aw - 2, 46));
        /* تحت لافتة السعر بـ١ بكسل، وبعيد عن أي رقم على المحور (بيتزحزح لأقرب فراغ) */
        const bands = p._cdnBands || [];
        const free = (t) => { if (t < 2 || t + H > sz.h - 2) return false; for (let i = 0; i < bands.length; i++) { if (t + H > bands[i][0] - 1 && t < bands[i][1] + 1) return false; } return true; };
        let top = y + 11;
        if (bands.length && !free(top)) {
          let f = null, t;
          for (t = top + 1; t + H <= sz.h - 2; t++) { if (free(t)) { f = t; break; } }
          if (f == null) { for (t = top - 1; t >= 2; t--) { if (free(t)) { f = t; break; } } }
          if (f != null) top = f;
        }
        if (top + H > sz.h - 2) top = Math.max(2, y - 11 - H);
        /* ضمانة أخيرة: لو مفيش أي فراغ (ولا فوق ولا تحت) نخفي العدّاد بدل ما يغطي رقم */
        if (bands.length && !free(top)) { el.hidden = true; return; }
        el.style.width = W + 'px'; el.style.left = (sz.w + 1) + 'px'; el.style.top = top + 'px';
      } catch (e) {}
    });
  }
  setInterval(function () { tick(); }, 1000); setTimeout(function () { tick(); }, 400);
  /* مسح المحور: مرة كل ٢٥٠مللي أثناء السحب (بدل كل فريم)، ومرة كل ~٩٠٠مللي وقت السكون
     عشان أرقام المحور بتتحرك مع السعر حتى من غير أي إعادة رسم. */
  function ensureBands(p, force) {
    const now = Date.now();
    if (!force && p._cdnBands && now - (p._cdnAt || 0) < 250) return;
    const wrap = p.el && p.el.querySelector('.wrap');
    if (!wrap || !p.data || !p.data.length) return;
    p._cdnBands = axisBands(p, wrap); p._cdnAt = now;
  }
  const _t = tick;
  tick = function () { try { ((typeof S !== 'undefined' && S.panes) || []).forEach((p) => { ensureBands(p, true); }); } catch (e) {} _t(); };
  const _r = Pane.prototype.render;
  Pane.prototype.render = function () {
    const r = _r.apply(this, arguments);
    try { ensureBands(this); tick(); } catch (e) {}
    return r;
  };
})();

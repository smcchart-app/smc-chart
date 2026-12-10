/* عداد الوقت المتبقي لإغلاق الشمعة الحالية تحت تسمية السعر على المحور (طلب المستخدم 2026-12-09).
   وحدة منفصلة: عنصر DOM بس، مفيش أي تغيير في الرسم أو المؤشرات. بيتحدث كل ثانية. */
(function () {
  const css = document.createElement('style'); css.textContent = '.cdn{position:absolute;z-index:6;pointer-events:none;text-align:center;font:600 11px/16px sans-serif;color:#fff;background:#363a45;border-radius:3px;padding:0 2px;direction:ltr;font-variant-numeric:tabular-nums;white-space:nowrap}.cdn.up{background:#26a69a}.cdn.dn{background:#ef5350}'; document.head.appendChild(css);
  const fmt = (s) => { s = Math.max(0, Math.floor(s)); const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60, z = (n) => String(n).padStart(2, '0'); return d ? d + 'd ' + z(h) + ':' + z(m) + ':' + z(x) : h ? z(h) + ':' + z(m) + ':' + z(x) : z(m) + ':' + z(x); };
  const isCrypto = (p) => !!(p.sym && (p.sym.k === 'c' || /USDT|USDC|BUSD|FDUSD/i.test(String(p.sym.s || p.sym))));
  function tick() {
    const now = Date.now() / 1000;
    ((typeof S !== 'undefined' && S.panes) || []).forEach((p) => {
      try {
        const wrap = p.el && p.el.querySelector('.wrap'); if (!wrap || !p.data || !p.data.length) return;
        let el = p._cdn; if (!el || el.parentNode !== wrap) { el = p._cdn = document.createElement('div'); el.className = 'cdn'; wrap.appendChild(el); }
        const ivl = p.ivl(), last = p.data[p.data.length - 1], rem = last.time + ivl - now;
        /* فريمات يوم وأكبر لغير الكريبتو: وقت الإغلاق بيختلف حسب السوق، فمنعرضش رقم غلط */
        if ((ivl >= 86400 && !isCrypto(p)) || rem > ivl + 5 || rem < -120) { el.hidden = true; return; }
        const y = p.p2y(last.close), sz = p.plotSize(), aw = wrap.clientWidth - sz.w;
        if (y == null || aw < 30) { el.hidden = true; return; }
        el.hidden = false; el.textContent = fmt(rem); el.className = 'cdn ' + (last.close >= last.open ? 'up' : 'dn');
        el.style.width = Math.max(40, aw - 6) + 'px'; el.style.left = (sz.w + 2) + 'px'; el.style.top = Math.min(wrap.clientHeight - 40, Math.max(2, y + 10)) + 'px';
      } catch (e) {}
    });
  }
  setInterval(tick, 1000); setTimeout(tick, 400);
  const _r = Pane.prototype.render; Pane.prototype.render = function () { const r = _r.apply(this, arguments); try { tick(); } catch (e) {} return r; };
})();

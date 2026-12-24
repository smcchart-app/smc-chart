/* أنواع الشارت: شموع / رينكو / رينج / بوينت آند فيجر (P&F) — تحويلات على الشموع الأساسية (this.raw).
   حجم الطوبة/البوكس تلقائي من ATR(14) الأخير. P&F باتجاهين X(صاعد)/O(هابط) بانعكاس 3 بوكسات.
   ملاحظة: الأنواع الاصطناعية أوقاتها تقريبية (متتابعة متزايدة) والرينكو/الرينج بيتحدثوا لحظيًا من آخر سعر. */
(function () {
  S.ctype = store.get('ctype', 'candle');
  const TYPES = { candle: 'شموع', ha: 'هايكن آشي', line: 'خط', area: 'مساحة', renko: 'رينكو', range: 'رينج', pnf: 'P&F' };
  const LINELIKE = { line: 1, area: 1 };

  function renko(cs, size) {
    const out = []; if (!cs.length || !(size > 0)) return out;
    let base = cs[0].close, t = cs[0].time;
    for (const c of cs) {
      const p = c.close;
      while (Math.abs(p - base) >= size) {
        const dir = p > base ? 1 : -1, o = base, cl = base + dir * size;
        t = Math.max(t + 1, c.time);
        out.push({ time: t, open: o, high: Math.max(o, cl), low: Math.min(o, cl), close: cl, volume: 0 });
        base = cl;
      }
    }
    return out;
  }
  function rangeBars(cs, size) {
    const out = []; if (!cs.length || !(size > 0)) return out;
    let cur = null, t = cs[0].time;
    for (const c of cs) {
      const p = c.close;
      if (!cur) { cur = { time: c.time, open: p, high: p, low: p, close: p, volume: 0 }; continue; }
      const dir = p >= cur.open ? 1 : -1;
      while (Math.abs(p - cur.open) >= size) {
        const cl = cur.open + dir * size;
        cur.high = Math.max(cur.high, Math.max(cur.open, cl)); cur.low = Math.min(cur.low, Math.min(cur.open, cl)); cur.close = cl;
        t = Math.max(t + 1, c.time); cur.time = t; out.push(cur);
        cur = { time: t, open: cl, high: cl, low: cl, close: cl, volume: 0 };
      }
      cur.high = Math.max(cur.high, p); cur.low = Math.min(cur.low, p); cur.close = p;
    }
    if (cur && cur.high >= cur.low) { t = Math.max(t + 1, cur.time); cur.time = t; out.push(cur); }
    return out;
  }
  function pnf(cs, box, rev) {
    const out = []; if (!cs.length || !(box > 0)) return out;
    let dir = 0, ext = cs[0].close, t = cs[0].time;
    const push = (d, lvl, tt) => { t = Math.max(t + 1, tt); out.push({ time: t, open: d > 0 ? lvl - box : lvl + box, close: lvl, high: d > 0 ? lvl : lvl + box, low: d > 0 ? lvl - box : lvl, volume: 0 }); };
    for (const c of cs) {
      const p = c.close;
      if (dir >= 0) while (p >= ext + box) { ext += box; dir = 1; push(1, ext, c.time); }
      if (dir <= 0) while (p <= ext - box) { ext -= box; dir = -1; push(-1, ext, c.time); }
      if (dir === 1 && p <= ext - rev * box) { dir = -1; ext -= box; push(-1, ext, c.time); while (p <= ext - box) { ext -= box; push(-1, ext, c.time); } }
      else if (dir === -1 && p >= ext + rev * box) { dir = 1; ext += box; push(1, ext, c.time); while (p >= ext + box) { ext += box; push(1, ext, c.time); } }
    }
    return out;
  }

  function heikin(cs) {
    const out = []; let prev = null;
    for (const c of cs) {
      const close = (c.open + c.high + c.low + c.close) / 4;
      const open = prev ? (prev.open + prev.close) / 2 : (c.open + c.close) / 2;
      const bar = { time: c.time, open, high: Math.max(c.high, open, close), low: Math.min(c.low, open, close), close, volume: c.volume || 0 };
      out.push(bar); prev = bar;
    }
    return out;
  }

  Pane.prototype.applyCtype = function (cs) {
    const t = this.ctype || S.ctype || 'candle';
    if (t === 'candle' || !cs || !cs.length) return cs;
    if (t === 'ha') { try { return heikin(cs); } catch (e) { return cs; } }
    if (LINELIKE[t]) return cs;
    const A = SMC.atr(cs), a = A[A.length - 1];
    if (!(a > 0)) return cs;
    try {
      if (t === 'renko') return renko(cs, a);
      if (t === 'range') return rangeBars(cs, a);
      if (t === 'pnf') return pnf(cs, a / 2, 3);
    } catch (e) {}
    return cs;
  };

  /* ---- خط / مساحة: سيريس تاني فوق الشموع المخفية (الشموع تفضل موجودة عشان المؤشرات والرسم والسكيل) ---- */
  Pane.prototype.setPriceType = function (t) {
    const want = LINELIKE[t] ? t : 'candle';
    if (this._pt !== want) {
      if (this._ptS) { try { this.chart.removeSeries(this._ptS); } catch (e) {} this._ptS = null; }
      this._pt = want;
      if (want === 'candle') this.series.applyOptions({ visible: true });
      else {
        this.series.applyOptions({ visible: false });
        this._ptS = want === 'area'
          ? this.chart.addAreaSeries({ lineColor: '#2962ff', topColor: 'rgba(41,98,255,.28)', bottomColor: 'rgba(41,98,255,.02)', lineWidth: 2, priceLineVisible: false, lastValueVisible: true })
          : this.chart.addLineSeries({ color: '#2962ff', lineWidth: 2, priceLineVisible: false, lastValueVisible: true });
      }
    }
    if (this._ptS) this._ptS.setData((this.data || []).map((d) => ({ time: d.time, value: d.close })));
  };
  const _ra = Pane.prototype.refreshAll;
  Pane.prototype.refreshAll = function () { _ra.call(this); try { this.setPriceType(this.ctype || S.ctype); } catch (e) {} };
  const _tk = Pane.prototype.tick;
  Pane.prototype.tick = function (c) {
    _tk.call(this, c);
    try { const l = this.data && this.data[this.data.length - 1]; if (this._ptS && l) this._ptS.update({ time: l.time, value: l.close }); } catch (e) {}
  };

  /* زرار نوع الشارت بجانب زرار الفريم */
  const tfs = document.getElementById('tfs'); if (!tfs) return;
  const b = document.createElement('button'); b.className = 'tb'; b.id = 'ctBtn'; b.title = 'نوع الشارت';
  const m = document.createElement('div'); m.id = 'ctMenu'; m.hidden = true; document.body.appendChild(m);
  Object.keys(TYPES).forEach((k) => { const it = document.createElement('button'); it.dataset.ct = k; it.textContent = TYPES[k]; it.onclick = () => { m.hidden = true; S.ctype = k; store.set('ctype', k); S.panes.forEach((p) => { p.ctype = k; p.load(); }); sync(); }; m.appendChild(it); });
  function sync() { b.textContent = (TYPES[S.ctype] || 'شموع') + ' ▾'; [...m.children].forEach((x) => x.classList.toggle('on', x.dataset.ct === S.ctype)); }
  b.onclick = (e) => { e.stopPropagation(); const r = b.getBoundingClientRect(); m.style.top = (r.bottom + 4) + 'px'; m.style.left = Math.max(4, Math.min(r.left, window.innerWidth - 130)) + 'px'; m.hidden = !m.hidden; };
  document.addEventListener('click', (e) => { if (!m.hidden && !m.contains(e.target) && e.target !== b) m.hidden = true; });
  tfs.appendChild(b);
  S.panes.forEach((p) => { p.ctype = S.ctype; });
  sync();
})();

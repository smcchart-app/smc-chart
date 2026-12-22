/* SMC Master — مؤشر واحد مجمع من قواعد الكورس المدروسة (دروس 5-16، 21-24):
   هيكل معتمد بالانديوسمنت + BOS/CHoCH بالإغلاق + سيولة EQH/EQL + FVG + أوردر بلوك بشروطه الثلاثة (من smc.js)
   + أوردر فلو (درس 14) + الفليب (15-16) + نموذج سحب السيولة المكوِّن لأوردر بلوك (22/24)
   + الأوردر بلوك المرتبط بكسر هيكل = قوي جدًا (12) + خطوط المدى الداخلي (6) + اتجاه الفريم الأعلى (9).
   علامات فقط، مش إشارات شراء/بيع. */
(function () {
  const DEF = { on: false, of: true, flip: true, sweep: true, range: true, htf: true, span: 40 };
  S.mst = Object.assign({}, DEF, store.get('mst', {})); const saveMst = () => store.set('mst', S.mst);

  function computeMaster(c, o) {
    const n = c.length, out = { ofs: [], flips: [], sweeps: [] };
    /* v90: كل منطقة ليها مدى أقصى (سبان) من شمعتها — مفيش منطقة ممدودة لآخر الشارت */
    const SPAN = Math.max(10, Math.min(400, S.mst.span || 40));
    const cap = (from, end) => Math.min(end == null ? n - 1 : end, from + SPAN);
    if (n < 30 || !o) return out;
    const A = SMC.atr(c);
    /* أوردر فلو من القمم/القيعان المعتمدة (درس 14) */
    const H = o.points.filter((p) => p.type === 'H'), L = o.points.filter((p) => p.type === 'L');
    for (const e of o.events) {
      if (e.dir === 1) {
        const lows = L.filter((l) => l.idx <= e.from); if (!lows.length) continue; const low = lows[lows.length - 1];
        const highs = H.filter((h) => h.idx < low.idx); if (!highs.length) continue; const hi = highs[highs.length - 1];
        let end = n - 1, dead = false; for (let k = e.to + 1; k < n; k++) if (c[k].close < low.price) { end = k; dead = true; break; }
        out.ofs.push({ dir: 1, top: hi.price, bottom: low.price, from: hi.idx, at: e.to, end: cap(hi.idx, end), dead });
      } else {
        const highs = H.filter((h) => h.idx <= e.from); if (!highs.length) continue; const hi = highs[highs.length - 1];
        const lows = L.filter((l) => l.idx < hi.idx); if (!lows.length) continue; const low = lows[lows.length - 1];
        let end = n - 1, dead = false; for (let k = e.to + 1; k < n; k++) if (c[k].close > hi.price) { end = k; dead = true; break; }
        out.ofs.push({ dir: -1, top: hi.price, bottom: low.price, from: low.idx, at: e.to, end: cap(low.idx, end), dead });
      }
    }
    out.ofs = [...out.ofs.filter((z) => z.dir === 1).slice(-2), ...out.ofs.filter((z) => z.dir === -1).slice(-2)];
    /* الفليب: مستوى قوي ارتد منه السعر ثم كسره بإغلاق (دروس 15-16) */
    for (let i = 1; i < n - 4; i++) {
      const p = c[i - 1], x = c[i];
      const grabB = x.low < p.low && x.close >= p.low && x.close <= p.high, imbB = c[i + 1].low > p.high || c[i + 2].low > x.high;
      if (grabB || imbB) {
        let touched = -1; for (let k = i + 3; k < n; k++) if (c[k].low <= x.high) { touched = k; break; }
        if (touched > 0) { let viol = -1; for (let k = touched + 1; k < n; k++) { if (c[k].close < x.low) { viol = k; break; } if (c[k].close > x.high && c[k].low > x.high) {} }
          if (viol > 0) { let end = n - 1; for (let k = viol + 1; k < n; k++) if (c[k].close > x.high) { end = k; break; } out.flips.push({ dir: -1, top: x.high, bottom: x.low, from: viol, zone: i, end: cap(viol, end) }); } }
      }
      const grabS = x.high > p.high && x.close <= p.high && x.close >= p.low, imbS = c[i + 1].high < p.low || c[i + 2].high < x.low;
      if (grabS || imbS) {
        let touched = -1; for (let k = i + 3; k < n; k++) if (c[k].high >= x.low) { touched = k; break; }
        if (touched > 0) { let viol = -1; for (let k = touched + 1; k < n; k++) if (c[k].close > x.high) { viol = k; break; }
          if (viol > 0) { let end = n - 1; for (let k = viol + 1; k < n; k++) if (c[k].close < x.low) { end = k; break; } out.flips.push({ dir: 1, top: x.high, bottom: x.low, from: viol, zone: i, end: cap(viol, end) }); } }
      }
    }
    out.flips = [...out.flips.filter((z) => z.dir === 1).slice(-2), ...out.flips.filter((z) => z.dir === -1).slice(-2)];
    /* نموذج سحب السيولة المكوِّن لأوردر بلوك (دروس 22/24): ذيل يسحب قمة/قاع بسيط + FVG مع الشمعة الثالثة */
    for (let i = 3; i < n - 2; i++) {
      for (let j = i - 1; j >= Math.max(1, i - 6); j--) {
        if (c[j].high > c[j - 1].high && c[j].high > c[j + 1].high && c[i].high > c[j].high && c[i].close < c[j].high) {
          if (c[i + 2].high < c[i].low) { let end = n - 1, dead = false; for (let k = i + 3; k < n; k++) if (c[k].close > c[i].high) { end = k; dead = true; break; } if (!dead) out.sweeps.push({ dir: -1, idx: i, top: c[i].high, bottom: c[i].low, swept: c[j].high, jidx: j, end: cap(i, end) }); }
          break;
        }
      }
      for (let j = i - 1; j >= Math.max(1, i - 6); j--) {
        if (c[j].low < c[j - 1].low && c[j].low < c[j + 1].low && c[i].low < c[j].low && c[i].close > c[j].low) {
          if (c[i + 2].low > c[i].high) { let end = n - 1, dead = false; for (let k = i + 3; k < n; k++) if (c[k].close < c[i].low) { end = k; dead = true; break; } if (!dead) out.sweeps.push({ dir: 1, idx: i, top: c[i].high, bottom: c[i].low, swept: c[j].low, jidx: j, end: cap(i, end) }); }
          break;
        }
      }
    }
    out.sweeps = [...out.sweeps.filter((z) => z.dir === 1).slice(-2), ...out.sweeps.filter((z) => z.dir === -1).slice(-2)];
    /* الأوردر بلوك المرتبط بكسر هيكل = قوي جدًا (درس 12) */
    out.strongObs = (o.obs || []).filter((ob) => o.events.some((e) => e.dir === ob.dir && e.to >= ob.idx && e.to <= ob.idx + 25)).map((ob) => ob.idx);
    return out;
  }

  /* حساب مع كاش */
  { const _rs = Pane.prototype.runSMC;
    Pane.prototype.runSMC = function () {
      _rs.apply(this, arguments);
      if (!S.mst.on) { this.mst = null; return; }
      const key = this.data.length + '|' + (this.data[this.data.length - 1] || {}).time;
      if (this._mstKey !== key) { this._mstKey = key; try { this.mst = computeMaster(this.data, this.smc); } catch (e) { this.mst = null; } }
      if (S.mst.htf) { const k2 = symKey(this.sym) + '|' + this.tf; if (this._mstHtfKey !== k2) { this._mstHtfKey = k2; const htf = this.tf === '1d' ? '1w' : '1d'; loadCandles(this.sym, htf).then((r) => { try { this._mstHtf = SMC.computeSMC(r.candles).trend; } catch (e) { this._mstHtf = 0; } this.sig = null; }).catch(() => { this._mstHtf = 0; }); } }
    }; }

  /* الرسم */
  { const _ds = Pane.prototype.drawSMC;
    Pane.prototype.drawSMC = function (ctx, ps) {
      _ds.apply(this, arguments);
      if (!S.mst.on || !this.mst || !this.data.length) return;
      const m = this.mst, ts = this.chart.timeScale(), X = (i) => ts.logicalToCoordinate(i), Y = (p) => this.series.priceToCoordinate(p);
      const bs = ts.options().barSpacing || 8, right = X(this.data.length - 1) + bs / 2;
      const lab = (t, x, y, col, bg) => { if (S.smc.labels === false || bs < 3.5) return; ctx.font = '600 9px sans-serif'; const w = ctx.measureText(t).width + 5; if (bg) { ctx.fillStyle = 'rgba(19,23,34,.85)'; ctx.fillRect(x - w / 2, y - 6, w, 12); } ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y); };
      const zone = (z, col, alpha, t) => { const x1 = X(z.from), x2 = Math.min(right, X(z.end) == null ? right : X(z.end)), y1 = Y(z.top), y2 = Y(z.bottom); if (x1 == null || y1 == null || y2 == null) return; ctx.fillStyle = hexA(col, alpha); ctx.fillRect(x1, y1, x2 - x1, y2 - y1); ctx.strokeStyle = hexA(col, 0.75); ctx.lineWidth = 1; ctx.setLineDash([4, 3]); ctx.strokeRect(x1, y1, x2 - x1, y2 - y1); ctx.setLineDash([]); if (t) lab(t, Math.max(x1 + 22, 26), Math.min(y1, y2) + 7, col); };
      if (S.mst.of) for (const z of m.ofs) zone(z, z.dir > 0 ? '#26a69a' : '#ef5350', 0.10, 'أوردر فلو');
      if (S.mst.flip) for (const z of m.flips) zone(z, '#ffd54f', 0.13, 'فليب ' + (z.dir > 0 ? '▲' : '▼'));
      if (S.mst.sweep) for (const z of m.sweeps) { zone(z, '#ab47bc', 0.16, 'سيولة+OB'); const xs = X(z.jidx), ys = Y(z.swept); if (xs != null && ys != null) { ctx.strokeStyle = '#ab47bc'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(xs, ys); ctx.lineTo(X(z.idx) || xs, ys); ctx.stroke(); lab('$', (xs + (X(z.idx) || xs)) / 2, ys + (z.dir > 0 ? 9 : -9), '#ce93d8'); } }
      if (S.mst.range && this.smc) { const lh = this.smc.lastHigh, ll = this.smc.lastLow; ctx.setLineDash([2, 4]); ctx.lineWidth = 1;
        if (lh && !lh.done) { const x1 = X(lh.idx), y = Y(lh.price); if (x1 != null && y != null) { ctx.strokeStyle = '#ef5350'; ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(right, y); ctx.stroke(); lab('قمة رئيسية', right - 30, y - 8, '#ef5350', true); } }
        if (ll && !ll.done) { const x1 = X(ll.idx), y = Y(ll.price); if (x1 != null && y != null) { ctx.strokeStyle = '#26a69a'; ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(right, y); ctx.stroke(); lab('قاع رئيسي', right - 30, y + 9, '#26a69a', true); } }
        ctx.setLineDash([]); }
      if (S.mst.htf && this._mstHtf != null) { const t = this._mstHtf, txt = 'الفريم الأعلى: ' + (t > 0 ? 'صاعد' : t < 0 ? 'هابط' : 'عرضي/غير واضح'); ctx.font = '600 10px sans-serif'; const w = ctx.measureText(txt).width + 12; ctx.fillStyle = 'rgba(19,23,34,.85)'; ctx.fillRect(6, 22, w, 18); ctx.fillStyle = t > 0 ? '#26a69a' : t < 0 ? '#ef5350' : '#b2b5be'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 12, 31); }
      /* تمييز الأوردر بلوك القوي جدًا (درس 12) */
      if (m.strongObs && this.smc) { const span = Math.max(10, Math.min(400, S.mst.span || 40)); for (const ob of this.smc.obs) { if (!m.strongObs.includes(ob.idx)) continue; const x1 = X(ob.idx), y1 = Y(ob.top), y2 = Y(ob.bottom); if (x1 == null || y1 == null) continue; const xe = Math.min(right, X(Math.min(this.data.length - 1, ob.idx + span)) == null ? right : X(Math.min(this.data.length - 1, ob.idx + span))); ctx.strokeStyle = ob.dir > 0 ? '#26a69a' : '#ef5350'; ctx.lineWidth = 2; ctx.strokeRect(x1, y1, Math.max(2, xe - x1), y2 - y1); lab('قوي جدًا ★★', Math.max(x1 + 34, 34), Math.max(y1, y2) + 12, '#ffd54f', true); } }
    }; }

  /* زرار التشغيل */
  const btn = document.createElement('button'); btn.id = 'btnMst'; btn.className = 'tb'; btn.textContent = '🎓 ماستر'; btn.title = 'SMC Master — كل قواعد الكورس في مؤشر واحد (علامات فقط)'; btn.classList.toggle('on', S.mst.on);
  const bs = $('#btnSMC'); bs.parentNode.insertBefore(btn, bs.nextSibling);
  btn.onclick = () => { S.mst.on = !S.mst.on; saveMst(); S.panes.forEach((p) => { p.runSMC(); p.sig = null; }); btn.classList.toggle('on', S.mst.on); };
  S.panes.forEach((p) => { try { p.runSMC(); } catch (e) {} });
})();

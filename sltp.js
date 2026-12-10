/* مناطق وقف الخسارة والأهداف (SL / Heavy SL / TP1..TP5) — استراتيجية منفصلة عن "استراتيجيتي" وSMC وماستر.
   قواعد افتراضية معلنة (المستخدم أرسل الشكل فقط بلا قواعد دخول):
   - الدخول: أول لمسة لأوردر بلوك فعّال (نفس شروط الكورس: شرطان من ثلاثة + فلتر الاتجاه) بعد تكوّنه.
   - سعر الدخول: حافة الأوردر بلوك القريبة من السعر.
   - وقف الخسارة SL: خلف الطرف البعيد للأوردر بلوك + سمّانة 0.25 ATR.
   - Heavy SL: ضعف مسافة الوقف (منطقة وقف أوسع).
   - الأهداف TP1..TP5: مضاعفات المخاطرة 1R إلى 5R من سعر الدخول.
   - المنطقة تمتد من شمعة الدخول حتى أول إصابة (SL أو TP5) أو حافة الشارت للصفقات المفتوحة.
   علامات بصرية فقط، مش إشارات شراء/بيع. */
(function () {
  const DEF = { on: false };
  S.sltp = Object.assign({}, DEF, store.get('sltp', {})); const saveSltp = () => store.set('sltp', S.sltp);

  function computeSLTP(c) {
    const n = c.length, out = [];
    if (n < 30) return out;
    const A = SMC.atr(c);
    /* اتجاه لحظي من أحداث الهيكل (نفس منطق smc.js) */
    const minorLow = (h, floor) => { for (let j = h - 1; j > floor; j--) if (c[j].low < c[j - 1].low && c[j].low <= c[j + 1].low) return j; return floor; };
    const minorHigh = (l, floor) => { for (let j = l - 1; j > floor; j--) if (c[j].high > c[j - 1].high && c[j].high >= c[j + 1].high) return j; return floor; };
    let phase = 1, floor = 0, cand = 0, ind = 0, trend = 0, lastH = null, lastL = null;
    const trendAt = new Array(n).fill(0);
    for (let i = 1; i < n; i++) {
      if (phase === 1) {
        if (c[i].high > c[cand].high) { cand = i; ind = minorLow(cand, floor); }
        else if (ind >= 0 && ind < cand && c[i].low < c[ind].low) { const p = { type: 'H', idx: cand, price: c[cand].high, at: i, done: false }; lastH = p; phase = -1; floor = cand; cand = cand + 1; for (let k = cand; k <= i; k++) if (c[k].low < c[cand].low) cand = k; ind = minorHigh(cand, floor); }
      } else {
        if (c[i].low < c[cand].low) { cand = i; ind = minorHigh(cand, floor); }
        else if (ind >= 0 && ind < cand && c[i].high > c[ind].high) { const p = { type: 'L', idx: cand, price: c[cand].low, at: i, done: false }; lastL = p; phase = 1; floor = cand; cand = cand + 1; for (let k = cand; k <= i; k++) if (c[k].high > c[cand].high) cand = k; ind = minorLow(cand, floor); }
      }
      if (lastH && !lastH.done && i > lastH.at) { if (c[i].close > lastH.price) { lastH.done = true; trend = 1; } }
      if (lastL && !lastL.done && i > lastL.at) { if (c[i].close < lastL.price) { lastL.done = true; trend = -1; } }
      trendAt[i] = trend;
    }
    /* مرشحو الأوردر بلوك (شرطان من ثلاثة + الاتجاه) مع الاحتفاظ بتاريخ أطول */
    const cands = [];
    for (let i = 1; i < n - 3; i++) {
      const p = c[i - 1], x = c[i];
      { const grab = x.low < p.low && x.close >= p.low && x.close <= p.high, imb = c[i + 1].low > p.high || c[i + 2].low > x.high;
        if ((grab || imb) && trendAt[i] >= 0) { let maxH = 0; for (let k = i + 1; k <= Math.min(n - 1, i + 5); k++) maxH = Math.max(maxH, c[k].high);
          if (maxH > x.high + 0.5 * A[i]) cands.push({ dir: 1, idx: i, top: x.high, bottom: x.low }); } }
      { const grab = x.high > p.high && x.close <= p.high && x.close >= p.low, imb = c[i + 1].high < p.low || c[i + 2].high < x.low;
        if ((grab || imb) && trendAt[i] <= 0) { let minL = Infinity; for (let k = i + 1; k <= Math.min(n - 1, i + 5); k++) minL = Math.min(minL, c[k].low);
          if (minL < x.low - 0.5 * A[i]) cands.push({ dir: -1, idx: i, top: x.high, bottom: x.low }); } }
    }
    /* بناء الصفقات: دخول عند أول لمسة، ثم محاكاة الإصابات */
    for (const ob of cands) {
      let k = -1;
      for (let j = ob.idx + 3; j < n; j++) { if (ob.dir > 0 ? c[j].low <= ob.top : c[j].high >= ob.bottom) { k = j; break; } }
      if (k < 0) continue;
      const buf = 0.25 * A[ob.idx];
      const entry = ob.dir > 0 ? ob.top : ob.bottom;
      const sl = ob.dir > 0 ? ob.bottom - buf : ob.top + buf;
      const R = Math.abs(entry - sl); if (!(R > 0)) continue;
      const hsl = ob.dir > 0 ? entry - 2 * R : entry + 2 * R;
      const tps = [1, 2, 3, 4, 5].map((m) => ob.dir > 0 ? entry + m * R : entry - m * R);
      let end = n - 1, stopped = false, hit = 0, open = true;
      for (let j = k; j < n; j++) {
        if (ob.dir > 0) {
          if (c[j].low <= sl) { end = j; stopped = true; open = false; break; }
          while (hit < 5 && c[j].high >= tps[hit]) hit++;
          if (hit >= 5) { end = j; open = false; break; }
        } else {
          if (c[j].high >= sl) { end = j; stopped = true; open = false; break; }
          while (hit < 5 && c[j].low <= tps[hit]) hit++;
          if (hit >= 5) { end = j; open = false; break; }
        }
      }
      out.push({ dir: ob.dir, at: k, end, entry, sl, hsl, tps, hit, stopped, open });
    }
    /* صفقة واحدة لكل (اتجاه، شمعة دخول): الأقرب لسعر اللمسة لتفادي تكدس المناطق */
    out.sort((a, b) => a.at - b.at || a.dir - b.dir || (a.dir > 0 ? b.entry - a.entry : a.entry - b.entry));
    const dedup = [];
    for (const t of out) { const l = dedup[dedup.length - 1]; if (l && l.at === t.at && l.dir === t.dir) continue; dedup.push(t); }
    return dedup.slice(-2); /* آخر إشارتين فقط عشان الشكل يفضل نظيف */
  }

  /* حساب مع كاش */
  { const _rs = Pane.prototype.runSMC;
    Pane.prototype.runSMC = function () {
      _rs.apply(this, arguments);
      if (!S.sltp.on) { this.sltp = null; return; }
      const key = this.data.length + '|' + (this.data[this.data.length - 1] || {}).time;
      if (this._sltpKey !== key) { this._sltpKey = key; try { this.sltp = computeSLTP(this.data); } catch (e) { this.sltp = null; } }
    }; }

  /* الرسم */
  { const _ds = Pane.prototype.drawSMC;
    Pane.prototype.drawSMC = function (ctx, ps) {
      _ds.apply(this, arguments);
      if (!S.sltp.on || !this.sltp || !this.data.length) return;
      const ts = this.chart.timeScale(), X = (i) => ts.logicalToCoordinate(i), Y = (p) => this.series.priceToCoordinate(p);
      const bs = ts.options().barSpacing || 8, right = X(this.data.length - 1) + bs / 2;
      const G = '#26a69a', R = '#ef5350';
      const W = (ts.width && ts.width()) || 1e9;
      const tag = (t, x, y, col, dim) => { if (y == null || x == null) return; ctx.font = '600 9px sans-serif'; const w = ctx.measureText(t).width + 8; if (x + 4 + w > W) x = W - 4 - w; ctx.globalAlpha = dim ? 0.45 : 1; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 4, y - 5.5); ctx.lineTo(x + 4 + w, y - 5.5); ctx.lineTo(x + 4 + w, y + 5.5); ctx.lineTo(x + 4, y + 5.5); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(t, x + 5, y); };
      for (let ti = 0; ti < this.sltp.length; ti++) {
        const tr = this.sltp[ti], old = ti < this.sltp.length - 1; /* الأقدم باهت */
        const x1 = X(tr.at); if (x1 == null) continue;
        const x2raw = tr.open ? right : X(tr.end); const x2 = x2raw == null ? right : Math.max(x2raw, x1 + 30);
        const yE = Y(tr.entry), ySL = Y(tr.sl), yHSL = Y(tr.hsl), yT5 = Y(tr.tps[4]);
        if (yE == null || ySL == null || yHSL == null || yT5 == null) continue;
        const k = old ? 0.45 : 1; /* معامل البهتان */
        /* منطقة الأهداف: من الدخول حتى TP5 */
        ctx.fillStyle = hexA(G, 0.08 * k); ctx.fillRect(x1, Math.min(yE, yT5), x2 - x1, Math.abs(yT5 - yE));
        /* منطقة الوقف: من الدخول حتى SL، ثم Heavy SL باهتة */
        ctx.fillStyle = hexA(R, 0.10 * k); ctx.fillRect(x1, Math.min(yE, ySL), x2 - x1, Math.abs(ySL - yE));
        ctx.fillStyle = hexA(R, 0.05 * k); ctx.fillRect(x1, Math.min(ySL, yHSL), x2 - x1, Math.abs(yHSL - ySL));
        /* حد الدخول */
        ctx.strokeStyle = hexA('#8a91a0', 0.8 * k); ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(x1, yE); ctx.lineTo(x2, yE); ctx.stroke(); ctx.setLineDash([]);
        /* الوسوم: تباعد رأسي أدنى 12px لمنع التداخل، الهدف المصاب مكتمل وغير المصاب باهت */
        const labels = [];
        for (let m = 0; m < 5; m++) labels.push({ t: 'TP' + (m + 1), y: Y(tr.tps[m]), col: G, dim: old || tr.hit < m + 1 });
        labels.push({ t: 'SL', y: ySL, col: R, dim: old });
        labels.push({ t: 'Heavy SL', y: yHSL, col: R, dim: true });
        labels.sort((a, b) => a.y - b.y);
        for (let m = 1; m < labels.length; m++) if (labels[m].y < labels[m - 1].y + 12) labels[m].y = labels[m - 1].y + 12;
        for (const lb of labels) tag(lb.t, x1, lb.y, lb.col, lb.dim);
        /* نتيجة الصفقة عند نهاية المنطقة */
        const res = tr.open ? 'مفتوحة' : tr.stopped ? '✕ SL' : '✓ TP' + tr.hit;
        const ry = tr.dir > 0 ? Math.min(yT5, yE) - 8 : Math.max(yT5, yE) + 8;
        ctx.font = '600 9px sans-serif'; const w2 = ctx.measureText(res).width + 10;
        ctx.fillStyle = 'rgba(19,23,34,.85)'; ctx.fillRect(x2 - w2, ry - 6, w2, 12);
        ctx.fillStyle = tr.open ? '#b2b5be' : tr.stopped ? R : G; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(res, x2 - w2 / 2, ry);
      }
    }; }

  /* زرار التشغيل */
  const btn = document.createElement('button'); btn.id = 'btnSltp'; btn.className = 'tb'; btn.textContent = '🎯 أهداف';
  btn.title = 'مناطق وقف الخسارة والأهداف: دخول عند أول لمسة لأوردر بلوك، الأهداف 1R-5R (علامات فقط)'; btn.classList.toggle('on', S.sltp.on);
  const bm = document.getElementById('btnMst') || document.getElementById('btnSMC');
  bm.parentNode.insertBefore(btn, bm.nextSibling);
  btn.onclick = () => { S.sltp.on = !S.sltp.on; saveSltp(); S.panes.forEach((p) => { p.runSMC(); p.sig = null; }); btn.classList.toggle('on', S.sltp.on); };
  S.panes.forEach((p) => { try { p.runSMC(); } catch (e) {} });
})();

/* لوحة اختبار الاستراتيجيات (قسم منفرد). بتشتغل على الشموع المحملة في الشارت النشط. استكشاف مش نصيحة مالية. */
(function () {
  const I = window.IND2, ema = I.ema, atrA = I.atrA, isn = I.isn;
  const hhP = (a, n) => { const o = new Array(a.length).fill(null); for (let i = n; i < a.length; i++) { let m = -Infinity; for (let j = i - n; j < i; j++) if (a[j] > m) m = a[j]; o[i] = m; } return o; };
  const llP = (a, n) => { const o = new Array(a.length).fill(null); for (let i = n; i < a.length; i++) { let m = Infinity; for (let j = i - n; j < i; j++) if (a[j] < m) m = a[j]; o[i] = m; } return o; };
  function sim(d, S, p) {
    const cm = p.comm / 100, sl = p.slip / 100, n = d.length; let eq = p.cap, peak = eq, mdd = 0, pos = null; const trades = [];
    const close = (i, px, why) => { const ex = px * (1 - sl), pnl = (ex - pos.ep) * pos.q - (pos.ep + ex) * pos.q * cm; eq += pnl; peak = Math.max(peak, eq); mdd = Math.max(mdd, (peak - eq) / peak * 100); trades.push({ dir: 1, pnl, i0: pos.i, i1: i, ep: pos.ep, s0: pos.s0, xp: ex, why, pct: (ex - pos.ep) / pos.ep * 100 }); pos = null; };
    for (let i = 1; i < n; i++) {
      if (pos) { if (d[i].low <= pos.stop) { const gap = d[i].open < pos.stop; close(i, gap ? d[i].open : pos.stop, gap ? 'وقف (فجوة)' : 'وقف'); } else if (S.exit && S.exit(i)) close(i, d[i].close, 'خروج'); else if (S.trail && !isn(S.atr[i])) pos.stop = Math.max(pos.stop, d[i].close - S.trail * S.atr[i]); }
      if (!pos && !isn(S.atr[i]) && i < n - 1 && S.entry(i)) { const ep = d[i].close * (1 + sl), sd = S.sl * S.atr[i], stop = d[i].close - sd, rpu = sd + sl * d[i].close + (ep + stop) * cm + sl * stop, q = Math.min(eq * p.risk / 100 / rpu, eq * p.maxPos / 100 / ep); if (q > 0 && isFinite(q)) pos = { q, ep, stop, s0: stop, i }; }
    }
    return { trades, eq, mdd, open: pos };
  }
  const STR = {
    mine: { name: 'استراتيجيتي (Trend Filter Pro v2، ترجمة JS)', p: { fast: 50, slow: 200, adxMin: 20, sl: 2, trail: 3, useHtf: 0 }, lbl: { fast: 'EMA السريع', slow: 'EMA البطيء', adxMin: 'ADX الحد الأدنى', sl: 'وقف أولي x ATR', trail: 'وقف متحرك x ATR', useHtf: 'فلتر اليومي (1/0) يحتاج تحميل يومي' } },
    emax: { name: 'تقاطع EMA (لونج، خروج عند التقاطع العكسي)', p: { fast: 20, slow: 200, sl: 3 }, lbl: { fast: 'EMA السريع', slow: 'EMA البطيء', sl: 'وقف x ATR' },
      build(d, p) { const c = d.map((x) => x.close), f = ema(c, p.fast), s = ema(c, p.slow), at = atrA(d, 14); const ok = (i) => i >= p.slow && !isn(f[i]) && !isn(s[i]); return { atr: at, sl: p.sl, trail: 0, entry: (i) => ok(i) && ok(i - 1) && f[i] > s[i] && f[i - 1] <= s[i - 1], exit: (i) => f[i] < s[i] }; } },
    donch: { name: 'كسر Donchian (لونج)', p: { n: 20, m: 20, sl: 2 }, lbl: { n: 'كسر أعلى N شمعة', m: 'خروج عند كسر أدنى M', sl: 'وقف x ATR' },
      build(d, p) { const c = d.map((x) => x.close), H = hhP(d.map((x) => x.high), p.n), L = llP(d.map((x) => x.low), p.m), at = atrA(d, 14); return { atr: at, sl: p.sl, trail: 0, entry: (i) => H[i] != null && c[i] > H[i], exit: (i) => L[i] != null && c[i] < L[i] }; } },
  };
  const COM = { cap: 100000, risk: 1, maxPos: 100, comm: 0.1, slip: 0.05 }, COML = { cap: 'رصيد البداية', risk: 'مخاطرة % للصفقة', maxPos: 'أقصى حجم % من الرصيد', comm: 'عمولة % لكل جهة', slip: 'انزلاق % لكل جهة' };
  const saved = store.get('tester', {}); let cur = saved.cur || 'mine'; const P = {}; Object.keys(STR).forEach((k) => (P[k] = Object.assign({}, STR[k].p, (saved.P || {})[k]))); const C = Object.assign({}, COM, saved.C);
  const sv = () => store.set('tester', { cur, P, C });

  function run() {
    const pane = S.act; if (!pane || !pane.data.length) return null; const d = pane.data, par = Object.assign({}, C, P[cur]);
    if (cur === 'mine') {
      const reg = I.REG.find((r) => r.id === 'mine'); const out = I.runMine(d, Object.assign({}, reg.p, { fast: par.fast, slow: par.slow, adxMin: par.adxMin, sl: par.sl, trail: par.trail, useHtf: par.useHtf, risk: C.risk, maxPos: C.maxPos, comm: C.comm, slip: C.slip, cap: C.cap }), reg.c, { ivl: pane.ivl(), htf: par.useHtf ? pane.htfD() : null });
      const closed = (out.trades || []).filter((t) => !t.open); return { d, trades: closed, open: (out.trades || []).find((t) => t.open), notes: out.stats.slice(6), par };
    }
    const S0 = STR[cur].build(d, par); S0.sl = par.sl; const r = sim(d, S0, par); return { d, trades: r.trades, open: r.open, notes: [], par };
  }
  function stats(r) {
    const T = r.trades, cap = C.cap; let eq = cap, peak = cap, mdd = 0; const curve = [{ i: 0, v: cap }]; T.forEach((t) => { eq += t.pnl; peak = Math.max(peak, eq); mdd = Math.max(mdd, (peak - eq) / peak * 100); curve.push({ i: t.i1, v: eq }); });
    const w = T.filter((t) => t.pnl > 0), gp = w.reduce((s, t) => s + t.pnl, 0), gl = -T.filter((t) => t.pnl <= 0).reduce((s, t) => s + t.pnl, 0);
    return { n: T.length, win: T.length ? w.length / T.length * 100 : 0, pf: gl > 0 ? gp / gl : (T.length ? Infinity : 0), net: eq - cap, netPct: (eq - cap) / cap * 100, mdd, avg: T.length ? (eq - cap) / T.length : 0, avgW: w.length ? gp / w.length : 0, avgL: T.length - w.length ? gl / (T.length - w.length) : 0, curve };
  }
  const f2 = (v, k = 2) => (isFinite(v) ? v.toFixed(k) : '∞');
  function curveSvg(cv, nBars) { if (cv.length < 2) return '<div class="muted">مفيش صفقات كفاية لرسم المنحنى</div>'; const W = 320, H = 110, mn = Math.min(...cv.map((x) => x.v)), mx = Math.max(...cv.map((x) => x.v)), sp = mx - mn || 1; const pts = cv.map((x) => ((x.i / Math.max(1, nBars - 1)) * W).toFixed(1) + ',' + (H - 6 - (x.v - mn) / sp * (H - 12)).toFixed(1)).join(' '); const y0 = H - 6 - (C.cap - mn) / sp * (H - 12); return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:110px;background:#0e1220;border-radius:6px"><line x1="0" x2="${W}" y1="${y0}" y2="${y0}" stroke="#555a68" stroke-dasharray="3 3"/><polyline fill="none" stroke="#26a69a" stroke-width="1.8" points="${pts}"/></svg>`; }

  function openTester() {
    let ov = $('#tester'); if (!ov) { ov = document.createElement('div'); ov.id = 'tester'; document.body.appendChild(ov); }
    const pane = S.act; const hdr = pane ? `${pane.sym.s} · ${pane.tf} · ${pane.data.length} شمعة محملة` : 'مفيش شارت';
    const flds = (obj, lbl, key) => Object.keys(obj).map((k) => `<label class="lf">${lbl[k]}<input type="number" step="any" data-g="${key}" data-k="${k}" value="${obj[k]}"></label>`).join('');
    ov.hidden = false;
    ov.innerHTML = `<div class="th"><b>🧪 لوحة اختبار الاستراتيجيات</b><span class="muted" id="tInfo">${hdr}</span><span style="flex:1"></span><button class="btn" id="tX">إغلاق ✕</button></div><div class="tb2">
      <div class="muted">اختبار رجعي على الشموع المحملة في الشارت النشط (لونج بس). استكشاف مش نصيحة مالية، والنتايج السابقة مش ضمان. استراتيجيتي في المكتبة ما بتتغيرش من هنا.</div>
      <label class="lf">الاستراتيجية<select id="tSel">${Object.keys(STR).map((k) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${STR[k].name}</option>`).join('')}</select></label>
      <div class="ls2" id="tP">${flds(P[cur], STR[cur].lbl, 'P')}</div><div class="ls2">${flds(C, COML, 'C')}</div>
      <div class="row"><button class="btn" id="tRun">▶ شغّل الاختبار</button><button class="btn" id="tMore">⏪ حمّل تاريخ أطول (للكريبتو)</button></div>
      <div id="tOut"></div></div>`;
    $('#tX', ov).onclick = () => (ov.hidden = true);
    $('#tSel', ov).onchange = (e) => { cur = e.target.value; sv(); openTester(); };
    $$('input[data-g]', ov).forEach((i) => (i.onchange = () => { const v = parseFloat(i.value); if (!isFinite(v)) return; (i.dataset.g === 'P' ? P[cur] : C)[i.dataset.k] = v; sv(); }));
    $('#tMore', ov).onclick = async () => { const p = S.act; if (!p) return; if (p.sym.k !== 'c') { toast('التاريخ الأطول متاح للكريبتو بس (الأسهم محدودة من المصدر)'); return; } for (let k = 0; k < 5; k++) { try { await p.loadOlder(); } catch (e) { break; } } $('#tInfo', ov).textContent = `${p.sym.s} · ${p.tf} · ${p.data.length} شمعة محملة`; toast('اتحمّل ' + p.data.length + ' شمعة'); };
    $('#tRun', ov).onclick = () => {
      const r = run(); const out = $('#tOut', ov); if (!r) { out.innerHTML = '<div class="muted">افتح شارت الأول</div>'; return; }
      const s = stats(r), warn = [];
      if (s.n < 30) warn.push('عدد الصفقات (' + s.n + ') قليل: النتايج مش موثوقة إحصائيا. حمّل تاريخ أطول أو جرب فريم أصغر.');
      if (r.d.length < 500) warn.push('الشموع المحملة قليلة (' + r.d.length + ').');
      const card = (t, v, col) => `<div class="card"><small>${t}</small><b style="color:${col || '#d1d4dc'}">${v}</b></div>`;
      out.innerHTML = `<div class="cards">${card('الصفقات', s.n + (r.open ? ' (+1 مفتوحة)' : ''))}${card('نسبة الربح', f2(s.win, 0) + '%')}${card('Profit Factor', f2(s.pf), s.pf >= 1.3 ? '#26a69a' : s.pf < 1 ? '#ef5350' : '#ffb74d')}${card('صافي الربح', (s.net >= 0 ? '+' : '') + f2(s.net, 0) + ' (' + f2(s.netPct, 1) + '%)', s.net >= 0 ? '#26a69a' : '#ef5350')}${card('أقصى تراجع', f2(s.mdd, 1) + '%', '#ef5350')}${card('متوسط الربح/الخسارة', f2(s.avgW, 0) + ' / ' + f2(s.avgL, 0))}</div>
        ${curveSvg(s.curve, r.d.length)}${warn.concat(r.notes).map((w) => `<div class="muted" style="color:#ffb74d">⚠ ${w}</div>`).join('')}
        <div class="muted">نسبة الربح لوحدها مضللة: بص على Profit Factor والتراجع وعدد الصفقات. الأرقام بعد العمولة والانزلاق المدخلين، بدون فروق السعر الحقيقية.</div>
        <div class="tt"><div class="tr hd"><span>#</span><span>دخول</span><span>خروج</span><span>الربح</span><span>السبب</span></div>${r.trades.slice(-60).reverse().map((t, k) => `<div class="tr"><span>${r.trades.length - k}</span><span>${new Date(r.d[t.i0].time * 1000).toLocaleDateString('en-GB')} ${t.ep.toFixed(2)}</span><span>${new Date(r.d[t.i1].time * 1000).toLocaleDateString('en-GB')} ${(t.xp || 0).toFixed(2)}</span><span style="color:${t.pnl >= 0 ? '#26a69a' : '#ef5350'}">${t.pnl >= 0 ? '+' : ''}${t.pnl.toFixed(0)}</span><span>${t.why || ''}</span></div>`).join('')}</div>`;
    };
  }
  window.openTester = openTester;
  const b = document.createElement('button'); b.id = 'btnTest'; b.className = 'tb'; b.textContent = '🧪 اختبار'; const bl = $('#btnLib'); bl.parentNode.insertBefore(b, bl.nextSibling); b.onclick = openTester;
})();

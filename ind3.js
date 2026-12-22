/* v86 — دفعة أولى من مكتبة المؤشرات (مرحلة ١): متوسطات متحركة ومذبذبات خطية بس.
   المصدر: مراجعة مشروع TradeView Pro وإعادة الكتابة على مكتبتنا (مفيش أي كود واجهة أو بيانات منه).
   كل مؤشر بيتحسب جوه المتصفح من شموع الشارت. مفيش أي إشارات شراء/بيع هنا. */
(function () {
  const IND2 = window.IND2; if (!IND2 || !IND2.REG) return;
  const REG = IND2.REG, isn = IND2.isn, sma = IND2.sma, ema = IND2.ema, rma = IND2.rma, stdev = IND2.stdev;
  const col = (d, k) => d.map((x) => x[k]);
  const L = (a, c, w = 1.5, st = 0, extra) => Object.assign({ a, c, w, st }, extra || {});
  const add = (o) => REG.push(o);

  /* ---------- متوسطات ---------- */
  function wma(a, n) {
    const o = new Array(a.length).fill(null); n = Math.max(1, n | 0);
    const den = n * (n + 1) / 2;
    for (let i = n - 1; i < a.length; i++) {
      let s = 0, bad = false;
      for (let j = 0; j < n; j++) { const v = a[i - n + 1 + j]; if (isn(v)) { bad = true; break; } s += v * (j + 1); }
      if (!bad) o[i] = s / den;
    }
    return o;
  }
  function hma(a, n) {
    n = Math.max(2, n | 0);
    const half = Math.max(1, Math.round(n / 2)), sq = Math.max(1, Math.round(Math.sqrt(n)));
    const w1 = wma(a, half), w2 = wma(a, n);
    return wma(w1.map((v, i) => (isn(v) || isn(w2[i]) ? null : 2 * v - w2[i])), sq);
  }
  function dema(a, n) { const e1 = ema(a, n), e2 = ema(e1, n); return e1.map((v, i) => (isn(v) || isn(e2[i]) ? null : 2 * v - e2[i])); }
  function tema(a, n) { const e1 = ema(a, n), e2 = ema(e1, n), e3 = ema(e2, n); return e1.map((v, i) => (isn(v) || isn(e2[i]) || isn(e3[i]) ? null : 3 * v - 3 * e2[i] + e3[i])); }
  function vwma(d, n) {
    const o = new Array(d.length).fill(null); n = Math.max(1, n | 0);
    let pv = 0, vv = 0;
    for (let i = 0; i < d.length; i++) {
      const v = d[i].volume || 0;
      pv += d[i].close * v; vv += v;
      if (i >= n) { const ov = d[i - n].volume || 0; pv -= d[i - n].close * ov; vv -= ov; }
      if (i >= n - 1 && vv > 0) o[i] = pv / vv;
    }
    return o;
  }
  function kama(a, n, fast, slow) {
    const o = new Array(a.length).fill(null);
    n = Math.max(1, n | 0);
    const fsc = 2 / (fast + 1), ssc = 2 / (slow + 1);
    if (a.length <= n) return o;
    o[n - 1] = a[n - 1];
    for (let i = n; i < a.length; i++) {
      const ch = Math.abs(a[i] - a[i - n]);
      let vol = 0;
      for (let j = i - n + 1; j <= i; j++) vol += Math.abs(a[j] - a[j - 1]);
      const er = vol === 0 ? 0 : ch / vol, sc = Math.pow(er * (fsc - ssc) + ssc, 2);
      o[i] = o[i - 1] + sc * (a[i] - o[i - 1]);
    }
    return o;
  }
  function mcginley(a, n) {
    const o = new Array(a.length).fill(null);
    if (!a.length) return o;
    o[0] = a[0];
    for (let i = 1; i < a.length; i++) {
      const prev = o[i - 1] == null ? a[i] : o[i - 1];
      const ratio = prev === 0 ? 1 : a[i] / prev;
      o[i] = prev + (a[i] - prev) / Math.max(1, n * Math.pow(ratio, 4));
    }
    return o;
  }
  function alma(a, n, offset, sigma) {
    const o = new Array(a.length).fill(null); n = Math.max(2, n | 0);
    const m = offset * (n - 1), s = n / sigma, w = []; let norm = 0;
    for (let i = 0; i < n; i++) { const wt = Math.exp(-Math.pow(i - m, 2) / (2 * s * s)); w.push(wt); norm += wt; }
    for (let i = n - 1; i < a.length; i++) {
      let sum = 0, ok = true;
      for (let j = 0; j < n; j++) { const v = a[i - n + 1 + j]; if (isn(v)) { ok = false; break; } sum += v * w[j]; }
      if (ok) o[i] = sum / norm;
    }
    return o;
  }

  add({ id: 'wma', name: 'WMA (متوسط مرجح)', grp: 'o', p: { len: 20 }, lbl: { len: 'الفترة' }, c: { c: '#00bcd4' }, clbl: { c: 'اللون' },
    run: (d, p, C) => ({ lines: [L(wma(col(d, 'close'), p.len), C.c, 1.6)] }) });
  add({ id: 'hma', name: 'HMA (متوسط هال)', grp: 'o', p: { len: 21 }, lbl: { len: 'الفترة' }, c: { c: '#26a69a' }, clbl: { c: 'اللون' },
    run: (d, p, C) => ({ lines: [L(hma(col(d, 'close'), p.len), C.c, 1.8)] }) });
  add({ id: 'dema', name: 'DEMA (متوسط أسي مزدوج)', grp: 'o', p: { len: 20 }, lbl: { len: 'الفترة' }, c: { c: '#42a5f5' }, clbl: { c: 'اللون' },
    run: (d, p, C) => ({ lines: [L(dema(col(d, 'close'), p.len), C.c, 1.6)] }) });
  add({ id: 'tema', name: 'TEMA (متوسط أسي ثلاثي)', grp: 'o', p: { len: 20 }, lbl: { len: 'الفترة' }, c: { c: '#ec407a' }, clbl: { c: 'اللون' },
    run: (d, p, C) => ({ lines: [L(tema(col(d, 'close'), p.len), C.c, 1.6)] }) });
  add({ id: 'vwma', name: 'VWMA (متوسط مرجح بالحجم)', grp: 'o', needsVol: true, p: { len: 20 }, lbl: { len: 'الفترة' }, c: { c: '#ffd54f' }, clbl: { c: 'اللون' },
    run: (d, p, C) => ({ lines: [L(vwma(d, p.len), C.c, 1.6)] }) });
  add({ id: 'smma', name: 'SMMA / RMA (متوسط منعم)', grp: 'o', p: { len: 21 }, lbl: { len: 'الفترة' }, c: { c: '#90caf9' }, clbl: { c: 'اللون' },
    run: (d, p, C) => ({ lines: [L(rma(col(d, 'close'), p.len), C.c, 1.6)] }) });
  add({ id: 'kama', name: 'KAMA (متوسط كوفمان المتكيف)', grp: 'o', p: { len: 10, fast: 2, slow: 30 }, lbl: { len: 'الفترة', fast: 'سريع', slow: 'بطيء' }, c: { c: '#26c6da' }, clbl: { c: 'اللون' },
    run: (d, p, C) => ({ lines: [L(kama(col(d, 'close'), p.len, p.fast, p.slow), C.c, 1.8)] }) });
  add({ id: 'mcginley', name: 'McGinley Dynamic', grp: 'o', p: { len: 14 }, lbl: { len: 'الفترة' }, c: { c: '#ff7043' }, clbl: { c: 'اللون' },
    run: (d, p, C) => ({ lines: [L(mcginley(col(d, 'close'), p.len), C.c, 1.8)] }) });
  add({ id: 'alma', name: 'ALMA (متوسط أرنو ليجو)', grp: 'o', p: { len: 9, offset: 0.85, sigma: 6 }, lbl: { len: 'الفترة', offset: 'الإزاحة', sigma: 'سيجما' }, c: { c: '#66bb6a' }, clbl: { c: 'اللون' },
    run: (d, p, C) => ({ lines: [L(alma(col(d, 'close'), p.len, p.offset, p.sigma), C.c, 1.8)] }) });
  add({ id: 'ribbon', name: 'EMA Ribbon (شريط متوسطات)', grp: 'o', p: { start: 8, step: 5 }, lbl: { start: 'أول فترة', step: 'الخطوة' },
    c: { c1: '#26a69a', c2: '#ef5350' }, clbl: { c1: 'لون الأسرع', c2: 'لون الأبطأ' },
    run: (d, p) => {
      const cl = col(d, 'close'), cols = ['#26a69a', '#2bbf9e', '#5cd69d', '#ffd54f', '#ffb74d', '#ff8a65', '#f46560', '#ef5350'], lines = [];
      for (let i = 0; i < 8; i++) lines.push(L(ema(cl, p.start + i * p.step), cols[i], 1.1));
      return { lines, label: 'EMA Ribbon' };
    } });

  /* ---------- مذبذبات (لوحات سفلية) ---------- */
  add({ id: 'mom', name: 'Momentum (الزخم)', grp: 'p', p: { len: 10 }, lbl: { len: 'الفترة' }, c: { c: '#2962ff' }, clbl: { c: 'اللون' },
    run: (d, p, C) => ({ lines: [L(d.map((x, i) => (i < p.len ? null : x.close - d[i - p.len].close)), C.c, 1.5)], levels: [{ v: 0 }] }) });
  add({ id: 'roc', name: 'ROC (معدل التغير %)', grp: 'p', p: { len: 9 }, lbl: { len: 'الفترة' }, c: { c: '#42a5f5' }, clbl: { c: 'اللون' },
    run: (d, p, C) => ({ lines: [L(d.map((x, i) => (i < p.len || !d[i - p.len].close ? null : 100 * (x.close - d[i - p.len].close) / d[i - p.len].close)), C.c, 1.5)], levels: [{ v: 0 }] }) });
  add({ id: 'cmo', name: 'CMO (زخم شاندي)', grp: 'p', p: { len: 9 }, lbl: { len: 'الفترة' }, c: { c: '#2962ff' }, clbl: { c: 'اللون' },
    run: (d, p, C) => {
      const up = [0], dn = [0];
      for (let i = 1; i < d.length; i++) { const df = d[i].close - d[i - 1].close; up.push(df > 0 ? df : 0); dn.push(df < 0 ? -df : 0); }
      const su = sma(up, p.len), sd = sma(dn, p.len);
      return { lines: [L(su.map((v, i) => (isn(v) || isn(sd[i]) || v + sd[i] === 0 ? null : 100 * (v - sd[i]) / (v + sd[i]))), C.c, 1.5)], levels: [{ v: 50 }, { v: 0 }, { v: -50 }] };
    } });
  add({ id: 'tsi', name: 'TSI (القوة الحقيقية)', grp: 'p', p: { l: 25, s: 13, sig: 7 }, lbl: { l: 'طويل', s: 'قصير', sig: 'الإشارة' }, c: { c: '#2962ff', s: '#ff9800' }, clbl: { c: 'TSI', s: 'الإشارة' },
    run: (d, p, C) => {
      const df = d.map((x, i) => (i ? x.close - d[i - 1].close : 0)), adf = df.map(Math.abs);
      const pc = ema(ema(df, p.l), p.s), apc = ema(ema(adf, p.l), p.s);
      const tsi = pc.map((v, i) => (isn(v) || !apc[i] ? null : 100 * v / apc[i]));
      return { lines: [L(tsi, C.c, 1.5), L(ema(tsi, p.sig), C.s, 1.2)], levels: [{ v: 0 }] };
    } });
  add({ id: 'ppo', name: 'PPO (السعر النسبي %)', grp: 'p', p: { f: 12, s: 26, sg: 9 }, lbl: { f: 'سريع', s: 'بطيء', sg: 'الإشارة' }, c: { cm: '#2962ff', cs: '#ff9800' }, clbl: { cm: 'PPO', cs: 'الإشارة' },
    run: (d, p, C) => {
      const cl = col(d, 'close'), ef = ema(cl, p.f), es = ema(cl, p.s);
      const ppo = ef.map((v, i) => (isn(v) || isn(es[i]) || es[i] === 0 ? null : 100 * (v - es[i]) / es[i]));
      return { lines: [L(ppo, C.cm, 1.5), L(ema(ppo, p.sg), C.cs, 1.2)], levels: [{ v: 0 }] };
    } });
  add({ id: 'aroonosc', name: 'Aroon Oscillator', grp: 'p', p: { len: 25 }, lbl: { len: 'الفترة' }, c: { c: '#29b6f6' }, clbl: { c: 'اللون' },
    run: (d, p, C) => {
      const n = d.length, o = new Array(n).fill(null);
      for (let i = p.len; i < n; i++) {
        let hi = -Infinity, lo = Infinity, hiI = 0, loI = 0;
        for (let j = i - p.len; j <= i; j++) { if (d[j].high >= hi) { hi = d[j].high; hiI = j; } if (d[j].low <= lo) { lo = d[j].low; loI = j; } }
        o[i] = 100 * ((i - loI) - (i - hiI)) / p.len;
      }
      return { lines: [L(o, C.c, 1.6)], levels: [{ v: 0 }] };
    } });
  add({ id: 'bbw', name: 'BBW (عرض بولينجر)', grp: 'p', p: { len: 20, mult: 2 }, lbl: { len: 'الفترة', mult: 'المضاعف' }, c: { c: '#ab47bc' }, clbl: { c: 'اللون' },
    run: (d, p, C) => {
      const cl = col(d, 'close'), m = sma(cl, p.len), sd = stdev(cl, p.len);
      return { lines: [L(m.map((v, i) => (isn(v) || isn(sd[i]) || v === 0 ? null : (2 * p.mult * sd[i]) / v * 100)), C.c, 1.5)] };
    } });
  add({ id: 'pvt', name: 'PVT (حجم اتجاه السعر)', grp: 'p', needsVol: true, p: {}, lbl: {}, c: { c: '#26a69a' }, clbl: { c: 'اللون' },
    run: (d, p, C) => {
      const o = new Array(d.length).fill(null); let v = 0;
      for (let i = 0; i < d.length; i++) {
        if (i && d[i - 1].close) v += ((d[i].close - d[i - 1].close) / d[i - 1].close) * (d[i].volume || 0);
        o[i] = v;
      }
      return { lines: [L(o, C.c, 1.5)], levels: [{ v: 0 }] };
    } });
})();

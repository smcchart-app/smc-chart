/* Indicator library (computed in-browser from loaded candles). Nothing here comes from a third-party script. */
(function (root) {
  const isn = (v) => v == null || !isFinite(v);
  const first = (a) => { for (let i = 0; i < a.length; i++) if (!isn(a[i])) return i; return a.length; };
  function sma(a, n) { const o = new Array(a.length).fill(null); const s0 = first(a); let s = 0; for (let i = s0; i < a.length; i++) { s += a[i]; if (i - s0 >= n) s -= a[i - n]; if (i - s0 >= n - 1) o[i] = s / n; } return o; }
  function ema(a, n) { const o = new Array(a.length).fill(null); const k = 2 / (n + 1); let e = null; for (let i = first(a); i < a.length; i++) { if (isn(a[i])) { o[i] = e; continue; } e = e == null ? a[i] : a[i] * k + e * (1 - k); o[i] = e; } return o; }
  function rma(a, n) { const o = new Array(a.length).fill(null); const s0 = first(a); let s = 0, e = null; for (let i = s0; i < a.length; i++) { if (i - s0 < n) { s += a[i]; if (i - s0 === n - 1) { e = s / n; o[i] = e; } } else { e = (e * (n - 1) + a[i]) / n; o[i] = e; } } return o; }
  function stdev(a, n) { const o = new Array(a.length).fill(null); const s0 = first(a); for (let i = s0 + n - 1; i < a.length; i++) { let m = 0; for (let j = i - n + 1; j <= i; j++) m += a[j]; m /= n; let v = 0; for (let j = i - n + 1; j <= i; j++) v += (a[j] - m) * (a[j] - m); o[i] = Math.sqrt(v / n); } return o; }
  function hh(a, n) { const o = new Array(a.length).fill(null); for (let i = n - 1; i < a.length; i++) { let m = -Infinity; for (let j = i - n + 1; j <= i; j++) if (a[j] > m) m = a[j]; o[i] = m; } return o; }
  function ll(a, n) { const o = new Array(a.length).fill(null); for (let i = n - 1; i < a.length; i++) { let m = Infinity; for (let j = i - n + 1; j <= i; j++) if (a[j] < m) m = a[j]; o[i] = m; } return o; }
  const col = (d, k) => d.map((x) => x[k]);
  const trA = (d) => d.map((x, i) => i ? Math.max(x.high - x.low, Math.abs(x.high - d[i - 1].close), Math.abs(x.low - d[i - 1].close)) : x.high - x.low);
  const atrA = (d, n) => rma(trA(d), n);
  const hl2 = (d) => d.map((x) => (x.high + x.low) / 2), hlc3 = (d) => d.map((x) => (x.high + x.low + x.close) / 3);
  function rsiA(c, n) { const g = [0], l = [0]; for (let i = 1; i < c.length; i++) { const df = c[i] - c[i - 1]; g.push(df > 0 ? df : 0); l.push(df < 0 ? -df : 0); } const ag = rma(g.slice(1), n), al = rma(l.slice(1), n); const o = [null]; for (let i = 0; i < ag.length; i++) o.push(isn(ag[i]) ? null : al[i] === 0 ? 100 : 100 - 100 / (1 + ag[i] / al[i])); return o; }
  const sub = (a, b) => a.map((x, i) => (isn(x) || isn(b[i]) ? null : x - b[i]));
  const hasVol = (d) => d.some((x) => x.volume > 0);
  const day = (t) => Math.floor(t / 86400);
  function linreg(a, i, n) { let sx = 0, sy = 0, sxy = 0, sxx = 0; for (let j = 0; j < n; j++) { const y = a[i - n + 1 + j]; sx += j; sy += y; sxy += j * y; sxx += j * j; } const b = (n * sxy - sx * sy) / (n * sxx - sx * sx), a0 = (sy - b * sx) / n; return { a0, b }; }
  function pivots(a, i, L, R, hi) { const o = []; for (let j = L; j < a.length - R; j++) { let ok = true; for (let k = j - L; k <= j + R; k++) { if (k === j) continue; if (hi ? a[k] > a[j] : a[k] < a[j]) { ok = false; break; } } if (ok) o.push(j); } return o; }
  const GR = '#26a69a', RD = '#ef5350';
  const L = (a, c, w = 1.5, st = 0, extra) => Object.assign({ a, c, w, st }, extra || {});

  const REG = [];
  const add = (o) => REG.push(o);

  /* ---------- overlays ---------- */
  add({ id: 'cross', name: 'تقاطع المتوسطات (Golden / Death)', grp: 'o', p: { fast: 50, slow: 200 }, lbl: { fast: 'سريع', slow: 'بطيء' }, c: { cf: '#f7a600', cs: '#e91e63' }, clbl: { cf: 'لون السريع', cs: 'لون البطيء' },
    run(d, p, C) { const f = ema(col(d, 'close'), p.fast), s = ema(col(d, 'close'), p.slow), m = []; for (let i = 1; i < d.length; i++) { if (isn(f[i]) || isn(s[i]) || isn(f[i - 1]) || isn(s[i - 1])) continue; if (f[i - 1] <= s[i - 1] && f[i] > s[i]) m.push({ i, pos: 'belowBar', shape: 'arrowUp', c: GR, t: 'GC' }); else if (f[i - 1] >= s[i - 1] && f[i] < s[i]) m.push({ i, pos: 'aboveBar', shape: 'arrowDown', c: RD, t: 'DC' }); } return { lines: [L(f, C.cf), L(s, C.cs)], markers: m.slice(-20) }; } });
  add({ id: 'psar', name: 'Parabolic SAR', grp: 'o', p: { step: 0.02, max: 0.2 }, lbl: { step: 'الخطوة', max: 'الحد الأقصى' }, c: { up: '#26a69a', dn: '#ef5350' }, clbl: { up: 'لون الصاعد', dn: 'لون الهابط' },
    run(d, p, C) { const n = d.length, up = new Array(n).fill(null), dn = new Array(n).fill(null); if (n < 3) return { lines: [] }; let bull = d[1].close >= d[0].close, sar = bull ? d[0].low : d[0].high, ep = bull ? d[0].high : d[0].low, af = p.step;
      for (let i = 1; i < n; i++) { sar = sar + af * (ep - sar); if (bull) { sar = Math.min(sar, d[i - 1].low, i > 1 ? d[i - 2].low : d[i - 1].low); if (d[i].low < sar) { bull = false; sar = ep; ep = d[i].low; af = p.step; } else if (d[i].high > ep) { ep = d[i].high; af = Math.min(af + p.step, p.max); } } else { sar = Math.max(sar, d[i - 1].high, i > 1 ? d[i - 2].high : d[i - 1].high); if (d[i].high > sar) { bull = true; sar = ep; ep = d[i].high; af = p.step; } else if (d[i].low < ep) { ep = d[i].low; af = Math.min(af + p.step, p.max); } } (bull ? up : dn)[i] = sar; }
      return { lines: [L(up, C.up, 1, 0, { dots: true, gaps: true }), L(dn, C.dn, 1, 0, { dots: true, gaps: true })] }; } });
  add({ id: 'kelt', name: 'Keltner Channel', grp: 'o', p: { len: 20, atr: 10, mult: 1.5 }, lbl: { len: 'فترة الوسط', atr: 'فترة ATR', mult: 'المضاعف' }, c: { c: '#4dd0e1', m: '#90a4ae' }, clbl: { c: 'لون الحدود', m: 'لون الوسط' },
    run(d, p, C) { const mid = ema(col(d, 'close'), p.len), a = atrA(d, p.atr); return { lines: [L(mid.map((v, i) => (isn(v) || isn(a[i]) ? null : v + p.mult * a[i])), C.c, 1), L(mid.map((v, i) => (isn(v) || isn(a[i]) ? null : v - p.mult * a[i])), C.c, 1), L(mid, C.m, 1, 2)] }; } });
  add({ id: 'donch', name: 'Donchian Channel', grp: 'o', p: { len: 20 }, lbl: { len: 'الفترة' }, c: { c: '#ab47bc', m: '#ce93d8' }, clbl: { c: 'لون الحدود', m: 'لون الوسط' },
    run(d, p, C) { const h = hh(col(d, 'high'), p.len), l = ll(col(d, 'low'), p.len); return { lines: [L(h, C.c, 1), L(l, C.c, 1), L(h.map((v, i) => (isn(v) ? null : (v + l[i]) / 2)), C.m, 1, 2)] }; } });
  add({ id: 'pivot', name: 'Pivot Points (كلاسيك، يوم سابق)', grp: 'o', p: {}, lbl: {}, c: { pp: '#ffd54f', r: '#ef5350', s: '#26a69a' }, clbl: { pp: 'لون PP', r: 'لون المقاومات', s: 'لون الدعوم' },
    run(d, p, C, ctx) { const iv = (ctx && ctx.ivl) || 3600, daily = iv >= 86400, n = d.length, keys = ['pp', 'r1', 'r2', 's1', 's2'], o = {}; keys.forEach((k) => (o[k] = new Array(n).fill(null)));
      let ph = null, pl = null, pc = null, cd = null, h = 0, l = 0, c = 0;
      for (let i = 0; i < n; i++) { const dd = daily ? i : day(d[i].time); if (daily) { if (i > 0) { ph = d[i - 1].high; pl = d[i - 1].low; pc = d[i - 1].close; } } else if (dd !== cd) { if (cd != null) { ph = h; pl = l; pc = c; } cd = dd; h = d[i].high; l = d[i].low; } else { h = Math.max(h, d[i].high); l = Math.min(l, d[i].low); } c = d[i].close;
        if (ph != null && (daily || dd === cd)) { const P = (ph + pl + pc) / 3; o.pp[i] = P; o.r1[i] = 2 * P - pl; o.s1[i] = 2 * P - ph; o.r2[i] = P + (ph - pl); o.s2[i] = P - (ph - pl); } }
      if (!daily) keys.forEach((k) => { for (let i = 1; i < n; i++) if (day(d[i].time) !== day(d[i - 1].time)) o[k][i] = null; });
      return { lines: [L(o.pp, C.pp, 1.5, 0, { gaps: true }), L(o.r1, C.r, 1, 2, { gaps: true }), L(o.r2, C.r, 1, 2, { gaps: true }), L(o.s1, C.s, 1, 2, { gaps: true }), L(o.s2, C.s, 1, 2, { gaps: true })] }; } });
  add({ id: 'fibr', name: 'Fibonacci Retracement (تلقائي)', grp: 'o', p: { len: 120 }, lbl: { len: 'عدد الشموع' }, c: { c: '#ffb74d' }, clbl: { c: 'اللون' },
    run(d, p, C) { const n = d.length, s = Math.max(0, n - p.len); let hi = -Infinity, lo = Infinity, hi_i = 0, lo_i = 0; for (let i = s; i < n; i++) { if (d[i].high > hi) { hi = d[i].high; hi_i = i; } if (d[i].low < lo) { lo = d[i].low; lo_i = i; } }
      const up = lo_i < hi_i, R = hi - lo, lv = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]; return { levels: lv.map((x) => ({ v: up ? hi - R * x : lo + R * x, c: C.c, t: x.toString() })) }; } });
  add({ id: 'lrc', name: 'Linear Regression Channel', grp: 'o', p: { len: 100, mult: 2 }, lbl: { len: 'عدد الشموع', mult: 'عدد الانحرافات' }, c: { m: '#42a5f5', b: '#64b5f6' }, clbl: { m: 'لون الخط', b: 'لون القناة' },
    run(d, p, C) { const n = d.length, len = Math.min(p.len, n), c = col(d, 'close'), { a0, b } = linreg(c, n - 1, len), m = new Array(n).fill(null); let v = 0; for (let j = 0; j < len; j++) { const y = a0 + b * j, r = c[n - len + j] - y; v += r * r; } const sd = Math.sqrt(v / len); for (let j = 0; j < len; j++) m[n - len + j] = a0 + b * j;
      return { lines: [L(m, C.m, 1.5), L(m.map((x) => (x == null ? null : x + p.mult * sd)), C.b, 1, 2), L(m.map((x) => (x == null ? null : x - p.mult * sd)), C.b, 1, 2)] }; } });
  add({ id: 'stad', name: 'Supertrend متكيف (تقريب من عندي)', grp: 'o', approx: true, p: { len: 10, mult: 3, ref: 50 }, lbl: { len: 'فترة ATR', mult: 'المضاعف الأساسي', ref: 'فترة متوسط ATR المرجعي' }, c: { up: '#26a69a', dn: '#ef5350' }, clbl: { up: 'لون الصاعد', dn: 'لون الهابط' },
    run(d, p, C) { const n = d.length, a = atrA(d, p.len), ref = sma(a.map((x) => (isn(x) ? null : x)), p.ref), m2 = hl2(d), up = new Array(n).fill(null), dn = new Array(n).fill(null); let fu = null, fl = null, tr = 1;
      for (let i = 0; i < n; i++) { if (isn(a[i])) continue; const ratio = isn(ref[i]) ? 1 : Math.max(0.6, Math.min(1.6, a[i] / ref[i])), mm = p.mult * ratio, bu = m2[i] + mm * a[i], bl = m2[i] - mm * a[i], pc = i ? d[i - 1].close : d[i].close; const nfu = fu == null || bu < fu || pc > fu ? bu : fu, nfl = fl == null || bl > fl || pc < fl ? bl : fl; if (fu != null) { if (d[i].close > fu) tr = 1; else if (d[i].close < fl) tr = -1; } fu = nfu; fl = nfl; (tr === 1 ? up : dn)[i] = tr === 1 ? fl : fu; }
      return { lines: [L(up, C.up, 2, 0, { gaps: true }), L(dn, C.dn, 2, 0, { gaps: true })] }; } });

  /* ---------- panes ---------- */
  add({ id: 'rsidiv', name: 'RSI مع دايفرجنس', grp: 'p', p: { len: 14, piv: 5, ob: 70, os: 30 }, lbl: { len: 'الفترة', piv: 'قوة القمة/القاع (شموع)', ob: 'تشبع شراء', os: 'تشبع بيع' }, c: { c: '#b388ff' }, clbl: { c: 'اللون' },
    run(d, p, C) { const r = rsiA(col(d, 'close'), p.len), m = [], lows = pivots(col(d, 'low'), 0, p.piv, p.piv, false), highs = pivots(col(d, 'high'), 0, p.piv, p.piv, true);
      for (let k = 1; k < lows.length; k++) { const a = lows[k - 1], b = lows[k]; if (b - a <= 60 && !isn(r[a]) && !isn(r[b]) && d[b].low < d[a].low && r[b] > r[a]) m.push({ i: b, pos: 'belowBar', shape: 'arrowUp', c: GR, t: 'Div▲' }); }
      for (let k = 1; k < highs.length; k++) { const a = highs[k - 1], b = highs[k]; if (b - a <= 60 && !isn(r[a]) && !isn(r[b]) && d[b].high > d[a].high && r[b] < r[a]) m.push({ i: b, pos: 'aboveBar', shape: 'arrowDown', c: RD, t: 'Div▼' }); }
      m.sort((x, y) => x.i - y.i); return { lines: [L(r, C.c)], levels: [{ v: p.ob }, { v: p.os }], markers: m.slice(-12), label: `RSI ${p.len} + Div` }; } });
  add({ id: 'srsi', name: 'Stochastic RSI', grp: 'p', p: { rsi: 14, st: 14, k: 3, d: 3 }, lbl: { rsi: 'فترة RSI', st: 'فترة Stoch', k: 'تنعيم K', d: 'تنعيم D' }, c: { k: '#2962ff', d: '#ff9800' }, clbl: { k: 'لون K', d: 'لون D' },
    run(d, p, C) { const r = rsiA(col(d, 'close'), p.rsi), h = hh(r.map((x) => (isn(x) ? -1e9 : x)), p.st), l = ll(r.map((x) => (isn(x) ? 1e9 : x)), p.st), raw = r.map((x, i) => (isn(x) || isn(h[i]) || h[i] > 1e8 || l[i] > 1e8 || h[i] === l[i] ? null : 100 * (x - l[i]) / (h[i] - l[i]))), k = sma(raw, p.k), dd = sma(k, p.d); return { lines: [L(k, C.k), L(dd, C.d)], levels: [{ v: 80 }, { v: 20 }] }; } });
  add({ id: 'adx', name: 'ADX / DMI', grp: 'p', p: { len: 14, lvl: 25 }, lbl: { len: 'الفترة', lvl: 'خط القوة' }, c: { adx: '#ffffff', pdi: '#26a69a', mdi: '#ef5350' }, clbl: { adx: 'لون ADX', pdi: 'لون +DI', mdi: 'لون -DI' },
    run(d, p, C) { const n = d.length, pdm = [0], mdm = [0]; for (let i = 1; i < n; i++) { const up = d[i].high - d[i - 1].high, dn = d[i - 1].low - d[i].low; pdm.push(up > dn && up > 0 ? up : 0); mdm.push(dn > up && dn > 0 ? dn : 0); } const a = atrA(d, p.len), sp = rma(pdm, p.len), sm = rma(mdm, p.len), pdi = a.map((x, i) => (isn(x) || isn(sp[i]) || x === 0 ? null : 100 * sp[i] / x)), mdi = a.map((x, i) => (isn(x) || isn(sm[i]) || x === 0 ? null : 100 * sm[i] / x)), dx = pdi.map((x, i) => (isn(x) || isn(mdi[i]) || x + mdi[i] === 0 ? null : 100 * Math.abs(x - mdi[i]) / (x + mdi[i]))); return { lines: [L(rma(dx, p.len), C.adx, 2), L(pdi, C.pdi, 1), L(mdi, C.mdi, 1)], levels: [{ v: p.lvl }] }; } });
  add({ id: 'obv', name: 'OBV', grp: 'p', needsVol: true, p: { sig: 20 }, lbl: { sig: 'فترة الإشارة' }, c: { c: '#42a5f5', s: '#ff9800' }, clbl: { c: 'لون OBV', s: 'لون الإشارة' },
    run(d, p, C) { let v = 0; const o = d.map((x, i) => { if (i) v += x.close > d[i - 1].close ? x.volume : x.close < d[i - 1].close ? -x.volume : 0; return v; }); return { lines: [L(o, C.c), L(sma(o, p.sig), C.s, 1)] }; } });
  add({ id: 'cci', name: 'CCI', grp: 'p', p: { len: 20 }, lbl: { len: 'الفترة' }, c: { c: '#26c6da' }, clbl: { c: 'اللون' },
    run(d, p, C) { const t = hlc3(d), m = sma(t, p.len), o = t.map((x, i) => { if (isn(m[i])) return null; let s = 0; for (let j = i - p.len + 1; j <= i; j++) s += Math.abs(t[j] - m[i]); const md = s / p.len; return md === 0 ? 0 : (x - m[i]) / (0.015 * md); }); return { lines: [L(o, C.c)], levels: [{ v: 100 }, { v: -100 }, { v: 0 }] }; } });
  add({ id: 'mfi', name: 'MFI', grp: 'p', needsVol: true, p: { len: 14 }, lbl: { len: 'الفترة' }, c: { c: '#ab47bc' }, clbl: { c: 'اللون' },
    run(d, p, C) { const t = hlc3(d), pos = [0], neg = [0]; for (let i = 1; i < d.length; i++) { const f = t[i] * d[i].volume; pos.push(t[i] > t[i - 1] ? f : 0); neg.push(t[i] < t[i - 1] ? f : 0); } const sp = sma(pos, p.len), sn = sma(neg, p.len); return { lines: [L(sp.map((x, i) => (isn(x) || isn(sn[i]) ? null : sn[i] === 0 ? 100 : 100 - 100 / (1 + x / sn[i]))), C.c)], levels: [{ v: 80 }, { v: 20 }] }; } });
  add({ id: 'willr', name: 'Williams %R', grp: 'p', p: { len: 14 }, lbl: { len: 'الفترة' }, c: { c: '#ffa726' }, clbl: { c: 'اللون' },
    run(d, p, C) { const h = hh(col(d, 'high'), p.len), l = ll(col(d, 'low'), p.len); return { lines: [L(d.map((x, i) => (isn(h[i]) || h[i] === l[i] ? null : -100 * (h[i] - x.close) / (h[i] - l[i]))), C.c)], levels: [{ v: -20 }, { v: -80 }] }; } });
  add({ id: 'aroon', name: 'Aroon', grp: 'p', p: { len: 25 }, lbl: { len: 'الفترة' }, c: { u: '#26a69a', d: '#ef5350' }, clbl: { u: 'لون Up', d: 'لون Down' },
    run(d, p, C) { const n = d.length, u = new Array(n).fill(null), dn = new Array(n).fill(null); for (let i = p.len; i < n; i++) { let hi = -Infinity, lo = Infinity, hi_i = 0, lo_i = 0; for (let j = i - p.len; j <= i; j++) { if (d[j].high >= hi) { hi = d[j].high; hi_i = j; } if (d[j].low <= lo) { lo = d[j].low; lo_i = j; } } u[i] = 100 * (p.len - (i - hi_i)) / p.len; dn[i] = 100 * (p.len - (i - lo_i)) / p.len; } return { lines: [L(u, C.u), L(dn, C.d)], levels: [{ v: 70 }, { v: 30 }] }; } });
  add({ id: 'cmf', name: 'Chaikin Money Flow', grp: 'p', needsVol: true, p: { len: 20 }, lbl: { len: 'الفترة' }, c: { c: '#66bb6a' }, clbl: { c: 'اللون' },
    run(d, p, C) { const mf = d.map((x) => (x.high === x.low ? 0 : ((x.close - x.low) - (x.high - x.close)) / (x.high - x.low) * x.volume)), a = sma(mf, p.len), v = sma(col(d, 'volume'), p.len); return { lines: [L(a.map((x, i) => (isn(x) || !v[i] ? null : x / v[i])), C.c)], levels: [{ v: 0 }] }; } });
  add({ id: 'ad', name: 'Accumulation / Distribution', grp: 'p', needsVol: true, p: {}, lbl: {}, c: { c: '#8d6e63' }, clbl: { c: 'اللون' },
    run(d, p, C) { let s = 0; return { lines: [L(d.map((x) => { s += x.high === x.low ? 0 : ((x.close - x.low) - (x.high - x.close)) / (x.high - x.low) * x.volume; return s; }), C.c)] }; } });
  add({ id: 'ao', name: 'Awesome Oscillator', grp: 'p', p: { f: 5, s: 34 }, lbl: { f: 'سريع', s: 'بطيء' }, c: { up: '#26a69a', dn: '#ef5350' }, clbl: { up: 'لون الصاعد', dn: 'لون الهابط' },
    run(d, p, C) { const m = hl2(d), v = sub(sma(m, p.f), sma(m, p.s)); return { hists: [{ a: v, up: C.up, dn: C.dn, mode: 'rise' }], levels: [{ v: 0 }] }; } });
  add({ id: 'trix', name: 'TRIX', grp: 'p', p: { len: 15, sig: 9 }, lbl: { len: 'الفترة', sig: 'الإشارة' }, c: { c: '#29b6f6', s: '#ff9800' }, clbl: { c: 'لون TRIX', s: 'لون الإشارة' },
    run(d, p, C) { const e = ema(ema(ema(col(d, 'close').map((x) => Math.log(x)), p.len), p.len), p.len), t = e.map((x, i) => (isn(x) || isn(e[i - 1]) ? null : 10000 * (x - e[i - 1]))); return { lines: [L(t, C.c), L(ema(t, p.sig), C.s, 1)], levels: [{ v: 0 }] }; } });
  add({ id: 'elder', name: 'Elder Ray (Bull/Bear Power)', grp: 'p', p: { len: 13 }, lbl: { len: 'الفترة' }, c: { up: '#26a69a', dn: '#ef5350' }, clbl: { up: 'لون Bull', dn: 'لون Bear' },
    run(d, p, C) { const e = ema(col(d, 'close'), p.len); return { hists: [{ a: d.map((x, i) => (isn(e[i]) ? null : x.high - e[i])), up: C.up, dn: C.up, mode: 'fixed' }, { a: d.map((x, i) => (isn(e[i]) ? null : x.low - e[i])), up: C.dn, dn: C.dn, mode: 'fixed' }], levels: [{ v: 0 }] }; } });
  add({ id: 'force', name: 'Force Index', grp: 'p', needsVol: true, p: { len: 13 }, lbl: { len: 'الفترة' }, c: { up: '#26a69a', dn: '#ef5350' }, clbl: { up: 'لون الصاعد', dn: 'لون الهابط' },
    run(d, p, C) { const f = d.map((x, i) => (i ? (x.close - d[i - 1].close) * x.volume : 0)); return { hists: [{ a: ema(f, p.len), up: C.up, dn: C.dn, mode: 'sign' }], levels: [{ v: 0 }] }; } });
  add({ id: 'eom', name: 'Ease of Movement (نسخة مُطبَّعة)', grp: 'p', needsVol: true, approx: true, p: { len: 14 }, lbl: { len: 'الفترة' }, c: { c: '#ffca28' }, clbl: { c: 'اللون' },
    run(d, p, C) { const vs = sma(col(d, 'volume'), p.len), raw = d.map((x, i) => { if (!i || isn(vs[i]) || !vs[i] || x.high === x.low) return null; const mv = (x.high + x.low) / 2 - (d[i - 1].high + d[i - 1].low) / 2; return mv / ((x.volume / vs[i]) / (x.high - x.low)); }); return { lines: [L(sma(raw.map((x) => (isn(x) ? 0 : x)), p.len), C.c)], levels: [{ v: 0 }] }; } });
  add({ id: 'rvol', name: 'RVOL (الحجم النسبي)', grp: 'p', needsVol: true, p: { len: 20, hi: 1.5 }, lbl: { len: 'الفترة', hi: 'حد الحجم العالي' }, c: { up: '#26a69a', dn: '#546e7a' }, clbl: { up: 'لون العالي', dn: 'لون العادي' },
    run(d, p, C) { const v = sma(col(d, 'volume'), p.len); return { hists: [{ a: d.map((x, i) => (isn(v[i]) || !v[i] ? null : x.volume / v[i])), up: C.up, dn: C.dn, mode: 'thr', thr: p.hi }], levels: [{ v: 1 }] }; } });
  add({ id: 'cdv', name: 'Cumulative Volume Delta', grp: 'p', needsVol: true, p: {}, lbl: {}, c: { c: '#26c6da' }, clbl: { c: 'اللون' },
    run(d, p, C) { let s = 0, approx = false; const o = d.map((x) => { let dl; if (x.tb != null && isFinite(x.tb)) dl = 2 * x.tb - x.volume; else { approx = true; dl = x.high === x.low ? 0 : x.volume * (x.close - x.open) / (x.high - x.low); } s += dl; return s; }); return { lines: [L(o, C.c)], levels: [{ v: 0 }], label: approx ? 'CVD (تقريب من شكل الشمعة)' : 'CVD (حقيقي من taker buy)' }; } });
  add({ id: 'vfi', name: 'Volume Flow VFI (تقريب)', grp: 'p', needsVol: true, approx: true, p: { len: 130, coef: 0.2, vcoef: 2.5, sig: 5 }, lbl: { len: 'الفترة', coef: 'coef', vcoef: 'vcoef', sig: 'الإشارة' }, c: { c: '#26a69a', s: '#ff9800' }, clbl: { c: 'لون VFI', s: 'لون الإشارة' },
    run(d, p, C) { const t = hlc3(d), n = d.length, inter = t.map((x, i) => (i ? Math.log(x) - Math.log(t[i - 1]) : null)), vint = stdev(inter.map((x) => (x == null ? 0 : x)), 30), vav = sma(col(d, 'volume'), p.len), cp = new Array(n).fill(0); for (let i = 1; i < n; i++) { if (isn(vint[i]) || isn(vav[i - 1]) || !vav[i - 1]) { cp[i] = null; continue; } const cut = p.coef * vint[i] * d[i].close, vmax = vav[i - 1] * p.vcoef, vc = Math.min(d[i].volume, vmax), mf = t[i] - t[i - 1]; cp[i] = mf > cut ? vc : mf < -cut ? -vc : 0; } const s = sma(cp.map((x) => (isn(x) ? 0 : x)).map((x, i) => (i < 1 ? null : x)), p.len); const v = s.map((x, i) => (isn(x) || isn(vav[i - 1]) || !vav[i - 1] ? null : x * p.len / vav[i - 1])); return { lines: [L(v, C.c), L(ema(v, p.sig), C.s, 1)], levels: [{ v: 0 }] }; } });
  add({ id: 'sqz', name: 'Squeeze Momentum (على طريقة LazyBear، تقريب)', grp: 'p', approx: true, p: { len: 20, bb: 2, kc: 1.5 }, lbl: { len: 'الفترة', bb: 'انحراف BB', kc: 'مضاعف KC' }, c: { up: '#00e676', up2: '#1b5e20', dn: '#ef5350', dn2: '#7f1d1d', on: '#ffa000', off: '#78909c' }, clbl: { up: 'صاعد قوي', up2: 'صاعد ضعيف', dn: 'هابط قوي', dn2: 'هابط ضعيف', on: 'ضغط شغال', off: 'ضغط مفصول' },
    run(d, p, C) { const n = d.length, c = col(d, 'close'), b = sma(c, p.len), sd = stdev(c, p.len), kr = sma(trA(d), p.len), hhv = hh(col(d, 'high'), p.len), llv = ll(col(d, 'low'), p.len), src = c.map((x, i) => (isn(hhv[i]) || isn(b[i]) ? null : x - ((hhv[i] + llv[i]) / 2 + b[i]) / 2)), val = new Array(n).fill(null), dots = [];
      for (let i = p.len * 2; i < n; i++) { if (src.slice(i - p.len + 1, i + 1).some(isn)) continue; const { a0, b: bb } = linreg(src, i, p.len); val[i] = a0 + bb * (p.len - 1); }
      for (let i = 0; i < n; i++) { if (isn(sd[i]) || isn(kr[i])) { dots.push(null); continue; } const on = b[i] - p.bb * sd[i] > b[i] - p.kc * kr[i] && b[i] + p.bb * sd[i] < b[i] + p.kc * kr[i]; dots.push({ v: 0, c: on ? C.on : C.off }); }
      return { hists: [{ a: val, up: C.up, dn: C.dn, up2: C.up2, dn2: C.dn2, mode: 'sqz' }], lines: [L(dots, C.off, 1, 0, { dots: true, perPoint: true })] }; } });

  /* ---------- استراتيجيتي: ترجمة JS من Trend Filter Pro v2 (مش تنفيذ Pine نفسه) ---------- */
  function runMine(d, p, C, X) {
    const n = d.length, cl = col(d, 'close'), eF = ema(cl, p.fast), eS = ema(cl, p.slow), rsi = rsiA(cl, p.rsiLen), atr = atrA(d, p.atrLen);
    const adx = REG.find((r) => r.id === 'adx').run(d, { len: p.adxLen, lvl: 0 }, {}).lines[0].a;
    const vol = col(d, 'volume'), vma = sma(vol, p.volLen), hv = hasVol(d);
    const notes = [];
    /* HTF (يومي) بدون repaint: آخر يوم مكتمل فقط */
    let hOk = null; const ivl = (X && X.ivl) || 0;
    if (p.useHtf) {
      const D = X && X.htf, he = D && D.length >= p.fast ? ema(D.map((x) => x.close), p.fast) : null;
      if (ivl >= 86400) { hOk = d.map((x, i) => (i && !isn(eF[i - 1]) ? { c: cl[i - 1], e: eF[i - 1] } : null)); }
      else if (he) { hOk = new Array(n).fill(null); let k = -1; for (let i = 0; i < n; i++) { while (k + 1 < D.length && D[k + 1].time + 86400 <= d[i].time) k++; if (k >= p.fast - 1) hOk[i] = { c: D[k].close, e: he[k] }; } }
      else notes.push(D ? 'فلتر الفريم الأكبر معطّل: الشموع اليومية أقل من ' + p.fast : 'فلتر الفريم الأكبر: بيحمّل الشموع اليومية...');
    }
    const useVol = p.useVol && hv; if (p.useVol && !hv) notes.push('فلتر الحجم متجاهَل: مفيش حجم للرمز');
    const cond = (i, dir) => {
      if ([eF[i], eS[i], adx[i], rsi[i], atr[i]].some(isn)) return false;
      const t = dir > 0 ? eF[i] > eS[i] && cl[i] > eF[i] && rsi[i] > 50 : eF[i] < eS[i] && cl[i] < eF[i] && rsi[i] < 50;
      if (!t || !(adx[i] > p.adxMin)) return false;
      if (useVol && !(vol[i] > vma[i] * p.volMult)) return false;
      if (p.useHtf && hOk) { const h = hOk[i]; if (h && !(dir > 0 ? h.c > h.e : h.c < h.e)) return false; }
      return true;
    };
    const cm = p.comm / 100, sl = p.slip / 100;
    let eq = p.cap, peak = eq, mdd = 0, pos = null; const trades = [], markers = [], stopA = new Array(n).fill(null);
    const prevL = new Array(n).fill(false), prevS = new Array(n).fill(false);
    const close = (i, px, why) => {
      const dir = pos.dir, ex = px - dir * px * sl, gross = (ex - pos.ep) * dir * pos.q, fee = (pos.ep + ex) * pos.q * cm, pnl = gross - fee;
      eq += pnl; peak = Math.max(peak, eq); mdd = Math.max(mdd, (peak - eq) / peak * 100); trades.push({ dir, pnl, r: pnl / pos.risk, why, i0: pos.i, i1: i, ep: pos.ep, s0: pos.s0, xp: ex, pct: (ex - pos.ep) * dir / pos.ep * 100 });
      markers.push({ i, pos: dir > 0 ? 'aboveBar' : 'belowBar', shape: 'circle', c: pnl >= 0 ? '#26a69a' : '#ef5350', t: why }); pos = null;
    };
    for (let i = 1; i < n; i++) {
      const lc = cond(i, 1), sc = p.short ? cond(i, -1) : false; prevL[i] = lc; prevS[i] = sc;
      if (pos) {
        /* الوقف الحالي فعّال طول الشمعة دي. لو في فجوة بيتنفذ على الافتتاح (أسوأ) */
        const hit = pos.dir > 0 ? d[i].low <= pos.stop : d[i].high >= pos.stop;
        if (hit) { const gap = pos.dir > 0 ? d[i].open < pos.stop : d[i].open > pos.stop; close(i, gap ? d[i].open : pos.stop, gap ? 'وقف (فجوة)' : 'وقف'); }
        else {
          if (p.trendExit && (pos.dir > 0 ? cl[i] < eF[i] : cl[i] > eF[i])) close(i, cl[i], 'كسر EMA');
          else if (!isn(atr[i])) { const ns = pos.dir > 0 ? Math.max(pos.stop, cl[i] - atr[i] * p.trail) : Math.min(pos.stop, cl[i] + atr[i] * p.trail); pos.stop = ns; }
        }
      }
      if (!pos && !isn(atr[i])) {
        const dir = lc && !prevL[i - 1] ? 1 : sc && !prevS[i - 1] ? -1 : 0;
        if (dir && eq > 0) {
          const ep = cl[i] + dir * cl[i] * sl, sd = atr[i] * p.sl, stop = cl[i] - dir * sd;
          const rpu = sd + sl * cl[i] + (ep + stop) * cm + sl * stop;           /* مخاطرة للوحدة مع الانزلاق والعمولة */
          const q = Math.min(eq * p.risk / 100 / rpu, eq * p.maxPos / 100 / ep);
          if (q > 0 && isFinite(q)) { pos = { dir, q, ep, stop, s0: stop, i, risk: q * rpu }; markers.push({ i, pos: dir > 0 ? 'belowBar' : 'aboveBar', shape: dir > 0 ? 'arrowUp' : 'arrowDown', c: dir > 0 ? '#26a69a' : '#ef5350', t: dir > 0 ? 'شراء' : 'بيع' }); }
        }
      }
      if (pos) stopA[i] = pos.stop;
    }
    const w = trades.filter((t) => t.pnl > 0), gp = w.reduce((s, t) => s + t.pnl, 0), gl = -trades.filter((t) => t.pnl <= 0).reduce((s, t) => s + t.pnl, 0);
    const net = eq - p.cap;
    const stats = ['استراتيجيتي (ترجمة JS، مش Pine)', 'الصفقات: ' + trades.length + (pos ? ' (+1 مفتوحة)' : ''), 'نسبة الربح: ' + (trades.length ? (w.length / trades.length * 100).toFixed(0) + '%' : '-'), 'صافي الربح: ' + (net >= 0 ? '+' : '') + net.toFixed(0) + ' (' + (net / p.cap * 100).toFixed(1) + '%)', 'أقصى تراجع (صفقات مقفولة): ' + mdd.toFixed(1) + '%', 'Profit Factor: ' + (gl > 0 ? (gp / gl).toFixed(2) : trades.length ? '∞' : '-')].concat(notes);
    markers.sort((a, b) => a.i - b.i);
    const tr = trades.slice(); if (pos) tr.push({ dir: pos.dir, open: true, i0: pos.i, i1: n - 1, ep: pos.ep, s0: pos.s0, stopNow: pos.stop });
    return { lines: [L(eF, C.f, 2), L(eS, C.s, 2), L(stopA, C.stop, 1.5, 0, { gaps: true })], markers, stats, trades: tr };
  }
  add({ id: 'mine', name: 'استراتيجيتي (Trend Filter Pro v2، ترجمة JS)', grp: 'o', approx: true,
    p: { fast: 50, slow: 200, adxLen: 14, adxMin: 20, rsiLen: 14, useHtf: 1, useVol: 0, volLen: 20, volMult: 1.2, atrLen: 14, sl: 2, trail: 3, risk: 1, maxPos: 100, trendExit: 0, short: 0, comm: 0.1, slip: 0.05, cap: 100000 },
    lbl: { fast: 'EMA السريع', slow: 'EMA البطيء', adxLen: 'ADX فترة', adxMin: 'ADX الحد الأدنى', rsiLen: 'RSI فترة', useHtf: 'فلتر الفريم اليومي (1 تشغيل / 0 إيقاف)', useVol: 'فلتر الحجم (1/0)', volLen: 'Volume MA', volMult: 'Volume مضاعف', atrLen: 'ATR فترة', sl: 'الوقف الأولي (x ATR)', trail: 'الوقف المتحرك (x ATR)', risk: 'المخاطرة لكل صفقة (% من الرصيد)', maxPos: 'أقصى حجم صفقة (% من الرصيد)', trendExit: 'خروج عند كسر EMA السريع (1/0)', short: 'تفعيل البيع Short (1/0)', comm: 'العمولة % (لكل جهة)', slip: 'الانزلاق % (لكل جهة)', cap: 'رصيد البداية' },
    c: { f: '#ff9800', s: '#2962ff', stop: '#ef5350' }, clbl: { f: 'لون EMA السريع', s: 'لون EMA البطيء', stop: 'لون خط الوقف' }, run: runMine });

  root.IND2 = { REG, runMine, sma, ema, rma, stdev, rsiA, atrA, hasVol, isn };
  if (typeof module !== 'undefined') module.exports = root.IND2;
})(typeof window !== 'undefined' ? window : globalThis);

/* helpers: storage, data sources, indicators */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const store = {
  get(k, d) { try { const v = localStorage.getItem('smcc:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('smcc:' + k, JSON.stringify(v)); } catch (e) {} },
};
const TFS = { '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400, '1d': 86400, '1w': 604800 };
const AGR = { '7m': '1m', '3h': '1h' }; /* فريمات مخصصة بتتجمّع من فريم مصدر */
TFS['7m'] = 420; TFS['3h'] = 10800;
const YF = { '5m': ['5m', '5d'], '15m': ['15m', '1mo'], '30m': ['30m', '1mo'], '1h': ['1h', '6mo'], '1d': ['1d', '5y'], '1w': ['1wk', 'max'] };
YF['3h'] = ['1h', '6mo']; /* للأسهم: 3 ساعات بتتجمّع من الساعة */
const HOSTS = ['https://data-api.binance.vision', 'https://api.binance.com', 'https://api1.binance.com'];
const symKey = (s) => s.k + ':' + s.s;
const symLabel = (s) => s.s;

async function binGet(path) {
  let err = null;
  for (const h of HOSTS) {
    try {
      const r = await fetch(h + path);
      if (r.ok) return await r.json();
      err = new Error('HTTP ' + r.status);
      if (r.status === 400) break;
    } catch (e) { err = e; }
  }
  throw err || new Error('fetch failed');
}
function parseK(a) { return a.map((k) => ({ time: Math.floor(k[0] / 1000), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5], tb: +k[9] })); }
function cleanC(a) {
  /* v75: استبعاد أي شمعة سعرها صفر أو غير منتهي (بنتيج من Yahoo أحياناً لشمعة يوم لسه مااتداولش) */
  const ok = [];
  for (const c of a) { if (!c) continue; if (!isFinite(c.close) || c.close <= 0) continue; if (!isFinite(c.open) || !isFinite(c.high) || !isFinite(c.low)) continue; ok.push(c); }
  ok.sort((x, y) => x.time - y.time);
  const o = [];
  for (const c of ok) { if (o.length && o[o.length - 1].time === c.time) o[o.length - 1] = c; else o.push(c); }
  return o;
}
function aggC(cs, secs) {
  const out = []; let cur = null;
  for (const c of cs) {
    const bt = Math.floor(c.time / secs) * secs;
    if (!cur || bt > cur.time) { if (cur) out.push(cur); cur = { time: bt, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 }; }
    else { cur.high = Math.max(cur.high, c.high); cur.low = Math.min(cur.low, c.low); cur.close = c.close; cur.volume = (cur.volume || 0) + (c.volume || 0); }
  }
  if (cur) out.push(cur);
  return out;
}
async function loadCandles(sym, tf, before) {
  if (sym.k === 'c') {
    const iv = (typeof AGR !== 'undefined' && AGR[tf]) || tf;
    let q = `/api/v3/klines?symbol=${sym.s}&interval=${iv}&limit=${before ? 500 : (window.__SMC_FIRST || 500)}`;
    if (before) q += `&endTime=${before * 1000 - 1}`;
    const cs = parseK(await binGet(q));
    return { candles: AGR[tf] ? aggC(cs, TFS[tf]) : cs };
  }
  if (before) return { candles: [] };
  const m = YF[tf] || YF['1d'];
  const r = await fetch(`/api/yf?symbol=${encodeURIComponent(sym.s)}&interval=${m[0]}&range=${m[1]}`);
  const d = await r.json();
  if (d.error) throw new Error(d.error);
  let cs = cleanC(d.candles.filter((x) => x.h != null && x.l != null).map((x) => ({ time: Math.floor(x.t / 1000), open: x.o, high: x.h, low: x.l, close: x.c, volume: x.v || 0 })));
  if (typeof AGR !== 'undefined' && AGR[tf]) cs = aggC(cs, TFS[tf]);
  return { candles: cs, name: d.name, currency: d.currency, exchange: d.exchange };
}
function precisionFor(p) { return p >= 10000 ? 0 : p >= 1000 ? 1 : p >= 10 ? 3 : p >= 1 ? 4 : p >= 0.1 ? 5 : p >= 0.01 ? 6 : 8; }
function fmtP(p, d) {
  if (p == null || isNaN(p)) return '-';
  d = d == null ? precisionFor(Math.abs(p)) : d;
  return p.toLocaleString('en-US', { minimumFractionDigits: Math.min(d, 2), maximumFractionDigits: d });
}
const pad = (n) => String(n).padStart(2, '0');
function fmtTime(t, withDate = true) {
  const d = new Date(t * 1000);
  const hm = pad(d.getHours()) + ':' + pad(d.getMinutes());
  return withDate ? d.getDate() + '/' + (d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2) + ' ' + hm : hm;
}

/* indicators: return arrays of {time,value} */
function smaS(c, n) { const o = []; let s = 0; for (let i = 0; i < c.length; i++) { s += c[i].close; if (i >= n) s -= c[i - n].close; if (i >= n - 1) o.push({ time: c[i].time, value: s / n }); } return o; }
function emaS(c, n) { const o = []; const k = 2 / (n + 1); let e = null; for (let i = 0; i < c.length; i++) { e = e == null ? c[i].close : c[i].close * k + e * (1 - k); if (i >= n - 1) o.push({ time: c[i].time, value: e }); } return o; }
function bollS(c, n = 20, m = 2) {
  const u = [], l = [], mid = [];
  for (let i = n - 1; i < c.length; i++) {
    let s = 0; for (let j = i - n + 1; j <= i; j++) s += c[j].close; const mean = s / n;
    let v = 0; for (let j = i - n + 1; j <= i; j++) v += (c[j].close - mean) ** 2; const sd = Math.sqrt(v / n);
    u.push({ time: c[i].time, value: mean + m * sd }); l.push({ time: c[i].time, value: mean - m * sd }); mid.push({ time: c[i].time, value: mean });
  }
  return { u, l, mid };
}
function rsiS(c, n = 14) {
  const o = []; let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i].close - c[i - 1].close, up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) { g += up; l += dn; if (i === n) { g /= n; l /= n; o.push({ time: c[i].time, value: l === 0 ? 100 : 100 - 100 / (1 + g / l) }); } }
    else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; o.push({ time: c[i].time, value: l === 0 ? 100 : 100 - 100 / (1 + g / l) }); }
  }
  return o;
}
function macdS(c, f = 12, s = 26, sg = 9) {
  const ef = emaRaw(c.map((x) => x.close), f), es = emaRaw(c.map((x) => x.close), s);
  const m = c.map((_, i) => ef[i] - es[i]);
  const sig = emaRaw(m, sg);
  const hist = [], ml = [], sl = [];
  for (let i = s - 1; i < c.length; i++) {
    ml.push({ time: c[i].time, value: m[i] }); sl.push({ time: c[i].time, value: sig[i] });
    const h = m[i] - sig[i];
    hist.push({ time: c[i].time, value: h, color: h >= 0 ? 'rgba(38,166,154,.7)' : 'rgba(239,83,80,.7)' });
  }
  return { hist, ml, sl };
}
function emaRaw(a, n) { const k = 2 / (n + 1); const o = []; let e = a[0]; for (let i = 0; i < a.length; i++) { e = i === 0 ? a[0] : a[i] * k + e * (1 - k); o.push(e); } return o; }

/* ---- extra indicators (v8) ---- */
function wilder(arr, n) { const o = []; let s = 0; for (let i = 0; i < arr.length; i++) { if (i < n) { s += arr[i]; if (i === n - 1) o[i] = s / n; } else o[i] = (o[i - 1] * (n - 1) + arr[i]) / n; } return o; }
function trS(c) { return c.map((x, i) => i ? Math.max(x.high - x.low, Math.abs(x.high - c[i - 1].close), Math.abs(x.low - c[i - 1].close)) : x.high - x.low); }
function atrS(c, n = 14) { const w = wilder(trS(c), n), o = []; for (let i = n - 1; i < c.length; i++) o.push({ time: c[i].time, value: w[i] }); return o; }
function vwapS(c, tfSec) {
  const o = []; if (tfSec >= 86400) return o; let day = -1, pv = 0, vv = 0;
  for (const x of c) { const d = Math.floor(x.time / 86400); if (d !== day) { day = d; pv = 0; vv = 0; } const v = x.volume || 0; pv += (x.high + x.low + x.close) / 3 * v; vv += v; if (vv > 0) o.push({ time: x.time, value: pv / vv }); }
  return o;
}
function stochS(c, n = 14, sk = 3, sd = 3) {
  const raw = []; for (let i = n - 1; i < c.length; i++) { let hi = -Infinity, lo = Infinity; for (let j = i - n + 1; j <= i; j++) { hi = Math.max(hi, c[j].high); lo = Math.min(lo, c[j].low); } raw.push(hi === lo ? 50 : (c[i].close - lo) / (hi - lo) * 100); }
  const sma = (a, m) => a.map((_, i) => i < m - 1 ? null : a.slice(i - m + 1, i + 1).reduce((s, v) => s + v, 0) / m);
  const k = sma(raw, sk), kk = k.filter((v) => v != null), d = sma(kk, sd);
  const K = [], D = []; let ki = 0;
  for (let i = 0; i < raw.length; i++) { if (k[i] == null) continue; const t = c[i + n - 1].time; K.push({ time: t, value: k[i] }); if (d[ki] != null) D.push({ time: t, value: d[ki] }); ki++; }
  return { K, D };
}
function supertrendS(c, n = 10, m = 3) {
  const w = wilder(trS(c), n), up = [], dn = []; let fu = 0, fl = 0, dir = 1, pc = null;
  for (let i = n - 1; i < c.length; i++) {
    const hl = (c[i].high + c[i].low) / 2, bu = hl + m * w[i], bl = hl - m * w[i];
    if (pc == null) { fu = bu; fl = bl; dir = 1; } else {
      fu = (bu < fu || pc > fu) ? bu : fu; fl = (bl > fl || pc < fl) ? bl : fl;
      if (dir === 1 && c[i].close < fl) dir = -1; else if (dir === -1 && c[i].close > fu) dir = 1;
    }
    pc = c[i].close; const v = dir === 1 ? fl : fu, t = c[i].time;
    if (dir === 1) { up.push({ time: t, value: v }); dn.push({ time: t }); } else { dn.push({ time: t, value: v }); up.push({ time: t }); }
  }
  return { up, dn };
}
function ichiS(c, step, T = 9, K = 26, B = 52) {
  const hl = (i, n) => { let hi = -Infinity, lo = Infinity; for (let j = i - n + 1; j <= i; j++) { hi = Math.max(hi, c[j].high); lo = Math.min(lo, c[j].low); } return (hi + lo) / 2; };
  const ten = [], kij = [], sa = [], sb = [];
  for (let i = 0; i < c.length; i++) {
    const t = c[i].time, ft = t + K * step;
    if (i >= T - 1) ten.push({ time: t, value: hl(i, T) });
    if (i >= K - 1) kij.push({ time: t, value: hl(i, K) });
    if (i >= Math.max(T, K) - 1) sa.push({ time: ft, value: (hl(i, T) + hl(i, K)) / 2 });
    if (i >= B - 1) sb.push({ time: ft, value: hl(i, B) });
  }
  return { ten, kij, sa, sb };
}

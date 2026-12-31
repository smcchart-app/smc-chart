/* helpers: storage, data sources, indicators */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
/* v147: كل مفاتيح بيانات المستخدم مربوطة بالهوية. الهوية بتيجي من /api/auth/me بس،
   وبتتخزن في smcc:_uid كتلميح للجهاز وبتتأكد من السيرفر في كل تحميل.
   الزائر ليه namespace مستقل (_g:) والحساب ليه (_u:<id>:) — مفيش مفتاح مشترك. */
const SMCC_ID = { uid: '' };
try { SMCC_ID.uid = localStorage.getItem('smcc:_uid') || ''; } catch (e) {}
const SMCC_DEVICE = { _uid: 1, tok: 1, _acctBarHide: 1 };   /* على مستوى الجهاز، مش بيانات حساب */
function smccNS() { return SMCC_ID.uid ? '_u:' + SMCC_ID.uid + ':' : '_g:'; }
function smccKey(k) { return 'smcc:' + (SMCC_DEVICE[k] ? '' : smccNS()) + k; }
const store = {
  get(k, d) { try { const v = localStorage.getItem(smccKey(k)); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(smccKey(k), JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(smccKey(k)); } catch (e) {} },
  keys() {
    const pre = smccKey(''), out = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf(pre) === 0) out.push(k.slice(pre.length)); } } catch (e) {}
    return out;
  },
  /* وصول خام لـnamespace معيّن — للترحيل والمطالبة بس */
  at(ns) {
    const pre = 'smcc:' + ns;
    return {
      keys() { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf(pre) === 0) out.push(k.slice(pre.length)); } } catch (e) {} return out; },
      move(k, toNs) { try { const v = localStorage.getItem(pre + k); if (v == null) return; localStorage.setItem('smcc:' + toNs + k, v); localStorage.removeItem(pre + k); } catch (e) {} },
      del(k) { try { localStorage.removeItem(pre + k); } catch (e) {} },
    };
  },
};
const TFS = { '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '4h': 14400, '1d': 86400, '1w': 604800 };
const AGR = { '7m': '1m', '3h': '1h' }; /* فريمات مخصصة بتتجمّع من فريم مصدر */
TFS['7m'] = 420; TFS['3h'] = 10800;
const YF = { '5m': ['5m', '5d'], '15m': ['15m', '1mo'], '30m': ['30m', '1mo'], '1h': ['1h', '6mo'], '1d': ['1d', '5y'], '1w': ['1wk', 'max'] };
YF['3h'] = ['1h', '6mo']; /* للأسهم: 3 ساعات بتتجمّع من الساعة */
const HOSTS = ['https://data-api.binance.vision', 'https://api.binance.com', 'https://api1.binance.com'];
/* ---- v133: منصات تانية غير Binance ---- */
const VEN = { binance: 'Binance', bybit: 'Bybit', okx: 'OKX', gate: 'Gate' };
const VEN_SHORT = { bybit: 'BY', okx: 'OKX', gate: 'GT' };
const venueOf = (s) => (s && s.k === 'c') ? (s.x || 'binance') : 'yahoo';
const symDisp = (s) => s.d ? String(s.d) : (s.k === 's' ? s.s : (s.x && s.x !== 'binance' ? s.s.replace(/[-_]/g, '') : s.s));
const symKey = (s) => s.k + (s.x && s.x !== 'binance' ? '@' + s.x : '') + ':' + s.s;
const symLabel = (s) => symDisp(s);
/* ================= v140: طبقة تحويل أسماء الرموز =================
   المتداول بيكتب XAUUSD أو «ذهب» أو US100 أو US10Y، وياهو مش عارف الأسماء دي.
   الجدول ده بيحوّل الاسم الشائع أو العربي لرمز المصدر اللي بيرجّع بيانات فعلًا.
   بيتطبّق في مكانين: البحث (بيعرض صف تحويل واضح) وتحميل الشموع (للرموز المحفوظة القديمة). */
const SYM_ALIAS = [
  /* معادن */
  { s: 'GC=F', n: 'ذهب · عقود COMEX (متأخر)', a: ['XAUUSD', 'GOLD', 'XAU', 'GOLDSPOT', 'ذهب', 'الدهب', 'الذهب', 'دهب', 'اونصة', 'الاونصة'] },
  { s: 'SI=F', n: 'فضة · عقود COMEX (متأخر)', a: ['XAGUSD', 'SILVER', 'XAG', 'فضة', 'الفضة', 'فضه', 'الفضه'] },
  { s: 'PL=F', n: 'بلاتين (متأخر)', a: ['XPTUSD', 'PLATINUM', 'بلاتين', 'البلاتين'] },
  { s: 'PA=F', n: 'بلاديوم (متأخر)', a: ['XPDUSD', 'PALLADIUM', 'بلاديوم', 'البلاديوم'] },
  { s: 'HG=F', n: 'نحاس (متأخر)', a: ['COPPER', 'نحاس', 'النحاس'] },
  /* طاقة */
  { s: 'CL=F', n: 'نفط WTI (متأخر)', a: ['USOIL', 'WTI', 'OIL', 'CRUDE', 'CRUDEOIL', 'نفط', 'النفط', 'زيت', 'الزيت'] },
  { s: 'BZ=F', n: 'نفط برنت (متأخر)', a: ['UKOIL', 'BRENT', 'برنت', 'نفطبرنت'] },
  { s: 'NG=F', n: 'غاز طبيعي (متأخر)', a: ['NATGAS', 'GAS', 'غاز', 'الغاز', 'غازطبيعي'] },
  /* مؤشرات */
  { s: '^NDX', n: 'ناسداك 100 (متأخر)', a: ['US100', 'NAS100', 'NDX', 'NASDAQ100', 'NASDAQ', 'ناسداك', 'ناسداك100'] },
  { s: '^GSPC', n: 'ستاندرد آند بورز 500 (متأخر)', a: ['US500', 'SPX', 'SPX500', 'SP500', 'S&P500', 'ستاندرداندبورز', 'ستاندرد', 'سب500'] },
  { s: '^DJI', n: 'داو جونز (متأخر)', a: ['US30', 'DOW', 'DJI', 'DOWJONES', 'داو', 'داوحونز'] },
  { s: '^RUT', n: 'راسل 2000 (متأخر)', a: ['US2000', 'RUT', 'RUSSELL2000', 'راسل'] },
  { s: '^VIX', n: 'مؤشر التقلب VIX', a: ['VIX', 'فيكس', 'التقلب'] },
  { s: 'DX-Y.NYB', n: 'مؤشر الدولار DXY', a: ['DXY', 'USDX', 'دولاراندكس', 'مؤشردولار'] },
  { s: '^TNX', n: 'عائد سند 10 سنين (متأخر)', a: ['US10Y', 'TNX', 'US10', 'عائد', 'العائد', 'عوائد', 'العوائد', 'عائد10', 'سند10'] },
  { s: '^GDAXI', n: 'داكس ألماني (متأخر)', a: ['DAX', 'DAX40', 'داكس', 'دكس'] },
  { s: '^FTSE', n: 'فوتسي 100 (متأخر)', a: ['FTSE', 'UK100', 'فوتسي'] },
  { s: '^N225', n: 'نيكاي 225 (متأخر)', a: ['NIKKEI', 'JP225', 'N225', 'نيكاي'] },
  { s: '^HSI', n: 'هانج سنج (متأخر)', a: ['HSI', 'HK50', 'هانجسنج', 'هانج'] },
  /* أسماء كانت بتوصل لرمز ميت عند ياهو */
  { s: 'GC=F', n: 'ذهب · عقود COMEX (متأخر)', a: ['XAUUSD=X'] },
  /* أزواج فوركس بالأسماء العربية */
  { s: 'EURUSD=X', n: 'يورو / دولار · فوركس (متأخر)', a: ['يورودولار', 'اليورودولار', 'يورو', 'EUR'] },
  { s: 'GBPUSD=X', n: 'باوند / دولار · فوركس (متأخر)', a: ['باونددولار', 'الجنيهالاسترليني', 'باوند', 'GBP'] },
  { s: 'JPY=X', n: 'دولار / ين · فوركس (متأخر)', a: ['دولارين', 'الين', 'ين'] },
  { s: 'EGP=X', n: 'دولار / جنيه مصري · فوركس (متأخر)', a: ['دولارمصري', 'الجنيهالمصري', 'جنيه'] },
];
const ALIAS_MAP = new Map();
function symNorm(raw) {
  let t = String(raw == null ? '' : raw).trim().toUpperCase();
  t = t.replace(/\s+/g, '').replace(/_/g, '').replace(/ـ/g, '');
  t = t.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  return t;
}
SYM_ALIAS.forEach((e) => { e.a.forEach((k) => { const n = symNorm(k); if (n && !ALIAS_MAP.has(n)) ALIAS_MAP.set(n, e); }); });
function aliasLookup(raw) {
  const k = symNorm(raw);
  if (!k) return null;
  if (ALIAS_MAP.has(k)) return ALIAS_MAP.get(k);
  if (k.indexOf('ال') === 0 && ALIAS_MAP.has(k.slice(2))) return ALIAS_MAP.get(k.slice(2));
  return null;
}
/* زوج فوركس: EURUSD، EUR/USD، USDJPY … ياهو عنده EURUSD=X و JPY=X
   بنقبل بس عملتين معروفين، وبنرفض أي حاجة فيها نقطة أو شرطة (زي COMI.CA) عشان ما نكسرش رمز سهم */
const FX_CUR = 'USD EUR GBP JPY CHF CAD AUD NZD CNY TRY EGP SAR AED SEK NOK DKK MXN ZAR INR KWD QAR JOD RUB BRL PLN HUF CZK ILS SGD HKD THB KRW TWD MYR IDR PHP VND PKR NGN KES'.split(' ');
function fxLookup(raw) {
  const src = symNorm(raw);
  if (/[^A-Z\/]/.test(src)) return null;
  const t = src.replace(/\//g, '');
  if (!/^[A-Z]{6}$/.test(t)) return null;
  const b = t.slice(0, 3), q = t.slice(3);
  if (FX_CUR.indexOf(b) < 0 || FX_CUR.indexOf(q) < 0) return null;
  return { s: b === 'USD' ? q + '=X' : t + '=X', disp: b + '/' + q, n: 'فوركس · ياهو (متأخر)' };
}
/* زوج عملة على Binance: BTCUSDT، ETHUSDT، SOLUSDT … */
function cryptoLookup(raw) {
  const t = symNorm(raw);
  if (!/^[A-Z0-9]{2,10}(USDT|USDC|FDUSD|TUSD|BTC|ETH)$/.test(t)) return null;
  if (/^(USDT|USDC|FDUSD|TUSD|BTC|ETH)$/.test(t)) return null;
  return t;
}
/* صفوف التحويل اللي بتظهر في البحث */
function aliasRows(raw) {
  const t = symNorm(raw);
  if (!t) return [];
  const out = [], seen = new Set();
  const push = (sym, disp, label, tag) => { const k = symKey(sym); if (seen.has(k)) return; seen.add(k); out.push({ sym, disp, label, tag }); };
  const exact = aliasLookup(raw);
  if (exact) push({ k: 's', s: exact.s, d: t }, t, 'تحويل الاسم · ' + exact.n, 'شائع');
  if (t.length >= 2) SYM_ALIAS.forEach((e) => { if (e.a.some((k) => { const n = symNorm(k); return n.length >= 2 && n.indexOf(t) >= 0; })) push({ k: 's', s: e.s }, e.s, e.n, 'شائع'); });
  const fx = fxLookup(raw);
  if (fx) push({ k: 's', s: fx.s }, fx.disp, fx.n, 'فوركس');
  const cp = cryptoLookup(raw);
  if (cp) push({ k: 'c', s: cp }, cp, 'عملة · Binance', '');
  return out;
}
const XTF = {
  bybit: { '1m': '1', '5m': '5', '15m': '15', '30m': '30', '1h': '60', '4h': '240', '1d': 'D', '1w': 'W' },
  okx: { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '4h': '4H', '1d': '1D', '1w': '1W' },
  gate: { '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '4h': '4h', '1d': '1d', '1w': '7d' },
};
const XWS = { bybit: 'wss://stream.bybit.com/v5/public/spot', okx: 'wss://ws.okx.com/ws/v5/public', gate: 'wss://api.gateio.ws/ws/v4/' };

/* v183: مهلة ٤ ثواني لكل طلب بيانات — طلب معلّق ما يعلّقش الواجهة ولا يخلّي «جارٍ التحميل» شغال للأبد */
function timedFetch(url, opt, ms) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const o = Object.assign({}, opt || {});
  if (ctl) o.signal = ctl.signal;
  const t = setTimeout(() => { try { ctl && ctl.abort(); } catch (e) {} }, ms || 4000);
  return fetch(url, o).finally(() => clearTimeout(t));
}
async function binGet(path) {
  let err = null;
  for (const h of HOSTS) {
    try {
      const r = await timedFetch(h + path, null, 4000);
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
async function loadCandlesRaw(sym, tf, before) {
  if (sym.k === 'c') {
    const iv = (typeof AGR !== 'undefined' && AGR[tf]) || tf;
    const lim = before ? 500 : (window.__SMC_FIRST || 500);
    const x = venueOf(sym);
    if (x !== 'binance') {
      const key = _baseOf(sym.s) + '|' + tf;
      const tgt = _vFix[key] || { x, s: sym.s };
      let cs = await fetchVenueC(tgt.x, tgt.s, iv, lim, before);
      let used = tgt;
      if (!before && !_vFix[key] && (tf === '1m' || tf === '5m')) {
        const ratio = _zeroRatio(cs);
        if (ratio > 0.6) {
          const cands = ['binance', 'bybit', 'okx', 'gate'].filter((v) => v !== tgt.x).map((v) => ({ x: v, s: VFMT[v](_baseOf(sym.s)) }));
          let best = null;
          for (const cd of cands.slice(0, 3)) {
            try { const g = await fetchVenueC(cd.x, cd.s, iv, lim, before); const r2 = _zeroRatio(g); if (r2 < ratio - 0.15 && (!best || r2 < best.r)) best = { x: cd.x, s: cd.s, cs: g, r: r2 }; } catch (e) {}
          }
          if (best) { _vFix[key] = { x: best.x, s: best.s }; cs = best.cs; used = { x: best.x, s: best.s }; }
          else _vFix[key] = { x: tgt.x, s: tgt.s, dead: true };   /* مفيش منصة أحسن — متكررش الفحص */
        }
      }
      const res = { candles: AGR[tf] ? aggC(cs, TFS[tf]) : cs };
      if (used.x !== x) { res.venue = used.x; res.symUsed = used.s; }
      return res;
    }
    let q = `/api/v3/klines?symbol=${sym.s}&interval=${iv}&limit=${lim}`;
    if (before) q += `&endTime=${before * 1000 - 1}`;
    /* v187: نستهلك طلب الـbootstrap اللي بدأ في index.html قبل تحميل أي JS — نفس الرمز/الفريم بس */
    let raw = null;
    if (!before && typeof window !== 'undefined' && window.__smcKl && window.__smcKl.p && window.__smcKl.sym === sym.s && window.__smcKl.tf === tf) {
      /* v189: لو طلب الـbootstrap اتعلّق، ما نستناهوش أكتر من ٣.٥ ثانية — نروح لطلبنا العادي بمهلته وretries */
      try { raw = await Promise.race([window.__smcKl.p, new Promise((r) => setTimeout(() => r(null), 3500))]); } catch (e) { raw = null; }
      window.__smcKl = null;
    }
    const cs = parseK(raw || await binGet(q));
    return { candles: AGR[tf] ? aggC(cs, TFS[tf]) : cs };
  }
  if (before) return { candles: [] };
  const m = YF[tf] || YF['1d'];
  const r = await timedFetch(`/api/yf?symbol=${encodeURIComponent(sym.s)}&interval=${m[0]}&range=${m[1]}`, null, 4000);
  const d = await r.json();
  if (d.error) throw new Error(d.error);
  let cs = cleanC(d.candles.filter((x) => x.h != null && x.l != null).map((x) => ({ time: Math.floor(x.t / 1000), open: x.o, high: x.h, low: x.l, close: x.c, volume: x.v || 0 })));
  if (typeof AGR !== 'undefined' && AGR[tf]) cs = aggC(cs, TFS[tf]);
  return { candles: cs, name: d.name, currency: d.currency, exchange: d.exchange };
}
/* v140: لو المصدر مش عارف الرمز، بنجرّب تحويل الاسم الشائع مرة واحدة قبل ما نعلن الفشل */
async function loadCandles(sym, tf, before) {
  try { return await loadCandlesRaw(sym, tf, before); }
  catch (e) {
    if (sym && sym.k !== 'c' && !before) {
      const a = aliasLookup(sym.s);
      if (a && a.s && a.s !== sym.s) return await loadCandlesRaw({ k: 's', s: a.s, d: symDisp(sym) }, tf, before);
    }
    throw e;
  }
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

/* ================= v133: منصات تانية (Bybit / OKX / Gate) ================= */
async function bybitC(sym, iv, limit, before) {
  let u = `https://api.bybit.com/v5/market/kline?category=spot&symbol=${encodeURIComponent(sym)}&interval=${iv}&limit=${Math.min(limit || 500, 1000)}`;
  if (before) u += '&end=' + (before * 1000 - 1);
  const d = await (await fetch(u)).json();
  if (d.retCode !== 0) throw new Error(d.retMsg || 'bybit');
  return (d.result.list || []).slice().reverse().map((k) => ({ time: Math.floor(+k[0] / 1000), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5], tb: +k[6] }));
}
async function okxC(sym, bar, limit, before) {
  let u;
  if (before) u = `https://www.okx.com/api/v5/market/history-candles?instId=${encodeURIComponent(sym)}&bar=${bar}&limit=${Math.min(limit || 100, 100)}&after=${before * 1000}`;
  else u = `https://www.okx.com/api/v5/market/candles?instId=${encodeURIComponent(sym)}&bar=${bar}&limit=${Math.min(limit || 300, 300)}`;
  const d = await (await fetch(u)).json();
  if (d.code !== '0') throw new Error(d.msg || 'okx');
  return (d.data || []).map((k) => ({ time: Math.floor(+k[0] / 1000), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5], tb: +k[6] })).reverse();
}
async function gateC(sym, iv, limit, before) {
  let u = `https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=${encodeURIComponent(sym)}&interval=${iv}&limit=${Math.min(limit || 500, 1000)}`;
  if (before) u += '&to=' + before;
  const d = await (await fetch(u)).json();
  if (!Array.isArray(d)) throw new Error((d && d.message) || 'gate');
  /* gate: [ts, quoteVol, close, high, low, open, baseVol, closed] */
  return d.map((k) => ({ time: +k[0], open: +k[5], high: +k[3], low: +k[4], close: +k[2], volume: +k[6], tb: +k[1] }));
}
/* v133b: لو الفريم الصغير فاضي (مفيش تداول) على المنصة المختارة، بنجيب الشموع من منصة تانية */
const VFMT = { binance: (b) => b + 'USDT', bybit: (b) => b + 'USDT', okx: (b) => b + '-USDT', gate: (b) => b + '_USDT' };
const _vFix = {};
const _baseOf = (s) => String(s).toUpperCase().replace(/[-_]?(USDT|USDC|FDUSD|TUSD|BTC|ETH|BNB|EUR|TRY|BRL)$/, '');
const _zeroRatio = (cs) => { const t = cs.slice(-200); return t.length ? t.filter((c) => !c.volume).length / t.length : 1; };
async function fetchVenueC(x, s, iv, lim, before) {
  if (x === 'bybit') return bybitC(s, XTF.bybit[iv] || '60', lim, before);
  if (x === 'okx') return okxC(s, XTF.okx[iv] || '1H', lim, before);
  if (x === 'gate') return gateC(s, XTF.gate[iv] || '1h', lim, before);
  let q = `/api/v3/klines?symbol=${s}&interval=${iv}&limit=${lim}`;
  if (before) q += `&endTime=${before * 1000 - 1}`;
  return parseK(await binGet(q));
}
/* قائمة موحّدة: عملة أساسية واحدة لكل رمز، أولوية Binance (الأعمق)، وبعدين أعلى حجم تداول */
let _uniAll = null;
async function loadUniverseAll(force) {
  if (_uniAll && !force) return _uniAll;
  try { const c = JSON.parse(localStorage.getItem('smcc:uni') || 'null'); if (!force && c && Date.now() - c.t < 12 * 3600e3 && c.l && c.l.length > 400) { _uniAll = c.l; return _uniAll; } } catch (e) {}
  const get = (u) => fetch(u).then((r) => r.json()).catch(() => null);
  const [bn, by, byT, ok, okT, gt, gtT] = await Promise.all([
    get('https://api.binance.com/api/v3/ticker/price'),
    get('https://api.bybit.com/v5/market/instruments-info?category=spot&limit=1000'),
    get('https://api.bybit.com/v5/market/tickers?category=spot'),
    get('https://www.okx.com/api/v5/public/instruments?instType=SPOT'),
    get('https://www.okx.com/api/v5/market/tickers?instType=SPOT'),
    get('https://api.gateio.ws/api/v4/spot/currency_pairs'),
    get('https://api.gateio.ws/api/v4/spot/tickers'),
  ]);
  const map = new Map();
  const put = (base, x, sym, vol) => {
    base = String(base || '').toUpperCase(); if (!/^[A-Z0-9]{1,12}$/.test(base)) return;
    const cur = map.get(base);
    if (!cur) { map.set(base, [base, x, sym, +vol || 0]); return; }
    if (cur[1] === 'binance') return;
    if (x === 'binance') { map.set(base, [base, x, sym, 1e12]); return; }
    if ((+vol || 0) > cur[3]) map.set(base, [base, x, sym, +vol || 0]);
  };
  const bq = /(USDT|USDC|FDUSD|TUSD)$/;
  (bn || []).forEach((r) => { const s = r.symbol || ''; if (!bq.test(s) || /(UP|DOWN|BULL|BEAR)USDT$/.test(s)) return; put(s.replace(bq, ''), 'binance', s, 1e12); });
  const byVol = {}; ((byT && byT.result && byT.result.list) || []).forEach((t) => { byVol[t.symbol] = +t.turnover24h || 0; });
  ((by && by.result && by.result.list) || []).forEach((i) => { if (i.quoteCoin !== 'USDT' || i.status !== 'Trading') return; put(i.baseCoin, 'bybit', i.symbol, byVol[i.symbol]); });
  const okVol = {}; ((okT && okT.data) || []).forEach((t) => { okVol[t.instId] = +(t.volCcy24h || t.vol24h || 0); });
  ((ok && ok.data) || []).forEach((i) => { if (i.quoteCcy !== 'USDT' || i.state !== 'live') return; put(i.baseCcy, 'okx', i.instId, okVol[i.instId]); });
  const gtVol = {}; (gtT || []).forEach((t) => { gtVol[t.currency_pair] = +t.quote_volume || 0; });
  (gt || []).forEach((p) => { if (p.quote !== 'USDT' || (p.trade_status && p.trade_status !== 'tradable')) return; put(p.base, 'gate', p.id, gtVol[p.id]); });
  const l = [...map.values()].map((r) => [r[0], r[1], r[2]]);
  if (l.length > 400) { _uniAll = l; try { localStorage.setItem('smcc:uni', JSON.stringify({ t: Date.now(), l })); } catch (e) {} }
  return l;
}
async function yahooSearch(q) {
  try {
    const r = await fetch('/api/ys?q=' + encodeURIComponent(q));
    const d = await r.json();
    return (d.q || []).filter((x) => x && x.symbol && /EQUITY|ETF|INDEX|FUTURE|CURRENCY|MUTUALFUND/.test(x.type || ''));
  } catch (e) { return []; }
}

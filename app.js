/* SMC Chart: panes, drawings, SMC overlay, replay, watchlist, paper, alerts */
const S = {
  panes: [], act: null, tool: 'select',
  layout: store.get('layout', 1),
  color: store.get('color', '#2962ff'), magnet: store.get('magnet', 'strong'),
  ind: store.get('ind', { ma: [{ on: true, type: 'ema', len: 50, color: '#f7a600' }, { on: false, type: 'sma', len: 200, color: '#e91e63' }, { on: false, type: 'sma', len: 20, color: '#00bcd4' }], boll: false, vol: true, rsi: false, macd: false }),
  smc: store.get("smc", { star: true, tch: true, idm: true, on: true, ob: true, fvg: true, eq: true, grab: true, swing: false }),
  watch: store.get('watch', [{ k: 'c', s: 'BTCUSDT' }, { k: 'c', s: 'ETHUSDT' }, { k: 'c', s: 'SOLUSDT' }, { k: 'c', s: 'BNBUSDT' }, { k: 'c', s: 'XRPUSDT' }, { k: 's', s: 'AAPL' }, { k: 's', s: 'TSLA' }, { k: 's', s: 'COMI.CA' }]),
  alerts: store.get('alerts', []),
  paper: store.get('paper', { cash: 10000, pos: [], hist: [] }),
  cfg: store.get('cfg', [{ sym: { k: 'c', s: 'BTCUSDT' }, tf: '1h' }, { sym: { k: 'c', s: 'ETHUSDT' }, tf: '1h' }, { sym: { k: 's', s: 'AAPL' }, tf: '1d' }, { sym: { k: 'c', s: 'SOLUSDT' }, tf: '15m' }]),
  last: {}, chg: {},
};

/* v144: مغناطيس بثلاث حالات زي تريدنج فيو — weak (يلزق لو قريب) / strong (يلزق دايمًا) / off (حر) */
const MAG_ORDER = ['weak', 'strong', 'off'];
const MAG_LBL = { weak: 'ضعيف', strong: 'قوي', off: 'ملغي' };
/* v166: حدود الزائر (٣ رسومات + مؤشر واحد) — نفس أرقام plans.json، والفحص من العدّاد الحقيقي */
window.__smcPlanLimits = function () {
  var L = (window.SMCPLANS && window.SMCPLANS.plans) || {};
  var g = L.guest || { drawings: 3, indicators: 1 };
  return { drawings: g.drawings, indicators: g.indicators };
};
window.__smcIsGuest = function () { try { return !(window.SMC_AUTH && window.SMC_AUTH.user); } catch (e) { return true; } };
window.__smcCanDraw = function (pane) {
  try {
    var p = pane || S.act; if (!p) return true;
    var me = window.SMCPLAN;
    var loggedIn = !window.__smcIsGuest();
    if (loggedIn && me && me.limits) {
      var used = (p.drawings || []).filter(function (d) { return !d._deleted; }).length;
      if (used >= me.limits.drawings) { toast('وصلت حد خطتك (' + me.limits.drawings + ' رسمة) — ترقّي من «الخطة» في ملف التعريف'); return false; }
      return true;
    }
    if (!loggedIn) {
      var g = window.__smcPlanLimits();
      /* v176: الحد للزائر على كل الرموز مع بعض، مش لكل رمز لوحده */
      var n = 0, okSum = false;
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (/^smcc:_g:dr:/.test(k)) {
            var v = JSON.parse(localStorage.getItem(k) || '[]');
            n += (v || []).filter(function (d) { return d && !d._deleted; }).length;
            okSum = true;
          }
        }
      } catch (e) { okSum = false; }
      if (!okSum) n = (p.drawings || []).filter(function (d) { return !d._deleted; }).length;
      if (n >= g.drawings) { window.__smcGuestWall && window.__smcGuestWall(); return false; }
      return true;
    }
    return true;
  } catch (e) { return true; }
};
window.__smcCanIndicator = function () {
  try {
    var loggedIn = !window.__smcIsGuest();
    var me = window.SMCPLAN;
    var on = Object.keys(S.ind2 || {}).filter(function (k) { return S.ind2[k] && S.ind2[k].on; }).length;
    var lim = loggedIn && me && me.limits ? me.limits.indicators : window.__smcPlanLimits().indicators;
    if (on >= lim) { if (!loggedIn) window.__smcGuestWall && window.__smcGuestWall(); else toast('وصلت حد المؤشرات في خطتك (' + lim + ')'); return false; }
    return true;
  } catch (e) { return true; }
};
/* v190: حد التنبيهات — الأساسية ٠ تنبيهات، Pro ٢٠٠، Pro+ ٢٠٠٠. الفحص من نفس حدود الخطة */
window.__smcCanAlert = function () {
  try {
    var me = window.SMCPLAN;
    /* الخطة لسه ماجتش: الزائر = أساسية (٠ تنبيهات)، المسجل بنسمح ونستنى plans.js */
    var lim;
    if (me && me.limits && typeof me.limits.alerts === 'number') lim = me.limits.alerts;
    else if (window.__smcIsGuest && window.__smcIsGuest()) lim = 0;
    else return true;
    var n = (S.alerts || []).filter(function (a) { return !a.done; }).length;
    if (lim <= 0) { toast('التنبيهات مش ضمن خطتك — ترقّي لـPro من «الخطة» في ملف التعريف'); return false; }
    if (n >= lim) { toast('وصلت حد التنبيهات في خطتك (' + lim + ')'); return false; }
    return true;
  } catch (e) { return true; }
};
function magMode() {
  const v = S.magnet;
  if (v === true) return 'strong';
  if (v === false) return 'off';
  return MAG_ORDER.indexOf(v) >= 0 ? v : 'strong';
}
function magCycle() {
  const cur = magMode();
  const next = MAG_ORDER[(MAG_ORDER.indexOf(cur) + 1) % MAG_ORDER.length];
  S.magnet = next;
  try { store.set('magnet', next); } catch (e) {}
  try {
    toast('المغناطيس: ' + MAG_LBL[next] + (next === 'weak' ? ' — يلزق على OHLC لو قريب' : next === 'strong' ? ' — يلزق على أقرب OHLC دايمًا' : ' — رسم حر'));
  } catch (e) {}
  try { window.dispatchEvent(new CustomEvent('magchange', { detail: next })); } catch (e) {}
  return next;
}
const IDEF = {
  boll: { len: 20, mult: 2, color: '#4c8dff', mid: '#7a8cff', w: 1 },
  vol: { up: '#26a69a', dn: '#ef5350', a: 0.45 },
  rsi: { len: 14, color: '#b388ff', w: 1.5, ob: 70, os: 30 },
  macd: { f: 12, s: 26, sg: 9, cm: '#2962ff', cs: '#ff9800', w: 1.5, up: '#26a69a', dn: '#ef5350' },
  stoch: { len: 14, sk: 3, sd: 3, ck: '#2962ff', cd: '#ff9800', w: 1.5, ob: 80, os: 20 },
  atr: { len: 14, color: '#26c6da', w: 1.5 },
  vwap: { color: '#ffd54f', w: 2 },
  st: { len: 10, mult: 3, up: '#26a69a', dn: '#ef5350', w: 2 },
  ich: { t: 9, k: 26, b: 52, ct: '#2962ff', ck: '#e91e63', ca: '#26a69a', cb: '#ef5350', w: 1 },
};
const MADEF = [{ type: 'ema', len: 50, color: '#f7a600', w: 1.5 }, { type: 'sma', len: 200, color: '#e91e63', w: 1.5 }, { type: 'sma', len: 20, color: '#00bcd4', w: 1.5 }];
const SDEF = { cb: '#26a69a', cr: '#ef5350', ce: '#f7c948', cg: '#ffb300', fvgA: 0.13, obA: 0.2, lw: 1, labels: true };
/* v194: تطبيع إعدادات المؤشرات — أي مفتاح ناقص (زي c) بياخد الافتراضي، عشان إعدادات قديمة أو جاية من المزامنة ما تكسرش الشارت */
function normInd() {
  const I = S.ind || (S.ind = {});
  I.c = I.c || {};
  for (const k in IDEF) I.c[k] = Object.assign({}, IDEF[k], I.c[k] || {});
  /* v198: أي رقم فاضي أو مش رقم بيرجع للافتراضي (كان ممكن يوصل '' من إعدادات قديمة أو من المزامنة) */
  for (const k in IDEF) { const q = I.c[k], d = IDEF[k]; for (const f in d) { const dv = d[f]; if (typeof dv === 'number') { const v = +q[f]; if (q[f] === '' || q[f] == null || !isFinite(v) || v <= 0) q[f] = dv; } else if (typeof dv === 'string' && (typeof q[f] !== 'string' || !q[f])) q[f] = dv; } }
  /* v198: تطبيع كل متوسط — النوع والفترة واللون لازم يكونوا موجودين، عشان الشيب ما يكتبش «EMA undefined» والخط ما يختفيش.
     الإعدادات القديمة أو الجاية من المزامنة ساعات بتخزّن المتوسط من غير len (أو باسم period القديم). */
  const maNorm = (m, i) => {
    const def = MADEF[i] || MADEF[0];
    const o = (m && typeof m === 'object') ? m : {};
    const t = String(o.type || def.type).toLowerCase();
    o.type = (t === 'sma' || t === 'ema') ? t : def.type;
    let L = +o.len;
    if (!(L > 0) || !isFinite(L)) L = (+o.period > 0 ? +o.period : def.len);
    o.len = Math.max(1, Math.min(1000, Math.round(L)));
    if (!o.color || typeof o.color !== 'string') o.color = def.color;
    if (o.w == null) o.w = def.w;
    o.on = !!o.on;
    return o;
  };
  if (!Array.isArray(I.ma)) I.ma = [];
  { const arr = []; const n = Math.max(3, I.ma.length); for (let i = 0; i < n; i++) arr.push(maNorm(I.ma[i], i)); I.ma = arr; }
  try { store.set('ind', I); } catch (e) {}
  if (I.p && I.p.boll && !I.c.boll.migrated) { I.c.boll.len = +I.p.boll; I.c.boll.migrated = 1; }
  return I;
}
window.__smcNormInd = normInd;
(function () { normInd(); S.smc = Object.assign({}, SDEF, S.smc); })();
const hexA = (h, a) => { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h || ''); return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : h; };
{ const v = store.get('subH', 0); if (v) { S.subH = v; document.documentElement.style.setProperty('--subh', v + 'px'); } }
const saveInd = () => store.set('ind', S.ind), saveSmc = () => store.set('smc', S.smc);
/* v108: افتراضيات الرسم المحفوظة — أي رسمة جديدة تبدأ بنفس الحجم/السمك/الموضع اللي اختاره المستخدم آخر مرة
   (طلب 2026-12-24: «عاوز كل ما ارسم يختار حجم الخط ده»). الحجم الافتراضي للنص 1px زي ما طلب. */
const DRD_DEF = { w: 1, ds: 0, fs: 14, fw: 600, tpos: 'inside', tal: 'center', lpos: 'inside' };
S.drD = Object.assign({}, DRD_DEF, store.get('drD', {}) || {});
/* v108: المستخدم أكد إن 1px المقصودة سُمك الرسم — حجم النص الافتراضي 14 (وأي قيمة 1 محفوظة من تجربة بترجع 14) */
if (S.drD.v108mig !== 1) { if (S.drD.fs === 1) S.drD.fs = 14; S.drD.v108mig = 1; try { store.set('drD', S.drD); } catch (e) {} }
const saveDrD = () => store.set('drD', S.drD);
/* v121: كاش الشموع لكل رمز+فريم — الرجوع لنفس الفريم يبقى فوري من غير شبكة */
const _candleCache = new Map();
/* v182: كاش الشموع على الجهاز — أول رسم فوري من آخر بيانات معروفة، والتحديث من الشبكة بعده.
   مفتاح = رمز|فريم، وكل فريم ليه صلاحية قصيرة (الشمعة الجارية بتتحدّث من الشبكة بعد الرسم). */
const _CC = { max: 6, pre: () => 'smcc:' + smccNS() + 'cnd:' };
const _ccTTL = (tf) => (TFS[tf] <= 900 ? 10 : TFS[tf] <= 1800 ? 20 : TFS[tf] <= 14400 ? 45 : 180) * 60000;
function ccGet(ck, tf) {
  try {
    const raw = localStorage.getItem(_CC.pre() + ck); if (!raw) { window.__smcCacheWhy = 'empty'; return null; }
    const o = JSON.parse(raw);
    if (!o || !o.r || !Array.isArray(o.r.candles) || o.r.candles.length < 2) return null;
    if (!(Date.now() - (+o.t || 0) < _ccTTL(tf))) { window.__smcCacheWhy = 'stale'; return null; }
    window.__smcCacheWhy = 'hit';
    return o;
  } catch (e) { return null; }
}
function ccSet(ck, r) {
  try {
    const pre = _CC.pre();
    localStorage.setItem(pre + ck, JSON.stringify({ t: Date.now(), r: { candles: r.candles, venue: r.venue || null, symUsed: r.symUsed || null, name: r.name || '', currency: r.currency || '' } }));
    const ks = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf(pre) === 0) ks.push(k); }
    if (ks.length > _CC.max) {
      ks.map((k) => { let t = 0; try { t = +JSON.parse(localStorage.getItem(k)).t || 0; } catch (e) {} return [k, t]; })
        .sort((a, b) => a[1] - b[1]).slice(0, ks.length - _CC.max).forEach((x) => { try { localStorage.removeItem(x[0]); } catch (e) {} });
    }
  } catch (e) {}
}
const DR_POS = [['inside', 'داخل الرسم'], ['above', 'فوق'], ['below', 'تحت'], ['right', 'يمين'], ['left', 'شمال']];
const DR_AL = [['left', 'يسار'], ['center', 'وسط'], ['right', 'يمين']];
let toastT; const toast = (m) => { const box = $('#toast'); box.innerHTML = ''; const t = document.createElement('div'); t.textContent = m; box.appendChild(t); clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 1800); };
const uid = () => Math.random().toString(36).slice(2, 9);
const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
const FIBCOL = ['#9e9e9e', '#f44336', '#ff9800', '#4caf50', '#009688', '#2196f3', '#9e9e9e'];
const fibAll = (d) => d.lv || (d.type === 'fibext' ? FIBX : FIB).map((v, k) => ({ v, on: true, c: FIBCOL[k % 7] }));
const fibList = (d) => fibAll(d).filter((l) => l.on);
const dashOf = (d) => d.ds === 1 ? [6, 4] : d.ds === 2 ? [2, 3] : d.ds == null && d.dash ? [6, 4] : [];
const FIBX = [0, 0.618, 1, 1.272, 1.618, 2, 2.618];
const HTF = { '1m': '15m', '5m': '1h', '15m': '4h', '30m': '4h', '1h': '4h', '4h': '1d', '1d': '1w' };
const SVG = {
  select: '<path d="M5 3l12 8-5 1.5L9.5 18z"/>',
  trend: '<path d="M4 18L20 6"/><circle cx="4" cy="18" r="2"/><circle cx="20" cy="6" r="2"/>',
  hline: '<path d="M3 12h18"/><circle cx="12" cy="12" r="2"/>',
  rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
  fib: '<path d="M3 5h18M3 10h18M3 15h18M3 20h18"/>',
  ray: '<path d="M4 18L21 5"/><circle cx="4" cy="18" r="2"/>',
  arrow: '<path d="M4 19L19 5M19 5h-6M19 5v6"/>',
  vline: '<path d="M12 3v18"/><circle cx="12" cy="12" r="2"/>',
  channel: '<path d="M3 15L19 7M3 21L19 13"/>',
  fork: '<path d="M4 18L20 6M9 18L20 12M4 12L14 6"/>',
  fibext: '<path d="M3 5h18M3 9h18M3 14h18M3 20h18"/><path d="M19 3v18" stroke-dasharray="2 2"/>',
  pos: '<rect x="5" y="4" width="14" height="7"/><rect x="5" y="13" width="14" height="7"/>',
  undo: '<path d="M9 7L4 12l5 5M4 12h10a6 6 0 010 8"/>',
  redo: '<path d="M15 7l5 5-5 5M20 12H10a6 6 0 000 8"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  measure: '<path d="M4 18L18 4M4 18l3-1M4 18l1-3M18 4l-3 1M18 4l-1 3"/><path d="M9 15l2 2M12 12l2 2"/>',
  text: '<path d="M6 6h12M12 6v13M9 19h6"/>',
  alert: '<path d="M6 17h12l-1.5-2V11a4.5 4.5 0 00-9 0v4zM10 20h4"/>',
  trash: '<path d="M5 7h14M9 7V5h6v2M7 7l1 12h8l1-12"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  magnet: '<path d="M6 4v8a6 6 0 0012 0V4h-4v8a2 2 0 01-4 0V4z"/>',
  brush: '<path d="M4 17l3-5 3 3 3.4-6 3.6 3"/><circle cx="19" cy="9" r="1.6"/>',
  hray: '<path d="M4 12h17"/><circle cx="4" cy="12" r="2"/>',
};
const TOOLS = [['select', 'مؤشر / تحديد'], ['trend', 'خط ترند'], ['brush', 'فرشاة حرة'], ['hline', 'خط أفقي'], ['hray', 'شعاع أفقي'], ['rect', 'مستطيل'], ['ray', 'شعاع'], ['arrow', 'سهم'], ['vline', 'خط رأسي'], ['channel', 'قناة موازية'], ['fork', 'Pitchfork'], ['fib', 'فيبوناتشي'], ['fibext', 'فيبوناتشي امتداد'], ['pos', 'صفقة (Long/Short)'], ['measure', 'قياس'], ['text', 'نص'], ['alert', 'تنبيه سعر']];

/* ---------------- Pane ---------------- */
class Pane {
  constructor(cfg, i) {
    this.i = i; this.sym = cfg.sym; this.tf = cfg.tf; this.data = []; this.drawings = []; this.sel = null; this.draft = null; this.drag = null; this.dragCur = null;
    this.maS = []; this.rp = null; this.alive = true; this.noMore = false; this.dead = false; this.meas = null; this.wsFail = 0;
    const el = this.el = document.createElement('div'); el.className = 'pane';
    el.innerHTML = `<div class="phead"><b class="ps"></b><span class="pt"></span><span class="o"></span><span class="lw" hidden>المباشر واقف — إعادة</span></div><div class="lg"></div>
      <div class="wrap"><div class="chart"></div><canvas class="ov"></canvas></div>
      <div class="sub rsi"><span class="sublabel">RSI 14</span></div><div class="sub macd"><span class="sublabel">MACD 12 26 9</span></div><div class="sub stoch"><span class="sublabel">Stoch</span></div><div class="sub atr"><span class="sublabel">ATR</span></div>`;
    $('#panes').appendChild(el);
    $$('.sub', el).forEach((sb) => { const h = document.createElement('div'); h.className = 'sh'; h.innerHTML = '<span></span>'; sb.appendChild(h);
      h.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); const y0 = e.clientY, h0 = sb.getBoundingClientRect().height, maxH = Math.max(90, el.getBoundingClientRect().height * 0.6 / Math.max(1, $$('.sub.show', el).length)); try { h.setPointerCapture(e.pointerId); } catch (_) {}
        const mv = (ev) => { const v = Math.round(Math.max(60, Math.min(maxH, h0 + (y0 - ev.clientY)))); document.documentElement.style.setProperty('--subh', v + 'px'); S.subH = v; };
        const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); store.set('subH', S.subH); S.panes.forEach((p) => p.resize()); };
        h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up); }); });
    this.wrap = $('.wrap', el); this.cv = $('canvas', el); this.ctx = this.cv.getContext('2d');
    this.mkChart();
    el.addEventListener('pointerdown', () => this.setActive(), true);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(this.wrap);
    this.bindDraw();
    this.loop = this.loop.bind(this); this.raf = requestAnimationFrame(this.loop);
  }
  baseOpts() {
    return {
      autoSize: true,
      /* الشعار مخفي رسمياً: الإسناد موجود في الفوتر وأسفل البانل الجانبي مع رابط tradingview.com (حسب توثيق attributionLogo الرسمي) */
      layout: { background: { type: 'solid', color: '#131722' }, textColor: '#b2b5be', fontFamily: '-apple-system,Segoe UI,Roboto,Tahoma,sans-serif', fontSize: 11, attributionLogo: false },
      grid: { vertLines: { color: '#1c202b' }, horzLines: { color: '#1c202b' } },
      rightPriceScale: { borderColor: '#2a2e39', minimumWidth: 72 },
      timeScale: { borderColor: '#2a2e39', timeVisible: true, secondsVisible: false, rightOffset: 8, barSpacing: 8, minBarSpacing: 0.5 },
      crosshair: { mode: 0, vertLine: { color: '#6a6d78', width: 1, style: 3, labelBackgroundColor: '#2a2e39' }, horzLine: { color: '#6a6d78', width: 1, style: 3, labelBackgroundColor: '#2a2e39' } },
      handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: { time: true, price: true }, axisDoubleClickReset: true },
      kineticScroll: { touch: true, mouse: false },
      localization: { timeFormatter: (t) => fmtTime(t) },
    };
  }
  mkChart() {
    const o = this.baseOpts();
    o.timeScale.tickMarkFormatter = (t, type) => { const d = new Date(t * 1000); return type <= 1 ? (type === 0 ? d.getFullYear() : d.toLocaleString('en', { month: 'short' })) : type === 2 ? d.getDate() + ' ' + d.toLocaleString('en', { month: 'short' }) : pad(d.getHours()) + ':' + pad(d.getMinutes()); };
    this.chart = LightweightCharts.createChart($('.chart', this.el), o);
    this.series = this.chart.addCandlestickSeries({ upColor: '#26a69a', downColor: '#ef5350', borderUpColor: '#26a69a', borderDownColor: '#ef5350', wickUpColor: '#26a69a', wickDownColor: '#ef5350', lastValueVisible: true, priceLineVisible: false });
    this.vol = this.chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'vol', lastValueVisible: false, priceLineVisible: false });
    this.chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    /* v153: بعد أي زوم أو تغيير نطاق بنعيد تثبيت مقياس الفوليوم — كان بينهار لعمود واحد */
    try {
      /* v154: مقياس الفوليوم بيتحسب من أعلى عمود في المدى الظاهر — مفيش انهيار مع الزوم أوت المتكرر */
      try {
        const self = this;
        this.vol.applyOptions({ autoscaleInfoProvider: () => {
          try {
            const d = self.data || []; if (!d.length) return null;
            const r = self.chart.timeScale().getVisibleLogicalRange();
            let i0 = 0, i1 = d.length - 1;
            if (r) { i0 = Math.max(0, Math.floor(r.from)); i1 = Math.min(d.length - 1, Math.ceil(r.to)); }
            if (i1 < i0) return null;
            let mx = 0; for (let i = i0; i <= i1; i++) { const v = d[i] ? d[i].volume : 0; if (v > mx) mx = v; }
            if (!(mx > 0)) return null;
            return { priceRange: { minValue: 0, maxValue: mx * 1.12 } };
          } catch (e) { return null; }
        } });
      } catch (e) {}
      const fixVol = () => { try { this.chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 }, autoScale: true }); } catch (e) {} };
      this.chart.timeScale().subscribeVisibleLogicalRangeChange(fixVol);
      this.chart.subscribeVisibleTimeRangeChange && this.chart.subscribeVisibleTimeRangeChange(fixVol);
    } catch (e) {}
    this.chart.priceScale('right').applyOptions({ scaleMargins: { top: 0.08, bottom: 0.18 } });
    this.chart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
      this.syncSubs(r);
      if (r && r.from < 8 && !this.loadingOld && !this.noMore && this.sym.k === 'c' && !this.rp) this.loadOlder();
    });
    this.chart.subscribeCrosshairMove((p) => this.legend(p));
    this.chart.subscribeClick((p) => { if (this.rp && this.rp.state === 'pick' && p.time) { const idx = this.data.findIndex((d) => d.time === p.time); if (idx > 0) this.beginReplay(idx); } });
    // wheel: zoom around cursor (TradingView-like)
    $('.chart', this.el).addEventListener('wheel', (e) => { /* handled by library (mouseWheel scale) */ }, { passive: true });
    $('.chart', this.el).addEventListener('wheel', (e) => { if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) { const ts = this.chart.timeScale(); ts.scrollToPosition(ts.scrollPosition() - (e.deltaX || e.deltaY) / 8, false); } }, { passive: true });
  }
  mkSub(kind) {
    const host = $('.sub.' + kind, this.el);
    const ch = LightweightCharts.createChart(host, { ...this.baseOpts(), timeScale: { ...this.baseOpts().timeScale, visible: false }, handleScroll: false, handleScale: false });
    this['ch_' + kind] = ch;
    if (kind === 'rsi') {
      this.rsiL = ch.addLineSeries({ color: '#b388ff', lineWidth: 1.5, priceLineVisible: false });
      this.rsiL.createPriceLine({ price: 70, color: '#555a68', lineWidth: 1, lineStyle: 2, axisLabelVisible: false });
      this.rsiL.createPriceLine({ price: 30, color: '#555a68', lineWidth: 1, lineStyle: 2, axisLabelVisible: false });
    } else if (kind === 'stoch') {
      this.skL = ch.addLineSeries({ color: '#2962ff', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
      this.sdL = ch.addLineSeries({ color: '#ff9800', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
      this.skL.createPriceLine({ price: 80, color: '#555a68', lineWidth: 1, lineStyle: 2, axisLabelVisible: false });
      this.skL.createPriceLine({ price: 20, color: '#555a68', lineWidth: 1, lineStyle: 2, axisLabelVisible: false });
    } else if (kind === 'atr') {
      this.atrL = ch.addLineSeries({ color: '#26c6da', lineWidth: 1.5, priceLineVisible: false });
    } else {
      this.mH = ch.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
      this.mL = ch.addLineSeries({ color: '#2962ff', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
      this.mS = ch.addLineSeries({ color: '#ff9800', lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
    }
  }
  /* v130: بس للبانل الفرعي الظاهر — إعادة ضبط نطاق شارت مخفي كانت شغل مهدور في كل فريم سحب */
  syncSubs(r) { if (!r) return; for (const k of ['rsi', 'macd', 'stoch', 'atr']) { const c = this['ch_' + k]; if (!c) continue; const h = this.el.querySelector('.sub.' + k); if (!h || !h.classList.contains('show')) continue; try { c.timeScale().setVisibleLogicalRange(r); } catch (e) {} } }
  setActive() { if (S.act === this) return; S.act = this; S.panes.forEach((p) => p.el.classList.toggle('act', p === this)); refreshTop(); }
  resize() {
    const w = this.wrap.clientWidth, h = this.wrap.clientHeight, d = window.devicePixelRatio || 1;
    this.cv.width = w * d; this.cv.height = h * d; this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px'; this.sig = null;
  }
  ivl() { return TFS[this.tf] || 3600; }
  idxOfTime(t) {
    const d = this.data, n = d.length; if (!n) return null; const iv = this.ivl();
    if (t <= d[0].time) return (t - d[0].time) / iv;
    if (t >= d[n - 1].time) return n - 1 + (t - d[n - 1].time) / iv;
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (d[m].time <= t) lo = m; else hi = m; }
    return lo + (t - d[lo].time) / (d[hi].time - d[lo].time);
  }
  timeOfIdx(l) {
    const d = this.data, n = d.length; if (!n) return null; const iv = this.ivl();
    if (l <= 0) return d[0].time + l * iv;
    if (l >= n - 1) return d[n - 1].time + (l - (n - 1)) * iv;
    const i = Math.floor(l); return d[i].time + (l - i) * (d[i + 1].time - d[i].time);
  }
  /* v126: الرسمة مربوطة بنفس تحويل الشارت — بنقيس مقياس محور الوقت من الشارت نفسه
     (logicalToCoordinate لنقطتين جوّه النطاق) وبنمد الخط برّه بالمسافة المقيسة.
     v123 كان بيحسبها من عرض الشارت ÷ عدد الشموع الظاهرة، وده كان مقياس مختلف عن
     مقياس المكتبة (الشموع بتترسم بـ barSpacing) فالرسمة كانت تتزحزح مع الـpan والزوم. */
  xmap() {
    const ts = this.chart.timeScale();
    let vr = null; try { vr = ts.getVisibleLogicalRange(); } catch (e) { return null; }
    if (!vr || !(vr.to > vr.from)) return null;
    const a = Math.ceil(vr.from), b = Math.floor(vr.to);
    if (!(b > a)) return null;
    let xa = null, xb = null;
    try { xa = ts.logicalToCoordinate(a); xb = ts.logicalToCoordinate(b); } catch (e) { return null; }
    if (xa == null || xb == null || !isFinite(xa) || !isFinite(xb) || xb === xa) return null;
    return { a, xa, k: (xb - xa) / (b - a) };
  }
  t2x(t) {
    const l = this.idxOfTime(t); if (l == null) return null;
    const m = this.xmap();
    if (m) return m.xa + (l - m.a) * m.k;
    try { return this.chart.timeScale().logicalToCoordinate(l); } catch (e) { return null; }
  }
  x2t(x) { const l = this.chart.timeScale().coordinateToLogical(x); return l == null ? null : this.timeOfIdx(l); }
  /* v123: السعر اللي برّه النطاق الظاهر ليه إحداثي برّه الشارت (يتقص بالطبيعي) بدل null،
     فالرسمة ما تختفيش كلها ولا تتحشر على الحرف. */
  p2y(p) {
    /* v123: تحويل خطي من طرفي المحور — المكتبة بترجّع 0 لبعض الأسعار برّه النطاق،
       وده كان بيخلي الرسمة تتحشر على حرف الشارت بدل مكانها الصح. */
    try {
      const sz = this.plotSize();
      const tp = this.series.coordinateToPrice(0), bp = this.series.coordinateToPrice(sz.h);
      if (tp != null && bp != null && tp !== bp && isFinite(tp) && isFinite(bp)) return (tp - p) / (tp - bp) * sz.h;
    } catch (e) {}
    try { return this.series.priceToCoordinate(p); } catch (e) { return null; }
  }
  y2p(y) { return this.series.coordinateToPrice(y); }
  plotSize() {
    const w = this.wrap.clientWidth, h = this.wrap.clientHeight;
    return { w: w - this.chart.priceScale('right').width(), h: h - this.chart.timeScale().height() };
  }

  /* ---- data ---- */
  async setSymbol(sym, keepTf) { this.sym = sym; this.dead = false; this.drawings = this.ldDr(sym); this.sel = null; this.noMore = false; if (!keepTf && sym.k === 's' && !YF[this.tf]) this.tf = '1d'; await this.load({ reloadDr: true }); saveCfg(); refreshTop(); }
  /* v121: تبديل الفريم = نفس النافذة الزمنية + تمريرة رسم واحدة (من غير ما المؤشرات أو الرسومات تتبني تاني) */
  async setTf(tf) {
    if (tf === this.tf) return;
    if (this.sym.k === 's' && !YF[tf]) { toast('الفريم ده مش متاح للأسهم'); return; }
    const view = this.captureView();   /* لازم قبل تغيير الفريم — الحساب بيعتمد على فريم البيانات الحالية */
    const wasRp = !!(this.rp);
    if (wasRp) this.exitReplay(true);
    this.tf = tf; this.noMore = false;
    await this.load({ keepView: true, view });
    if (wasRp) this.startReplay();   /* v131: تبديل الفريم مبيقصّيش الإعادة — بيفضل الشريط ظاهر تختار شمعة على الفريم الجديد */
    saveCfg(); refreshTop();
  }
  /* v121: نافذة الرؤية بتتخزن بالوقت مش بعدد الشموع — الفريم الجديد يفتح على نفس اللحظة اللي كان عليها */
  captureView() {
    const n = this.data.length; if (!n) return null;
    let r = null; try { r = this.chart.timeScale().getVisibleLogicalRange(); } catch (e) { return null; }
    if (!r || !isFinite(r.from) || !isFinite(r.to)) return null;
    const fromT = this.timeOfIdx(r.from), toT = this.timeOfIdx(r.to);
    if (!isFinite(fromT) || !isFinite(toT) || toT <= fromT) return null;
    return { fromT, toT };
  }
  /* v122: النطاق لازم يفضل جوه الشموع المحمّلة. قبل كده نافذة قديمة على فريم أكبر كانت بتطلع أرقام برّه البيانات
     (شمعة واحدة ظاهرة والمحور بيتلخبط). دلوقتي: قص على حدود البيانات، ولو النافذة ضيقة جدًا نوسّعها من ناحية اليمين. */
  applyView(v) {
    const ts = this.chart.timeScale(), n = this.data.length;
    const RIGHT = 8, LEFT = 4, MIN_BARS = 20, MAX_BARS = 200;
    const fallback = () => { try { ts.setVisibleLogicalRange({ from: Math.max(0, n - 120), to: n + RIGHT }); } catch (e) {} };
    if (!v || n < 2) return fallback();
    let from = this.idxOfTime(v.fromT), to = this.idxOfTime(v.toT);
    if (from == null || to == null || !isFinite(from) || !isFinite(to)) return fallback();
    if (to < 0 || from > n + RIGHT) return fallback();          /* النافذة كلها برّه البيانات */
    to = Math.min(to, n + RIGHT);
    from = Math.max(from, -LEFT);
    if (to - from > MAX_BARS) { from = to - MAX_BARS; }        /* على الموبايل ما ينفعش نعرض ٥٠٠ شمعة في ٣٠٠ بكسل */
    if (to - from > n + LEFT + RIGHT) from = to - (n + LEFT + RIGHT);
    if (to - from < MIN_BARS) { from = to - MIN_BARS; }
    if (from < -LEFT) { from = -LEFT; to = Math.max(to, from + MIN_BARS); }
    if (to > n + RIGHT) { to = n + RIGHT; from = Math.max(-LEFT, to - MIN_BARS); }
    if (!(to - from >= 2)) return fallback();
    try { ts.setVisibleLogicalRange({ from, to }); } catch (e) { fallback(); }
    try { this.guardAxis(ts.getVisibleLogicalRange()); } catch (e) {}
  }
  /* v121: كل حاجة بتتطبق في تمريرة واحدة — شموع + مؤشرات + SMC + الهيدر + نطاق الرؤية، من غير ما الرسومات تظهر بعدها بفريم */
  applyData(r, view, single) {
    this.raw = r.candles; this.data = (typeof this.applyCtype === 'function') ? this.applyCtype(this.raw) : this.raw;   /* v183: الكاش بيرسم قبل ما ctype.js يوصل */ this.name = r.name || ''; this.cur = r.currency || '';
    const p = this.data[this.data.length - 1].close;
    this.series.applyOptions({ priceFormat: { type: 'price', precision: precisionFor(p), minMove: Math.pow(10, -precisionFor(p)) } });
    this.series.setData(this.data);
    this.chart.timeScale().applyOptions({ rightOffset: 8 });
    if (single) {
      this.refreshInd(); this.runSMC(); this.head(false); this.updateHtf(); this.applyView(view);
    } else {
      const n = this.data.length; const fix = () => { try { this.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 120), to: n + 8 }); } catch (e) {} };
      fix();
      /* v190: الشموع بترسم الأول، وبعدين المؤشرات في دفعة وSMC في دفعة — الـmain thread مايتقفلش */
      const idle = (f) => { if (typeof requestIdleCallback === 'function') requestIdleCallback(f, { timeout: 600 }); else setTimeout(f, 0); };
      const post = () => {
        try { this.refreshInd(); } catch (e) {}
        idle(() => {
          try { this.runSMC(); } catch (e) {}
          try { this.head(false); } catch (e) {}
          try { this.sig = null; this.updateHtf(); } catch (e) {}
          try { this.guardAxis(this.chart.timeScale().getVisibleLogicalRange()); } catch (e) {}
          try { fix(); } catch (e) {}
        });
      };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(post, 0)); else post();
      setTimeout(fix, 250);
    }
    this.dead = false; this.errMsg = null; this.unknownSym = false; this.deadTitle = ''; S.last[symKey(this.sym)] = p; this.startLive();
    this.sig = null;
    /* v121: بعد ما الشارت يستقر، بنجيب الفريمين اللي جنبه في الخلفية — التنقل بينهم بعد كده يبقى فوري */
    clearTimeout(this._pfT); this._pfT = setTimeout(() => this.prefetchNeighbours(), 1800);
  }
  prefetchNeighbours() {
    if (!this.alive) return;
    const keys = Object.keys(TFS), i = keys.indexOf(this.tf);
    const near = [keys[i - 1], keys[i + 1]].filter((t) => t && (!(this.sym.k === 's') || YF[t]));
    for (const tf of near) {
      const ck = symKey(this.sym) + '|' + tf, h = _candleCache.get(ck);
      if (h && Date.now() - h.t < 45000) continue;
      const sym = this.sym;
      loadCandles(sym, tf).then((r) => { if (r && r.candles && r.candles.length) _candleCache.set(ck, { t: Date.now(), r }); }).catch(() => {});
    }
  }
  async load(o) {
    o = o || {};
    const keepView = !!o.keepView;
    const tok = this._tok = (this._tok || 0) + 1;
    this.exitReplay(true); this.stopLive();
    this.head(true);            /* v153: هيكل تحميل لحد ما الشموع توصل — مفيش قيم قديمة تتعرض */
    if (o.reloadDr) this.drawings = this.ldDr(this.sym);
    const view = o.view !== undefined ? o.view : (keepView ? this.captureView() : null);
    const ck = symKey(this.sym) + '|' + this.tf;
    const hit = keepView ? _candleCache.get(ck) : null;
    /* v182: أول رسم من الكاش المحفوظ على الجهاز — قبل أي طلب شبكة */
    const markReady = () => {
      try {
        if (!window.__smccReady) {
          window.__smccReady = 1; window.__smcChartAt = Math.round(performance.now());
          document.documentElement.classList.remove('smcc-boot');
          window.dispatchEvent(new Event('smcc:chart-ready'));
        }
      } catch (e) {}
    };
    let fromCache = false;
    try {
      let r;
      if (hit && Date.now() - hit.t < 45000) r = hit.r;
      else {
        const cc = ccGet(ck, this.tf);
        if (cc && !this.rp) {
          try { this.applyData(cc.r, view, keepView); fromCache = true; window.__smcCachedAt = Math.round(performance.now()); markReady(); } catch (e) { fromCache = false; window.__smcCacheErr = String(e); }
        }
        if (fromCache) this.stopLive();   /* الرسم المؤقت مابيشغّلش بث مباشر مكرر */
        /* v158: أول تحميل بارد كان بيفشل مرة واحدة ويقفل الشارت — بنعيد المحاولة ٣ مرات بـbackoff */
        r = null;
        for (let _at = 0; _at < 3; _at++) {
          try { r = await loadCandles(this.sym, this.tf); } catch (e) { r = null; }
          if (!this.alive || tok !== this._tok) return;
          if (r && r.candles && r.candles.length) break;
          if (_at < 2) await new Promise((res) => setTimeout(res, 500 + _at * 900));
        }
        if (!r) throw new Error('تعذر التحميل بعد ٣ محاولات');
        if (r && r.venue && r.venue !== venueOf(this.sym)) {
          const old = VEN[venueOf(this.sym)] || venueOf(this.sym);
          this.sym = { k: 'c', s: r.symUsed, x: r.venue };
          toast('الشموع من ' + VEN[r.venue] + ' — ' + old + ' ملهاش تداول كفاية على ' + this.tf);
          refreshTop();
        }
        /* v155: لو الفريم فاضي (مفيش تداول) بنسأل المستخدم قبل ما نحوّل — مفيش تحويل تلقائي */
        this.thinTf = null;
        if (r && r.candles && r.candles.length && this.sym.k === 'c' && !this.rp) {
          const zr = (a) => a.slice(-200).filter((c) => !c.volume).length / Math.min(200, a.length);
          if (zr(r.candles) > 0.8) {
            const ord = ['1m', '5m', '15m', '30m', '1h', '4h', '1d'], i0 = ord.indexOf(this.tf);
            let best = null;
            for (let k = i0 + 1; k < ord.length; k++) { const r2 = await loadCandles(this.sym, ord[k]); if (zr(r2.candles) < 0.5) { best = { tf: ord[k], r: r2 }; break; } }
            if (best) {
              this.thinTf = this.tf;
              const from = this.tf.toUpperCase(), to = best.tf.toUpperCase(), nm = symDisp(this.sym);
              S.tfAsk = S.tfAsk || {};
              if (!S.tfAsk[ck]) {
                S.tfAsk[ck] = 1;
                const pane = this;
                setTimeout(() => { try { uiConfirm('فريم مفيش فيه تداول', 'مفيش تداول كفاية على ' + from + ' لـ ' + nm + '. تحوّل الشارت لـ ' + to + '؟', 'حوّل لـ ' + to, () => { pane.tf = best.tf; saveCfg(); pane.load(); refreshTop(); }); } catch (e) {} }, 350);
              } else toast('تداول قليل على ' + from + ' لـ ' + nm);
            }
          }
        }
        _candleCache.set(ck, { t: Date.now(), r });
        ccSet(ck, r);
      }
      if (!r.candles.length) throw new Error('لا توجد بيانات');
      clearBadSym(this.sym);
      if (fromCache) { this.stopLive(); this.applyData(r, this.captureView(), true); }
      else this.applyData(r, view, keepView);
      /* v178: أول رسم للشارت — بنشيل غطاء التحميل ونبدأ تحميل باقي الوحدات بعده */
      markReady();
    } catch (e) {
      if (tok !== this._tok) return;
      if (navigator.onLine !== false && this.sym.k === 'c' && !this.rp) markBadSym(this.sym);
      this.dead = true; this.raw = []; this.data = []; this.name = ''; this.cur = '';
      /* v140: رمز مش معروف خالص ← رسالة مفهومة بدل «الرمز غير متاح» */
      const _em = String((e && e.message) || '');
      this.unknownSym = (this.sym.k !== 'c') && !aliasLookup(this.sym.s) && /no data|delisted|not found|لا توجد بيانات/i.test(_em);
      const _msg = this.unknownSym ? 'الرمز غير معروف — جرّب XAUUSD أو US100 أو اكتب اسم المعدن بالعربي (ذهب، فضة، نفط)' : 'تعذر تحميل ' + this.sym.s + ' — البيانات غير متاحة هنا';
      this.deadTitle = this.unknownSym ? 'الرمز غير معروف' : '';
      this.errMsg = _msg;
      try { this.series.setData([]); this.refreshInd(); this.runSMC(); this.setPriceType && this.setPriceType(this.ctype || S.ctype); } catch (_) {}
      this.head(false, _msg);
      toast(this.unknownSym ? 'الرمز غير معروف' : 'تعذر تحميل ' + this.sym.s); this.sig = null; return;
    }
  }
  async loadOlder() {
    this.loadingOld = true;
    try {
      const r = await loadCandles(this.sym, this.tf, this.data[0].time);
      if (!this.alive) return;
      if (!r.candles.length) { this.noMore = true; return; }
      const rg = this.chart.timeScale().getVisibleLogicalRange(); const oldN = this.data.length;
      this.raw = cleanC([...r.candles, ...(this.raw || this.data)]); this.data = this.applyCtype(this.raw);
      this.series.setData(this.data); this.refreshInd(); this.runSMC();
      const add = this.data.length - oldN; /* بالنسبة للأنواع الاصطناعية عدد الأعمدة الجديدة مش مساوي للشموع الخام */
      if (rg && add > 0) this.chart.timeScale().setVisibleLogicalRange({ from: rg.from + add, to: rg.to + add });
    } catch (e) { this.noMore = true; }
    this.loadingOld = false;
  }
  refreshAll() { if (!this.alive) return; this.refreshInd(); this.runSMC(); this.head(false); this.sig = null; this.updateHtf(); try { this.guardAxis(this.chart.timeScale().getVisibleLogicalRange()); } catch (e) {} }
  runSMC() {
    /* v190: خطة الأساسية = SMC على ٣ فريمات. لو اللوحة دي فريمها برّه أول ٣ فريمات مستخدمة، الشارت بيفضل شغال من غير طبقة SMC */
    try {
      var me = window.SMCPLAN, lim = (me && me.limits && typeof me.limits.smc_tfs === 'number') ? me.limits.smc_tfs : 99;
      if (lim < 99 && lim > 0 && S.smc && S.smc.on) {
        var tfs = [];
        (S.panes || []).forEach(function (p) { if (p && p.tf && tfs.indexOf(p.tf) < 0) tfs.push(p.tf); });
        if (tfs.indexOf(this.tf) >= lim) { this.smc = null; this.smcCapped = true; return; }
      }
    } catch (e) {}
    this.smcCapped = false;
    this.smc = SMC.computeSMC(this.data);
  }
  startLive() {
    if (this.rp) return;
    if (this.sym.k === 'c') this.openWs(); else { this.poll = setInterval(() => this.pollStock(), 60000); }
  }
  /* v146: شارة المباشر الواقف — بتظهر للمستخدم وبتدّي إعادة يدوية */
  liveWarn(on) {
    const b = this.el && this.el.querySelector('.lw'); if (!b) return;
    b.hidden = !on;
    if (on && !b._wired) {
      b._wired = 1;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.retryNow(); }, true);
    }
  }
  retryNow() {
    clearTimeout(this.wsT); this.wsFail = 0; this.wsDead = false; this.liveWarn(false);
    try { if (this.ws) { this.ws.onclose = null; this.ws.close(); } } catch (e) {}
    this.ws = null;
    if (this.sym.k === 'c') this.openWs(); else { clearInterval(this.poll); this.poll = setInterval(() => this.pollStock(), 60000); this.pollStock(); }
    try { toast('بنجدد الاتصال المباشر…'); } catch (e) {}
  }
  stopLive() { this.liveWarn(false); if (this.ws) { this.ws.onclose = null; try { this.ws.close(); } catch (e) {} this.ws = null; } clearInterval(this.poll); clearInterval(this.ping); clearTimeout(this.wsT); }
  openWs() {
    const x = venueOf(this.sym), iv = (typeof AGR !== 'undefined' && AGR[this.tf]) || this.tf;
    /* v146: الاتصال المباشر مابيموتش بصمت — بيعيد المحاولة للأبد (بحد 30 ثانية)،
       وبعد 3 محاولات فاشلة بتظهر شارة «المباشر واقف — إعادة» يقدر المستخدم يدوس عليها. */
    const retry = () => {
      if (!this.alive || this.rp) return;
      this.wsFail = (this.wsFail || 0) + 1;
      if (this.wsFail >= 3) this.liveWarn(true);
      const d = Math.min(30000, 2000 * Math.pow(2, Math.min(this.wsFail - 1, 4)));
      this.wsT = setTimeout(() => this.openWs(), d);
    };
    let ws;
    if (x === 'bybit') {
      ws = new WebSocket(XWS.bybit);
      ws.onopen = () => ws.send(JSON.stringify({ op: 'subscribe', args: ['kline.' + (XTF.bybit[iv] || '60') + '.' + this.sym.s] }));
      ws.onmessage = (m) => { try { const j = JSON.parse(m.data); const k = j && j.data && j.data[0]; if (k && k.start) this.tick({ time: Math.floor(+k.start / 1000), open: +k.open, high: +k.high, low: +k.low, close: +k.close, volume: +k.volume, tb: +k.turnover }); } catch (e) {} };
    } else if (x === 'okx') {
      ws = new WebSocket(XWS.okx);
      ws.onopen = () => ws.send(JSON.stringify({ op: 'subscribe', args: [{ channel: 'candle' + (XTF.okx[iv] || '1H'), instId: this.sym.s }] }));
      ws.onmessage = (m) => { try { const j = JSON.parse(m.data); const k = j && j.data && j.data[0]; if (k && k.length) this.tick({ time: Math.floor(+k[0] / 1000), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5], tb: +k[6] }); } catch (e) {} };
    } else if (x === 'gate') {
      ws = new WebSocket(XWS.gate);
      ws.onopen = () => ws.send(JSON.stringify({ time: Math.floor(Date.now() / 1000), channel: 'spot.candlesticks', event: 'subscribe', payload: [XTF.gate[iv] || '1h', this.sym.s] }));
      ws.onmessage = (m) => { try { const j = JSON.parse(m.data); const k = j && j.result; if (k && k.t) this.tick({ time: +k.t, open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v, tb: 0 }); } catch (e) {} };
    } else {
      const host = this.wsFail % 2 ? 'wss://data-stream.binance.vision/ws/' : 'wss://stream.binance.com:9443/ws/';
      ws = new WebSocket(host + this.sym.s.toLowerCase() + '@kline_' + iv);
      ws.onmessage = (m) => { try { const k = JSON.parse(m.data).k; if (k) this.tick({ time: Math.floor(k.t / 1000), open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v, tb: +k.V }); } catch (e) {} };
    }
    this.ws = ws; ws.onclose = retry;
    ws.addEventListener('open', () => { this.wsFail = 0; this.wsDead = false; this.liveWarn(false); });
    ws.addEventListener('error', () => { /* onclose هيتعامل معاها */ });
    /* v133: ping عشان المنصات التانية ما تقفلش الاتصال */
    clearInterval(this.ping);
    if (x !== 'binance') this.ping = setInterval(() => { try { if (ws.readyState === 1) ws.send(x === 'okx' ? 'ping' : JSON.stringify({ op: 'ping' })); } catch (e) {} }, 18000);
  }
  tick(c) {
    if (!this.alive) return;
    const ivl = TFS[this.tf] || 3600, bt = Math.floor(c.time / ivl) * ivl;
    const d = this.raw || this.data, l = d[d.length - 1];
    if (!l || bt < l.time) return;
    if (bt === l.time) d[d.length - 1] = { time: l.time, open: l.open, high: Math.max(l.high, c.high), low: Math.min(l.low, c.low), close: c.close, volume: (l.volume || 0) - (this._srcV || 0) + (c.volume || 0), tb: c.tb };
    else d.push({ time: bt, open: bt === c.time ? c.open : l.close, high: c.high, low: c.low, close: c.close, volume: c.volume || 0, tb: c.tb });
    this._srcV = c.volume || 0;
    const ct = this.ctype || S.ctype || 'candle';
    if (ct === 'candle') { this.data = d; this.series.update(d[d.length - 1]); if (S.ind.vol) this.vol.update(this.volPt(d[d.length - 1])); }
    else { const rg = this.chart.timeScale().getVisibleLogicalRange(); this.data = this.applyCtype(d); this.series.setData(this.data); if (S.ind.vol) this.vol.setData(this.data.map((x) => this.volPt(x))); if (rg) this.chart.timeScale().setVisibleLogicalRange(rg); }
    this.price(c.close);
    if (!this.tt) this.tt = setTimeout(() => { this.tt = null; this.refreshInd(); this.runSMC(); this.sig = null; }, 900);
  }
  price(p) { S.last[symKey(this.sym)] = p; checkAlerts(symKey(this.sym), p); paperTick(); this.head(false); }
  async pollStock() { if (!this.alive) return; try { const r = await loadCandles(this.sym, this.tf); if (!this.alive) return; if (r.candles.length) { this.raw = r.candles; this.data = this.applyCtype(this.raw); this.series.setData(this.data); this.refreshAll(); this.price(this.raw[this.raw.length - 1].close); this.pollFail = 0; } else { this.pollFail = Date.now(); } } catch (e) { this.pollFail = Date.now(); } }
  volPt(c) { const v = (S.ind && S.ind.c && S.ind.c.vol) || IDEF.vol; const vol = Math.max(0, Math.min(+c.volume || 0, 1e13)); return { time: c.time, value: vol, color: hexA(c.close >= c.open ? v.up : v.dn, v.a) }; }

  /* ---- indicators ---- */
  refreshInd() {
    const d = this.data, I = S.ind, C = I.c;
    this.vol.setData(I.vol ? d.map((c) => this.volPt(c)) : []);
    /* v121: لو إعدادات المتوسطات/البولنجر زي ما هي، بنحدّث بياناتها بس — مفيش مسح وإعادة إنشاء سيريز كل مرة */
    const maOn = I.ma.filter((m) => m.on);
    const maKey = maOn.map((m) => m.type + ':' + m.len + ':' + m.color + ':' + (m.w || 1.5)).join(',');
    const bbKey = I.boll ? JSON.stringify(C.boll) : '';
    const reuse = this._maKey === maKey && this._bbKey === bbKey && this.maS.length === maOn.length && (this.bbS || []).length === (I.boll ? 3 : 0);
    if (reuse) {
      maOn.forEach((m, i) => this.maS[i].setData(m.type === 'ema' ? emaS(d, m.len) : smaS(d, m.len)));
      if (I.boll) { const q = C.boll, b = bollS(d, q.len, q.mult); this.bbS[0].setData(b.u); this.bbS[1].setData(b.l); this.bbS[2].setData(b.mid); }
    } else {
      this._maKey = maKey; this._bbKey = bbKey;
      this.maS.forEach((s) => this.chart.removeSeries(s)); this.maS = [];
      maOn.forEach((m) => { const s = this.chart.addLineSeries({ color: m.color, lineWidth: m.w || 1.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }); s.setData(m.type === 'ema' ? emaS(d, m.len) : smaS(d, m.len)); this.maS.push(s); });
      (this.bbS || []).forEach((s) => this.chart.removeSeries(s)); this.bbS = [];
      if (I.boll) { const q = C.boll, b = bollS(d, q.len, q.mult); [[b.u, q.color, 0], [b.l, q.color, 0], [b.mid, q.mid, 2]].forEach(([arr, col, st]) => { const s = this.chart.addLineSeries({ color: col, lineWidth: q.w, lineStyle: st, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }); s.setData(arr); this.bbS.push(s); }); }
    }
    for (const k of ['rsi', 'macd', 'stoch', 'atr']) {
      const host = $('.sub.' + k, this.el); host.classList.toggle('show', !!I[k]);
      if (I[k]) { if (!this['ch_' + k]) this.mkSub(k); }
    }
    const lab = (k, t) => { const e = $('.sub.' + k + ' .sublabel', this.el); if (e) e.textContent = t; };
    const pl = (ser, key, lines) => { (this[key] || []).forEach((l) => { try { ser.removePriceLine(l); } catch (e) {} }); this[key] = lines.map((p) => ser.createPriceLine({ price: p, color: '#555a68', lineWidth: 1, lineStyle: 2, axisLabelVisible: false })); };
    if (I.rsi && this.rsiL) { const q = C.rsi; this.rsiL.applyOptions({ color: q.color, lineWidth: q.w }); pl(this.rsiL, '_plr', [q.ob, q.os]); this.rsiL.setData(rsiS(d, q.len)); lab('rsi', 'RSI ' + q.len); }
    if (I.stoch && this.skL) { const q = C.stoch, o = stochS(d, q.len, q.sk, q.sd); this.skL.applyOptions({ color: q.ck, lineWidth: q.w }); this.sdL.applyOptions({ color: q.cd, lineWidth: q.w }); pl(this.skL, '_pls', [q.ob, q.os]); this.skL.setData(o.K); this.sdL.setData(o.D); lab('stoch', `Stoch ${q.len} ${q.sk} ${q.sd}`); }
    if (I.atr && this.atrL) { const q = C.atr; this.atrL.applyOptions({ color: q.color, lineWidth: q.w }); this.atrL.setData(atrS(d, q.len)); lab('atr', 'ATR ' + q.len); }
    /* v121: نفس الحكاية لـVWAP/سوبرترند/إيشيموكو — نفس السيريز، بيانات جديدة */
    const xs = [];
    if (I.vwap) xs.push({ color: C.vwap.color, w: C.vwap.w, st: 0, data: () => vwapS(d, this.ivl()) });
    if (I.st) { const q = C.st; let o = null; const O = () => (o = o || supertrendS(d, q.len, q.mult)); xs.push({ color: q.up, w: q.w, st: 0, data: () => O().up }); xs.push({ color: q.dn, w: q.w, st: 0, data: () => O().dn }); }
    if (I.ich) { const q = C.ich; let o = null; const O = () => (o = o || ichiS(d, this.ivl(), q.t, q.k, q.b)); xs.push({ color: q.ct, w: q.w, st: 0, data: () => O().ten }); xs.push({ color: q.ck, w: q.w, st: 0, data: () => O().kij }); xs.push({ color: q.ca, w: q.w, st: 2, data: () => O().sa }); xs.push({ color: q.cb, w: q.w, st: 2, data: () => O().sb }); }
    const xKey = xs.map((x) => x.color + ':' + x.w + ':' + x.st).join('|');
    if (this._xKey === xKey && (this.xS || []).length === xs.length) {
      xs.forEach((x, i) => this.xS[i].setData(x.data()));
    } else {
      (this.xS || []).forEach((x) => { try { this.chart.removeSeries(x); } catch (e) {} }); this.xS = [];
      xs.forEach((x) => { const ser = this.chart.addLineSeries({ color: x.color, lineWidth: x.w, lineStyle: x.st, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }); ser.setData(x.data()); this.xS.push(ser); });
      this._xKey = xKey;
    }
    if (I.macd && this.mH) { const q = C.macd, m = macdS(d, q.f, q.s, q.sg); m.hist.forEach((h) => { h.color = hexA(h.value >= 0 ? q.up : q.dn, 0.7); }); this.mH.setData(m.hist); this.mL.applyOptions({ color: q.cm, lineWidth: q.w }); this.mS.applyOptions({ color: q.cs, lineWidth: q.w }); this.mL.setData(m.ml); this.mS.setData(m.sl); lab('macd', `MACD ${q.f} ${q.s} ${q.sg}`); }
    setTimeout(() => this.syncSubs(this.chart.timeScale().getVisibleLogicalRange()), 60);
  }
  head(loading, err) {
    if (!loading && !err && this.dead && this.errMsg) err = this.errMsg;
    const h = $('.phead', this.el), d = this.data, l = d[d.length - 1];
    /* v153: الرمز كامل دايماً — الاسم هو اللي بيتقصّر بـellipsis */
    $('.ps', h).textContent = symDisp(this.sym);
    { let pn = h.querySelector('.pn'); if (!pn) { pn = document.createElement('span'); pn.className = 'pn'; h.insertBefore(pn, h.querySelector('.ps').nextSibling); } pn.textContent = this.name ? ' · ' + this.name : ''; }
    { const x = venueOf(this.sym); const rp = this.rp && this.rp.state === 'run';
      $('.pt', h).textContent = this.tf.toUpperCase() + (rp
        ? ' · إعادة · الشمعة ' + (this.rp.idx + 1) + '/' + (this.full ? this.full.length : '—')
        : (this.sym.k === 's' ? ' · متأخر' : ' · ' + (x === 'binance' ? 'مباشر' : VEN[x] + ' مباشر')));
      h.classList.toggle('rpmode', !!rp); }
    $('.o', h).innerHTML = err ? `<span class="dn">${err}</span>` : loading ? '<span>جاري التحميل...</span>' : l ? this.ohlc(l, d[d.length - 2]) : '';
  }
  ohlc(c, prev) {
    const up = c.close >= c.open, cl = up ? 'up' : 'dn', ch = prev ? ((c.close - prev.close) / prev.close * 100) : 0;
    return `<span class="${cl}">O ${fmtP(c.open)}</span><span class="${cl}">H ${fmtP(c.high)}</span><span class="${cl}">L ${fmtP(c.low)}</span><span class="${cl}">C ${fmtP(c.close)} (${(typeof ch === 'number' && isFinite(ch)) ? (ch >= 0 ? '+' : '') + ch.toFixed(2) + '%' : '—'})</span>`;
  }
  legend(p) {
    if (this.dead) return;
    if (!p || !p.time || !p.seriesData) return this.head(false);
    const c = p.seriesData.get(this.series); if (!c) return;
    const i = this.data.findIndex((x) => x.time === p.time);
    $('.phead .o', this.el).innerHTML = this.ohlc(c, this.data[i - 1]);
  }
  async updateHtf() {
    if (S.act !== this) return; const el = $('#htf'); const h = HTF[this.tf];
    if (!h || (this.sym.k === 's' && !YF[h])) { el.textContent = ''; return; }
    try {
      const r = await loadCandles(this.sym, h); const t = SMC.computeSMC(r.candles).trend;
      const cl = t > 0 ? 'up' : t < 0 ? 'dn' : '';
      /* على الموبايل نص مختصر (4h ↑) عشان الشريط ما يتقصش؛ على الديسكتوب النص كامل */
      if (matchMedia('(max-width:820px)').matches) el.innerHTML = `<b class="${cl}">${h} ${t > 0 ? '↑' : t < 0 ? '↓' : '↔'}</b>`;
      else el.innerHTML = `الفريم الأعلى (${h}): <b class="${cl}">${t > 0 ? 'صاعد ↑' : t < 0 ? 'هابط ↓' : 'عرضي ↔'}</b>`;
    } catch (e) { el.textContent = ''; }
  }

  /* ---- replay ---- */
  /* v131: شريط إعادة كامل — تشغيل/إيقاف، سرعات 0.5×/1×/2×/5×، خطوة شمعة لقدام ولورا، وقفل للرجوع للمباشر */
  rpRate() { const v = +((S.rpSpd != null ? S.rpSpd : 1)); return { 0.5: 1600, 1: 800, 2: 400, 5: 160 }[v] || 800; }
  updRpBar() {
    const r = this.rp, bar = $('#replayBar'); if (!bar) return;
    bar.classList.toggle('lock', !!(r && r.state === 'run'));
    const lk = $('#rpLock'); if (lk) { lk.textContent = r ? '🔒' : '🔓'; lk.title = r && r.state === 'run' ? 'مقفول على الإعادة — اضغط للرجوع للمباشر' : 'الوضع المباشر'; }
    const pb = $('#rpPlay'); if (pb) pb.textContent = r && r.playing ? '⏸' : '▶';
    const sp = (S.rpSpd != null ? S.rpSpd : 1);
    $$('#rpSpd button').forEach((b) => b.classList.toggle('on', +b.dataset.s === +sp));
    const bk = $('#rpBack'); if (bk) bk.disabled = !(r && r.state === 'run' && r.idx > 1);
    const st = $('#rpStep'); if (st) st.disabled = !(r && r.state === 'run' && r.idx < (this.full ? this.full.length - 1 : 0));
  }
  setRpSpd(v) { S.rpSpd = +v; try { store.set('rpSpd', S.rpSpd); } catch (e) {} const r = this.rp; if (r && r.playing) { this.pauseReplay(); this.playReplay(); } this.updRpBar(); }
  /* v155: تحديث فوري لسطر الحالة تحت الرمز لما نبدأ/نقفّل الإعادة */
  rpPing() { try { window.dispatchEvent(new Event('smcc:replay')); } catch (e) {} }
  startReplay() { this.exitReplay(true); this.rp = { state: 'pick' }; this.rpPing(); $('#replayBar').hidden = false; $('#replayMsg').textContent = 'اختار شمعة البداية من الشارت'; this.updRpBar(); }
  beginReplay(idx) {
    this.stopLive(); this.full = this.data.slice(); this.rp = { state: 'run', idx, playing: false };
    this.data = this.full.slice(0, idx + 1); this.series.setData(this.data); this.refreshAll(); this.head(false);
    $('#replayMsg').textContent = 'الشمعة ' + (idx + 1) + ' من ' + this.full.length;
    const n = this.data.length; this.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 100), to: n + 10 });
    this.updRpBar(); this.rpPing();
  }
  stepReplay() {
    const r = this.rp; if (!r || r.state !== 'run') return;
    if (r.idx >= this.full.length - 1) { this.pauseReplay(); toast('وصلنا لآخر شمعة'); return; }
    r.idx++; const c = this.full[r.idx]; this.data.push(c); this.series.update(c); if (S.ind.vol) this.vol.update(this.volPt(c));
    this.refreshInd(); this.runSMC(); this.sig = null; this.price(c.close);
    $('#replayMsg').textContent = 'الشمعة ' + (r.idx + 1) + ' من ' + this.full.length;
    const rg = this.chart.timeScale().getVisibleLogicalRange(); if (rg && rg.to < this.data.length + 2) this.chart.timeScale().scrollToPosition(8, false);
    this.updRpBar(); this.rpPing();
  }
  /* خطوة لورا: نشيل آخر شمعة ظاهرة */
  stepBack() {
    const r = this.rp; if (!r || r.state !== 'run') return;
    if (r.idx <= 1) { toast('مفيش شموع قبل كده'); return; }
    this.pauseReplay(); r.idx--;
    this.data = this.full.slice(0, r.idx + 1); this.series.setData(this.data); if (S.ind.vol) this.vol.setData(this.data.map((x) => this.volPt(x)));
    this.refreshAll(); this.head(false);
    $('#replayMsg').textContent = 'الشمعة ' + (r.idx + 1) + ' من ' + this.full.length;
    this.updRpBar(); this.rpPing();
  }
  playReplay() { const r = this.rp; if (!r || r.state !== 'run') return; if (r.playing) return this.pauseReplay(); r.playing = true; this.updRpBar(); r.t = setInterval(() => this.stepReplay(), this.rpRate()); }
  pauseReplay() { const r = this.rp; if (!r) return; clearInterval(r.t); r.playing = false; this.updRpBar(); }
  /* القفل: قافل على الإعادة — الضغط بيفتح ويرجع للوضع المباشر */
  toggleLock() { if (!this.rp) return; const was = this.rp.state === 'run'; this.exitReplay(false); if (!was) this.startLive(); toast('رجعنا للوضع المباشر'); }
  exitReplay(silent) {
    try { if (this.rp) this.head(false); } catch (e) {}
    if (!this.rp) return; this.pauseReplay(); const was = this.rp.state === 'run'; this.rp = null; $('#replayBar').hidden = true;
    if (was && this.full) { this.data = this.full; this.full = null; this.series.setData(this.data); this.refreshAll(); if (!silent) { this.startLive(); } }
    this.rpPing();
  }

  /* ---- drawings ---- */
  /* v108: كل رسمة لازم يكون لها id وحيد — الحذف والتزامن بيعتمدوا عليه.
     الرسومات المعلّمة كمحذوفة (_drt) ما ترجعش تاني من المزامنة. */
  ldDr(sym) {
    const key = symKey(sym), raw = store.get('dr:' + key, []);
    const tombs = new Set((store.get('_drt:' + key, []) || []).map((t) => String((t && t.id) || '')));
    const seen = new Set(), out = [];
    (Array.isArray(raw) ? raw : []).forEach((d) => {
      if (!d || !d.type) return;
      if (d.id && tombs.has(String(d.id))) return;
      if (!d.id) d.id = uid();
      if (seen.has(String(d.id))) d.id = uid();
      seen.add(String(d.id)); out.push(d);
    });
    this.hist = [JSON.stringify(out)]; this.hi = 0; return out;
  }
  saveDr() {
    store.set('dr:' + symKey(this.sym), this.drawings);
    const j = JSON.stringify(this.drawings); if (!this.hist) { this.hist = []; this.hi = -1; }
    if (this.hist[this.hi] !== j) { this.hist = this.hist.slice(0, this.hi + 1); this.hist.push(j); if (this.hist.length > 60) this.hist.shift(); this.hi = this.hist.length - 1; }
  }
  undoRedo(dir) {
    if (!this.hist) return; const n = this.hi + dir; if (n < 0 || n >= this.hist.length) return;
    this.hi = n; this.drawings = JSON.parse(this.hist[n]); this.sel = null; this.moveMode = false;
    this.untomb(this.drawings);                    /* v153: الرسمة اللي رجعت ما تفضلش معلّمة كمحذوفة */
    store.set('dr:' + symKey(this.sym), this.drawings); this.sig = null; syncSel();
  }
  dupSel() { const d = this.sel; if (!d) return; const iv = this.ivl() * 3, c = JSON.parse(JSON.stringify(d)); c.id = uid(); c.locked = false; c.pts = c.pts.map((q) => ({ t: q.t + iv, p: q.p })); this.drawings.push(c); this.sel = c; this.saveDr(); this.sig = null; syncSel(); }
  /* v108: عرض القناة المتوازية بالسعر (cw). الرسومات القديمة اللي فيها نقطة تالتة بتتحول تلقائيًا. */
  chanW(d) {
    if (d.cw != null && isFinite(d.cw)) return d.cw;
    const p = d.pts || []; if (p[2] && isFinite(p[2].p)) return p[2].p - p[0].p;
    const a = p[0], b = p[1]; if (!a || !b) return 0;
    return Math.max(Math.abs(b.p - a.p) * 0.5, Math.abs(b.p) * 0.02);
  }
  third(d) {
    const pts = d.pts || [], type = d.type, a = pts[0], b = pts[1];
    if (!a || !b) return null;
    if (type === 'channel') return { t: b.t, p: a.p + this.chanW(d) };
    if (type === 'fork') return { t: b.t + (b.t - a.t) * 0.5, p: b.p - (b.p - a.p) * 0.6 };
    if (type === 'pos') return { t: b.t, p: a.p - (b.p - a.p) / 2 };
    return null;
  }
  snap(x, y) {
    let t = this.x2t(x), p = this.y2p(y);
    const mode = magMode();
    if (mode !== 'off') {
      const l = this.chart.timeScale().coordinateToLogical(x); const i = Math.round(l);
      if (this.data[i]) { const c = this.data[i]; let best = null, bd = Infinity; for (const v of [c.open, c.high, c.low, c.close]) { const yy = this.p2y(v); if (yy != null && Math.abs(yy - y) < bd) { bd = Math.abs(yy - y); best = v; } } const lim = mode === 'weak' ? 12 : Infinity; if (best != null && bd <= lim) { p = best; t = c.time; } }
    }
    return { t, p };
  }
  scr(d) {
    let pts = d.pts || [];
    if (d.type === 'channel') pts = [pts[0], pts[1], this.third(d)];
    else if (pts.length < 2 || this.third(d) == null || pts.length > 2) pts = pts;
    else pts = pts.concat([this.third(d)]);
    return pts.filter((q) => q).map((q) => ({ x: this.t2x(q.t), y: this.p2y(q.p) }));
  }
  hpts(d, P) {
    /* v144: النص له مقبض تكبير في ركن الصندوق */
    if (d.type === 'text') { const B = this.tbox(d); if (B && !B.off) return [P[0], { x: B.x + B.w, y: B.y + B.h }]; return P; }
    if (d.type !== 'rect') return P;
    const l = Math.min(P[0].x, P[1].x), r = Math.max(P[0].x, P[1].x), t = Math.min(P[0].y, P[1].y), b = Math.max(P[0].y, P[1].y), mx = (l + r) / 2, my = (t + b) / 2;
    return [{ x: l, y: t }, { x: r, y: t }, { x: r, y: b }, { x: l, y: b }, { x: mx, y: t }, { x: r, y: my }, { x: mx, y: b }, { x: l, y: my }];
  }
  /* v108: صندوق النص على الشاشة حسب موضعه (داخل/فوق/تحت/يمين/شمال) — نفس الحساب للرسم واللمس.
     لو النص مربوط برسمة (att) الموضع بيتحسب بالنسبة لحدود الرسمة، ولو لوحده بيتحسب حوالين نقطته. */
  tbox(d) {
    const ctx = this.ctx, fs = Math.max(1, +d.fs || 13), fw = Math.min(900, Math.max(100, +d.fw || 600));
    ctx.font = fw + ' ' + fs + 'px sans-serif';
    const tw = ctx.measureText(d.text || '').width, pad = 4, hh = Math.max(fs + 9, 16), pos = d.tpos || 'inside';
    const box = (x, y, anchor) => {
      let tw2 = tw, w = tw2 + 2 * pad, h = hh, tx = d.text || '';
      let sz = null; try { sz = this.plotSize(); } catch (e) {}
      if (sz && sz.w > 24 && sz.h > 24) {
        /* v127: لو مرساة النص جوه الشارت — الزقه جوه الحد بدل ما يختفي (الشكوى 2026-12-27).
           ولو المرساة نفسها برّه الشارت — ما يترسمش خالص (عشان ما يتكدسش على الحرف). */
        const ax = anchor && anchor.x != null ? anchor.x : x, ay = anchor && anchor.y != null ? anchor.y : y;
        if (!(ax >= 0 && ay >= 0 && ax <= sz.w && ay <= sz.h)) return { x, y, w, h, a: anchor, fs, tw: tw2, pad, off: true };
        if (w > sz.w - 4) { tx = fitText(ctx, tx, sz.w - 4 - 2 * pad); tw2 = ctx.measureText(tx).width; w = tw2 + 2 * pad; }
        const cx = Math.min(Math.max(x, 2), Math.max(2, sz.w - 2 - w));
        const cy = Math.min(Math.max(y, 2), Math.max(2, sz.h - 2 - h));
        return { x: cx, y: cy, w, h, a: anchor, fs, tw: tw2, pad, txt: tx, clamped: cx !== x || cy !== y };
      }
      return { x, y, w, h, a: anchor, fs, tw: tw2, pad, txt: tx };
    };
    if (d.att) {
      const A = this.drawings.find((x) => x && String(x.id) === String(d.att));
      if (A) {
        const P = this.scr(A).filter((q) => q.x != null && q.y != null);
        if (P.length) {
          const xs = P.map((q) => q.x), ys = P.map((q) => q.y);
          const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys), cx = (l + r) / 2, cy = (t + b) / 2;
          if (pos === 'above') return box(cx - tw / 2 - pad, t - hh - 6, { x: cx, y: t });
          if (pos === 'below') return box(cx - tw / 2 - pad, b + 6, { x: cx, y: b });
          if (pos === 'right') return box(r + 8, cy - hh / 2, { x: r, y: cy });
          if (pos === 'left') return box(l - tw - 2 * pad - 8, cy - hh / 2, { x: l, y: cy });
          return box(cx - tw / 2 - pad, cy - hh / 2, { x: cx, y: cy });
        }
      }
    }
    const P = this.scr(d), a = P[0]; if (!a || a.x == null || a.y == null) return null;
    const G = 10;
    if (pos === 'above') return box(a.x - tw / 2 - pad, a.y - hh - G, a);
    if (pos === 'below') return box(a.x - tw / 2 - pad, a.y + G, a);
    if (pos === 'right') return box(a.x + G, a.y - hh / 2, a);
    if (pos === 'left') return box(a.x - tw - 2 * pad - G, a.y - hh / 2, a);
    return box(a.x - tw / 2 - pad, a.y - hh / 2, a);
  }
  /* موضع النص الملزق برسمة (عنوان): داخل/فوق/تحت/يمين/شمال حسب حدود الرسمة */
  labelPos(d, P, W) {
    const pos = d.lpos || 'inside';
    if (d.type === 'hline' || d.type === 'vline') {
      const a = P[0]; if (!a) return null;
      const cx = d.type === 'hline' ? (W || 0) / 2 : a.x, cy = a.y;
      if (pos === 'above') return { x: cx, y: cy - 18, al: 'center' };
      if (pos === 'below') return { x: cx, y: cy + 18, al: 'center' };
      if (pos === 'right') return { x: a.x + 12, y: cy, al: 'left' };
      if (pos === 'left') return { x: a.x - 12, y: cy, al: 'right' };
      return { x: cx, y: cy - 16, al: 'center' };
    }
    const xs = P.map((q) => q.x).filter((v) => v != null), ys = P.map((q) => q.y).filter((v) => v != null);
    if (!xs.length || !ys.length) return null;
    const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys), cx = (l + r) / 2, cy = (t + b) / 2;
    if (pos === 'above') return { x: cx, y: t - 14, al: 'center' };
    if (pos === 'below') return { x: cx, y: b + 14, al: 'center' };
    if (pos === 'right') return { x: r + 8, y: cy, al: 'left' };
    if (pos === 'left') return { x: l - 8, y: cy, al: 'right' };
    return { x: cx, y: cy, al: 'center' };
  }
  rectResize(dr, dx, dy) {
    const o = dr.orig, h = dr.h; let l = Math.min(o[0].x, o[1].x), r = Math.max(o[0].x, o[1].x), t = Math.min(o[0].y, o[1].y), b = Math.max(o[0].y, o[1].y);
    if (h === 0 || h === 3 || h === 7) l += dx; if (h === 1 || h === 2 || h === 5) r += dx;
    if (h === 0 || h === 1 || h === 4) t += dy; if (h === 2 || h === 3 || h === 6) b += dy;
    const sn = (x, y) => { const q = this.snap(x, y); return q.t == null ? { t: this.x2t(x), p: this.y2p(y) } : q; };
    const A = sn(l, t), B = sn(r, b);
    const keepX = h === 4 || h === 6, keepY = h === 5 || h === 7;
    dr.d.pts = [{ t: keepX ? dr.d.pts[0].t : A.t, p: keepY ? dr.d.pts[0].p : A.p }, { t: keepX ? dr.d.pts[1].t : B.t, p: keepY ? dr.d.pts[1].p : B.p }];
    if (keepY) { dr.d.pts = [{ t: A.t, p: this.y2p(Math.min(o[0].y, o[1].y)) }, { t: B.t, p: this.y2p(Math.max(o[0].y, o[1].y)) }]; }
    if (keepX) { dr.d.pts = [{ t: dr.d.pts[0].t, p: A.p }, { t: dr.d.pts[1].t, p: B.p }]; }
  }
  isLineT(t) { return t === 'trend' || t === 'ray' || t === 'arrow' || t === 'channel' || t === 'fork'; }
  lines(d, P, W) {
    const a = P[0], b = P[1];
    let c = P[2];
    if (!c && d && d.pts && d.pts.length >= 2) {
      const t3 = this.third(d);
      if (t3 && t3.t != null && t3.p != null) { const qx = this.t2x(t3.t), qy = this.p2y(t3.p); if (qx != null && qy != null) c = { x: qx, y: qy }; }
    }
    const ext = (p, q) => { const dx = q.x - p.x, dy = q.y - p.y; if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return q; const m = 4000 / Math.hypot(dx, dy); return { x: p.x + dx * m, y: p.y + dy * m }; };
    if (d.type === 'trend' || d.type === 'ray') { const r = d.type === 'ray' ? d.exr !== false : !!d.exr, l = !!d.exl; const e = r ? ext(a, b) : b, st = l ? ext(b, a) : a; return [[st.x, st.y, e.x, e.y]]; }
    if (d.type === 'arrow') return [[a.x, a.y, b.x, b.y]];
    if (d.type === 'channel') { const dx = b.x - a.x, off = Math.abs(dx) < 1e-6 ? 0 : c.y - (a.y + (b.y - a.y) * (c.x - a.x) / dx); return [[a.x, a.y, b.x, b.y], [a.x, a.y + off, b.x, b.y + off]]; }
    /* v149: شوكة أندروز = ٣ خطوط بنفس الميل:
       ١) الوسيط من النقطة ١ عبر منتصف (٢،٣) ويمتد لليمين
       ٢) موازي يمرّ بالنقطة ٢
       ٣) موازي يمرّ بالنقطة ٣ */
    if (d.type === 'fork') {
      if (!c) { const e0 = ext(a, b); return [[a.x, a.y, e0.x, e0.y]]; }
      const m = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 };
      const vx = m.x - a.x, vy = m.y - a.y;
      const em = ext(a, m), e2 = ext(b, { x: b.x + vx, y: b.y + vy }), e3 = ext(c, { x: c.x + vx, y: c.y + vy });
      return [[a.x, a.y, em.x, em.y], [b.x, b.y, e2.x, e2.y], [c.x, c.y, e3.x, e3.y]];
    }
    return [];
  }
  hit(x, y) { const c = matchMedia('(pointer:coarse)').matches; return this.hit1(x, y, c ? 1.4 : 1) || (c ? this.hit1(x, y, 2.6) : null); }
  hit1(x, y, sc) {
    const COARSE = matchMedia('(pointer:coarse)').matches, R = (COARSE ? 24 : 11) * sc, LT = (COARSE ? 16 : 8) * sc;
    if (this.sel && this.drawings.includes(this.sel)) { const P = this.scr(this.sel); if (!P.some((q) => q.x == null || q.y == null) && this.sel.type !== 'hline' && this.sel.type !== 'vline' && this.sel.type !== 'text') { const HP = this.hpts(this.sel, P); for (let h = 0; h < HP.length; h++) if (Math.hypot(HP[h].x - x, HP[h].y - y) < R) return { d: this.sel, h }; } }
    for (let k = this.drawings.length - 1; k >= 0; k--) {
      const d = this.drawings[k], P = this.scr(d); if (P.some((q) => q.x == null || q.y == null)) continue;
      for (let h = 0; h < P.length; h++) if (d.type !== 'hline' && d.type !== 'hray' && d.type !== 'vline' && d.type !== 'text' && d.type !== 'rect' && Math.hypot(P[h].x - x, P[h].y - y) < R) return { d, h };
      const t = d.type, a = P[0], b = P[1];
      if (t === 'hline' && Math.abs(a.y - y) < LT) return { d, h: -1 };
      if (t === 'hray' && x >= a.x - 6 && Math.abs(a.y - y) < LT) return { d, h: -1 };
      if (t === 'text') { const b = this.tbox(d); if (b && d === this.sel && Math.hypot(b.x + b.w - x, b.y + b.h - y) < R) return { d, h: 3 }; if (b && x >= b.x - 5 && x <= b.x + b.w + 5 && y >= b.y - 5 && y <= b.y + b.h + 5) return { d, h: -1 }; }
      if (t === 'vline' && Math.abs(a.x - x) < LT) return { d, h: -1 };
      if (this.isLineT(t) && this.lines(d, P, 3000).some((q) => segDist(x, y, q[0], q[1], q[2], q[3]) < LT)) return { d, h: -1 };
      if (t === 'pos') { const c = P[2] || a; if (x >= Math.min(a.x, b.x) - 4 && x <= Math.max(a.x, b.x) + 4 && y >= Math.min(a.y, b.y, c.y) - 4 && y <= Math.max(a.y, b.y, c.y) + 4) return { d, h: -1 }; }
      if (t === 'trend' && segDist(x, y, a.x, a.y, b.x, b.y) < LT) return { d, h: -1 };
      if (t === 'rect') {
        const l = Math.min(a.x, b.x), r = Math.max(a.x, b.x), tp = Math.min(a.y, b.y), bt = Math.max(a.y, b.y), inX = x >= l - LT && x <= r + LT, inY = y >= tp - LT && y <= bt + LT;
        if (inX && inY) { const nearEdge = Math.min(Math.abs(x - l), Math.abs(x - r), Math.abs(y - tp), Math.abs(y - bt)) < LT; if (nearEdge || d === this.sel) return { d, h: -1 }; if (x > l && x < r && y > tp && y < bt) return { d, h: -2 }; }
      }
      if ((t === 'fib' || t === 'fibext') && x >= Math.min(a.x, b.x) - 6 && x <= (d.exr ? 99999 : Math.max(a.x, b.x) + 6)) { for (const l of fibList(d)) { const yy = a.y + (b.y - a.y) * l.v; if (Math.abs(yy - y) < LT) return { d, h: -1 }; } }
    }
    return null;
  }
  bindDraw() {
    const w = this.wrap;
    const stop = (e) => { e.stopPropagation(); e.preventDefault(); };
    const rel = (e) => { const r = w.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const inPlot = (x, y) => { const s = this.plotSize(); return x >= 0 && y >= 0 && x < s.w && y < s.h; };
    const block = (e) => { if (this._blocking) { e.stopPropagation(); } };
    ['mousedown', 'touchstart'].forEach((ev) => w.addEventListener(ev, block, true));
    w.addEventListener('touchmove', (e) => { if (this.drag || (this.draft && this.draft.down) || this._blocking) { e.preventDefault(); e.stopPropagation(); } }, { passive: false, capture: true });
    w.addEventListener('pointerdown', (e) => {
      /* v114: أي لمسة على واجهة عائمة (شريط الرسمة، قايمة القوالب، محرر النص) ما تلغيش التحديد وما ترسمش */
      if (e.target && e.target.closest && e.target.closest('#dbar, #drTPop, #dtx, #tvbar, #tvmorePanel')) return;
      let { x, y } = rel(e); this._blocking = false;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!inPlot(x, y)) { if (!(this.draft && S.tool !== 'select')) return; const sz = this.plotSize(); x = Math.max(1, Math.min(x, sz.w - 1)); y = Math.max(1, Math.min(y, sz.h - 1)); }
      if (S.tool === 'select') {
        { const key = symKey(this.sym), W0 = this.plotSize().w; const al = S.alerts.find((q) => q.key === key && !q.done && x > W0 - 120 && Math.abs(y - (this.p2y(q.price) ?? -999)) < 18);
          if (al) { e.preventDefault(); e.stopPropagation(); uiConfirm('مسح التنبيه', 'تنبيه السعر عند ' + fmtP(al.price) + ' — يتمسح؟', 'امسح', () => { S.alerts = S.alerts.filter((q) => q.id !== al.id); saveAlerts(); renderAlerts(); S.panes.forEach((q) => (q.sig = null)); toast('اتمسح التنبيه'); }); return; } }
        let h = this.hit(x, y);
        if (!h && this.sel && this.moveMode) h = { d: this.sel, h: -1 };
        this.pend = null;
        if (h && h.h === -2) { this.pend = { d: h.d, x, y }; return; }
        if (h && e.pointerType === 'touch' && !(this.sel === h.d && (h.h >= 0 || (() => { const tb = this.hit1(x, y, 1); return tb && tb.d === h.d; })())) && !(this.moveMode && this.sel === h.d)) { this.pend = { d: h.d, x, y }; return; }
        if (h) {
          this._blocking = true; stop(e); if (this.sel !== h.d) { try { navigator.vibrate && navigator.vibrate(12); } catch (er) {} } this.sel = h.d; this._lastSel = h.d; try { w.setPointerCapture(e.pointerId); } catch (er) {} syncSel();
          if (!h.d.locked) this.drag = { d: h.d, h: h.h, sx: x, sy: y, orig: this.scr(h.d), moved: false };
          this.sig = null;
        } else { if (this.sel) { this.sel = null; this.moveMode = false; this.sig = null; syncSel(); } if (this.meas) { this.meas = null; this.sig = null; } }
        return;
      }
      if (S.tool === 'brush') { this._blocking = true; stop(e); const q = this.snap(x, y); if (q.t != null) { this.draft = { type: 'brush', pts: [q], color: S.color, sx: x, sy: y, down: true }; this.sig = null; try { w.setPointerCapture(e.pointerId); } catch (er) {} } return; }
      if (e.pointerType === 'touch' && this.curOn()) {
        this._blocking = true; stop(e); const c = this.curPos(); this.cd = { sx: x, sy: y, cx: c.x, cy: c.y, t: Date.now(), moved: false }; return; }
      if (e.pointerType === 'touch') { this.tap = { x, y, t: Date.now(), moved: false }; return; }
      this._blocking = true; stop(e); this.place(x, y);
    }, true);
    this.place = (x, y) => {
      const tool = S.tool, pt = this.snap(x, y); if (pt.t == null || pt.p == null) return;
      if (tool === 'hline' || tool === 'vline' || tool === 'hray') { this.add({ type: tool, pts: [pt], color: S.color }); return; }
      if (tool === 'brush') { if (this.draft && this.draft.type === 'brush') { this.finish(); return; } this.draft = { type: 'brush', pts: [pt], color: S.color, sx: x, sy: y, down: false }; this.sig = null; updateHint(); return; }
      if (tool === 'text') { const att = (this.sel && this.sel.type !== 'text') ? this.sel.id : null; if (window.DTXT) window.DTXT.open(this, pt, att); else { const tx = prompt('اكتب النص'); if (tx) this.add({ type: 'text', pts: [pt], text: tx, color: S.color, att }); else endTool(); } return; }
      if (tool === 'alert') { addAlert(this.sym, pt.p, this.lastPx()); endTool(); this.sig = null; return; }
      /* v148: الشوكة ٣ نقرات حقيقية — البداية، القاع/القمة الأول، والتاني */
      if (tool === 'fork') {
        if (!this.draft || this.draft.type !== 'fork') { this.draft = { type: 'fork', pts: [pt, pt, pt], color: S.color, sx: x, sy: y, down: false, d3: 1 }; this.sig = null; updateHint(); return; }
        const i3 = this.draft.d3 || 1;
        this.draft.pts[i3] = pt; this.draft.d3 = i3 + 1;
        if (this.draft.d3 >= 3) { this.finish(); return; }
        this.sig = null; updateHint(); return;
      }
      if (this.draft) { this.draft.pts[1] = pt; this.finish(); return; }
      this.draft = { type: tool, pts: [pt, pt], color: S.color, sx: x, sy: y, down: !this.tap }; this.sig = null; updateHint();
    };
    window.addEventListener('pointermove', (e) => {
      if (!this.alive) return; const { x, y } = rel(e);
      if (this.cd) { if (Math.hypot(x - this.cd.sx, y - this.cd.sy) > 8) { this.cd.moved = true; this.curSet = true; } const sz = this.plotSize(); this.cur = { x: Math.max(1, Math.min(sz.w - 1, this.cd.cx + x - this.cd.sx)), y: Math.max(1, Math.min(sz.h - 1, this.cd.cy + y - this.cd.sy)) }; if (this.draft) this.draft.pts[1] = this.snap(this.cur.x, this.cur.y); this.sig = null; return; }
      if (this.tap && this.tap.x != null && Math.hypot(x - this.tap.x, y - this.tap.y) > 10) this.tap.moved = true;
      if (this.drag) {
        const dr = this.drag, dx = x - dr.sx, dy = y - dr.sy; if (Math.hypot(dx, dy) > 2) dr.moved = true;
        if (dr.moved) { const sz0 = this.plotSize(); this.dragCur = { x: Math.max(1, Math.min(sz0.w - 1, x)), y: Math.max(1, Math.min(sz0.h - 1, y)) }; }
        const d = dr.d;
        /* v144: وضع تعديل الزاوية — الخط بيلف حوالين نقطة البداية بطوله الحالي */
        if (this.angleMode && dr.h >= 0 && ['trend', 'ray', 'arrow'].includes(d.type) && d.pts.length >= 2) {
          const a0 = dr.orig[0], b0 = dr.orig[1] || dr.orig[0];
          const len = Math.max(24, Math.hypot(b0.x - a0.x, b0.y - a0.y));
          const ang = Math.atan2(y - a0.y, x - a0.x);
          const ps = this.plotSize();
          const px = Math.max(2, Math.min(ps.w - 2, a0.x + Math.cos(ang) * len));
          const py = Math.max(2, Math.min(ps.h - 2, a0.y + Math.sin(ang) * len));
          const nt = this.x2t(px), np = this.y2p(py);
          if (nt != null && np != null) d.pts[1] = { t: nt, p: np };
          this.dragCur = { x: px, y: py };
          this.sig = null; return;
        }
        const mv = (k) => ({ t: this.x2t(dr.orig[k].x + dx), p: this.y2p(dr.orig[k].y + dy) });
        if (d.type === 'rect' && dr.h >= 0) { this.rectResize(dr, dx, dy); this.sig = null; return; }
        /* v108: سحب دايرة عرض القناة بيغيّر العرض بالسعر (cw) وبيفضل محفوظ */
        if (d.type === 'channel' && dr.h === 2) {
          const np = this.y2p(dr.orig[2].y + dy);
          if (np != null && isFinite(np)) d.cw = np - d.pts[0].p;
          this.sig = null; return;
        }
        if (d.type === 'text' && dr.h === 3) {
          /* v144: مقبض تكبير النص — سحب الركن بيغيّر حجم الخط */
          if (dr.fs0 == null) dr.fs0 = (d.fs == null ? 13 : d.fs);
          const nf = Math.max(6, Math.min(72, Math.round(dr.fs0 + dy * 0.16)));
          if (nf !== d.fs) { d.fs = nf; this.sig = null; }
          return;
        }
        if (dr.h >= 0) d.pts[dr.h] = (d.type === 'hline' || d.type === 'vline') ? d.pts[0] : mv(dr.h);
        else d.pts = d.pts.map((_, k) => mv(k));
        if (d.type === 'hline' || d.type === 'hray') { d.pts[0] = { t: d.pts[0].t, p: this.y2p(dr.orig[0].y + dy) }; }
        this.sig = null; return;
      }
      if (this.draft && this.draft.type === 'brush') { if (x >= 0 && y >= 0) { const q = this.snap(x, y), L = this.draft.pts[this.draft.pts.length - 1]; if (q.t != null && (!L || q.t !== L.t || Math.abs(q.p - L.p) > 1e-9)) { this.draft.pts.push(q); this.sig = null; } } return; }
      if (this.draft) { const r = this.wrap.getBoundingClientRect(); if (e.clientX >= r.left && e.clientY >= r.top) { this.draft.pts[1] = this.snap(x, y); this.sig = null; } return; }
      if (S.tool === 'select' && e.target && this.wrap.contains(e.target)) { this.wrap.style.cursor = this.hit(x, y) ? 'pointer' : ''; }
    });
    const up = (e) => {
      if (this.draft && this.draft.type === 'brush') { this.finish(); setTimeout(() => (this._blocking = false), 0); return; }
      if (this.cd) { const cd = this.cd; this.cd = null; setTimeout(() => (this._blocking = false), 0);
        if (e.type === 'pointerup' && !cd.moved && Date.now() - cd.t < 600) {
          /* v109: رجعنا لقاعدة الكروس — الدوسة بتحط النقطة عند الكروس مش عند مكان الصباع.
             أول نقرة بتحرّك الكروس لمكانها، وأي نقرة بعد كده بتثبّت النقطة عند الكروس نفسه. */
          if (!this.curSet) { this.curSet = true; const sz = this.plotSize(); this.cur = { x: Math.max(1, Math.min(sz.w - 1, cd.sx)), y: Math.max(1, Math.min(sz.h - 1, cd.sy)) }; if (S.tool !== 'select' && !this.rp) { this.place(this.cur.x, this.cur.y); } this.sig = null; } else this.curConfirm();
        }
        return; }
      if (this.tap) { const tp = this.tap; this.tap = null; if (e.type === 'pointerup' && !tp.moved && Date.now() - tp.t < 600 && S.tool !== 'select') { this.tap = {}; this.place(tp.x, tp.y); this.tap = null; } return; }
      if (!this.drag && this.pend) { const { x, y } = rel(e); if (Math.hypot(x - this.pend.x, y - this.pend.y) < 8) { this.sel = this.pend.d; try { navigator.vibrate && navigator.vibrate(12); } catch (er) {} this.sig = null; syncSel(); } this.pend = null; return; }
      if (this.drag) { this.dragCur = null; this.sig = null; if (this.drag.moved) this.saveDr(); if (this.angleMode) { this.angleMode = false; try { updateHint(); } catch (e) {} } if (this.drag.h === -1 && this.moveMode) { this.moveMode = false; updateHint(); toast('خلص التحريك. السحب بيحرك الشارت تاني'); } this.drag = null; setTimeout(() => (this._blocking = false), 0); return; }
      if (this.draft && this.draft.down) {
        this.draft.down = false; const { x, y } = rel(e); updateHint();
        if (Math.hypot(x - this.draft.sx, y - this.draft.sy) > 8) {
          this.draft.pts[1] = this.snap(x, y);
          if (this.draft.type === 'fork') { this.draft.d3 = 2; this.draft.down = false; this.sig = null; updateHint(); }
          else this.finish();
        }
      }
      setTimeout(() => (this._blocking = false), 0);
    };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }
  curOn() { return S.tool !== 'select' && !S.panMode && matchMedia('(pointer:coarse)').matches; }
  curPos() { if (!this.cur) { const sz = this.plotSize(); this.cur = { x: sz.w / 2, y: sz.h / 2 }; } return this.cur; }
  curConfirm() { if (S.tool === 'select') return; const c = this.curPos(); this.tap = {}; this.place(c.x, c.y); this.tap = null; if (this.draft) this.draft.pts[1] = this.snap(c.x, c.y); this.sig = null; updateHint(); }
  drawCur(ctx, ps) {
    /* v116: الكروس بار بيظهر كمان وقت سحب رسمة موجودة — بيتبع الصباع وبيختفي عند الإفلات */
    const dc = this.dragCur;
    if (!dc && !this.curOn()) return; const c = dc || this.curPos(), pt = this.snap(c.x, c.y); let x = pt.t != null ? this.t2x(pt.t) : null, y = pt.p != null ? this.p2y(pt.p) : null; if (x == null) x = c.x; if (y == null) y = c.y;
    ctx.save(); ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 1; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(ps.w, y); ctx.moveTo(x, 0); ctx.lineTo(x, ps.h); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.stroke(); ctx.fillStyle = '#ffd54f'; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill();
    ctx.font = '11px sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.direction = 'ltr';
    const ptxt = pt.p != null ? fmtP(pt.p) : '', ttxt = pt.t != null ? new Date(pt.t * 1000).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    const w1 = ctx.measureText(ptxt).width + 10, w2 = ctx.measureText(ttxt).width + 10;
    ctx.fillStyle = '#ffd54f'; ctx.fillRect(ps.w - w1, Math.max(0, Math.min(ps.h - 16, y - 8)), w1, 16); ctx.fillRect(Math.max(0, Math.min(ps.w - w2, x - w2 / 2)), ps.h - 16, w2, 16);
    ctx.fillStyle = '#131722'; ctx.fillText(ptxt, ps.w - w1 / 2, Math.max(8, Math.min(ps.h - 8, y))); ctx.fillText(ttxt, Math.max(w2 / 2, Math.min(ps.w - w2 / 2, x)), ps.h - 8); ctx.restore();
  }
  lastPx() { const l = this.data[this.data.length - 1]; return l ? l.close : 0; }
  /* v107: خط السعر الحالي يبدأ من آخر شمعة ويمتد لليمين بس (زي تريدنج فيو)، مش على عرض الشارت */
  drawLast(ctx, ps) {
    const d = this.data; if (!d || !d.length) return;
    const ser = (this._pt && this._pt !== 'candle' && this._ptS) ? this._ptS : this.series; if (!ser) return;
    const l = d[d.length - 1], up = l.close >= (l.open == null ? l.close : l.open);
    let y = null; try { y = ser.priceToCoordinate(l.close); } catch (e) { return; }
    if (y == null) return;
    const ts = this.chart.timeScale(), x0 = ts.logicalToCoordinate(d.length - 1);
    if (x0 == null) return;
    const bs = ts.options().barSpacing || 8, x1 = Math.max(x0 + bs / 2, ps.w);
    /* v129: خط السعر الحالي منقّط (dashed) بنفس لون لافتة السعر (أخضر/أحمر حسب الشمعة الأخيرة) — طلب المستخدم 2026-12-27 */
    ctx.save(); ctx.strokeStyle = up ? '#26a69a' : '#ef5350'; ctx.lineWidth = 1; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); ctx.restore();
  }
  /* v108: كل رسمة جديدة بتاخد الافتراضيات المحفوظة (السمك/النمط/حجم النص/الموضع/المحاذاة)،
     وبعدين قالب الرسم الافتراضي لو موجود لنفس النوع. */
  add(d) {
    /* v166: حد الزائر — ٣ رسومات. الفحص على عدد الرسومات الحالي مش على الستور، فتعديل localStorage ما يزودش الحد */
    if (!(window.__smcCanDraw && window.__smcCanDraw(this))) { return; }
    d.id = uid();
    this.styleNew(d);
    this.drawings.push(d); this.sel = d; this._lastSel = d; this.saveDr(); this.sig = null; endTool(); syncSel();
  }
  styleNew(d) {
    if (!d) return d;
    if (d.type === 'text') {
      if (d.fs == null) d.fs = S.drD.fs;
      if (d.fw == null) d.fw = S.drD.fw;
      if (d.tpos == null) d.tpos = S.drD.tpos;
      if (d.tal == null) d.tal = S.drD.tal;
      if (d.nobg == null) d.nobg = true;   /* v111: نص عادي من غير خلفية ولا إطار افتراضيًا */
    } else {
      if (d.w == null) d.w = S.drD.w;
      if (d.ds == null) d.ds = S.drD.ds;
      if (d.lpos == null) d.lpos = S.drD.lpos;
    }
    try { if (window.DRTPL) window.DRTPL.applyDefault(d); } catch (e) {}
    return d;
  }
  finish() {
    const dr = this.draft; this.draft = null; this.sig = null;
    if (dr.type === 'brush') { if (!dr.pts || dr.pts.length < 2) { endTool(); return; } this.add({ type: 'brush', pts: dr.pts, color: dr.color }); return; }
    if (dr.type === 'measure') { this.meas = dr; endTool(); return; }
    const real3 = dr.d3 >= 3 && dr.pts[2] && dr.pts[2] !== dr.pts[1];
    const t3 = real3 ? null : this.third(dr);
    if (t3 && dr.type !== 'channel') dr.pts = [dr.pts[0], dr.pts[1], t3];
    this.add({ type: dr.type, pts: dr.pts, color: dr.color });
  }
  /* v108: الحذف على الرسمة المحددة بس — بالمرجع وبالـid، وبنسجّل الـid في المحذوفات
     عشان المزامنة ما ترجّعهاش تاني. */
  delSel() { return this.del(this.sel); }
  del(d) {
    if (!d) return false;
    const i = this.drawings.indexOf(d);
    if (i < 0) return false;
    this.drawings.splice(i, 1);
    this.tomb(d);
    /* v108: النص المرتبط بالرسمة بيمشي معاها */
    const kids = this.drawings.filter((x) => x && x.att && String(x.att) === String(d.id));
    kids.forEach((k) => { const j = this.drawings.indexOf(k); if (j >= 0) { this.drawings.splice(j, 1); this.tomb(k); } });
    if (this.sel === d) this.sel = null;
    this.moveMode = false; this.draft = null; this.pend = null; this.drag = null; this.dragCur = null;
    this.saveDr(); this.sig = null; try { syncSel(); } catch (e) {}
    return true;
  }
  tomb(d) {
    if (!d || !d.id) return;
    const k = '_drt:' + symKey(this.sym);
    const a = store.get(k, []) || [];
    a.push({ id: String(d.id), at: Date.now() });
    store.set(k, a.slice(-500));
  }
  clearAll() {
    if (!this.drawings.length) { toast('مفيش رسومات على الرمز ده'); return; }
    const p = this, n = this.drawings.length, backup = this.drawings.slice();
    uiConfirm('مسح كل الرسومات', `هتمسح ${n} رسمة على ${this.sym.s}. لو غلطت ارجع بـ↶ تراجع.`, 'امسح الكل', () => {
      p.drawings.forEach((d) => p.tomb(d));
      p.drawings = []; p.sel = null; p.moveMode = false; p.saveDr(); p.sig = null; try { syncSel(); } catch (e) {}
      p._cleared = backup;
      toast('اتمسحت ' + n + ' رسمة — تراجع بـ↶');
    });
  }
  /* v153: التراجع بيرجّع الرسومات وكمان بيشيل الـtombstone بتاعتها عشان المزامنة ما تمسحهاش تاني */
  untomb(list) {
    try {
      const k = '_drt:' + symKey(this.sym), ids = new Set((list || []).map((d) => String(d && d.id)));
      const left = (store.get(k, []) || []).filter((t) => !ids.has(String(t && t.id)));
      store.set(k, left);
    } catch (e) {}
  }

  /* ---- render loop ---- */
  loop() {
    if (!this.alive) return; this.raf = requestAnimationFrame(this.loop);
    const ts = this.chart.timeScale(), r = ts.getVisibleLogicalRange();
    const sig = [r ? r.from.toFixed(2) + r.to.toFixed(2) : '', this.p2y(1), this.p2y(1000), this.wrap.clientWidth, this.wrap.clientHeight, this.data.length, this.draft && this.draft.pts[1] ? this.draft.pts[1].t : '', this.sel && this.sel.id, this.dragCur ? 1 : 0, S.alerts.length, S.paper.pos.length, Math.round((S.last[symKey(this.sym)] || 0) * 100)].join('|');
    if (sig === this.sig) return; this.sig = sig; this.render();
  }
  /* v122: محور السعر ما ينزلش تحت الصفر لأصل سعره موجب.
     لو النطاق الظاهر بيقرب من الصفر (أسهم ليها تاريخ طويل بأسعار معدّلة بالسبليت) بنثبّت نطاق صريح
     بحد أدنى موجب وهامش سفلي صفر، والمحور يبدأ من أقل سعر موجب بدل ما ينزل تحت الصفر. */
  guardAxis(vr) {
    if (!vr || !this.data.length) return;
    const d = this.data, n = d.length;
    const from = Math.max(0, Math.floor(vr.from)), to = Math.min(n - 1, Math.ceil(vr.to));
    if (to < from) return;
    let lo = Infinity, hi = -Infinity;
    for (let i = from; i <= to; i++) { const c = d[i]; if (!c) continue; if (c.low < lo) lo = c.low; if (c.high > hi) hi = c.high; }
    if (!isFinite(lo) || !isFinite(hi) || hi <= 0) return;
    const want = (lo > 0 && lo < hi * 0.12) ? 0 : 0.18;
    if (this._bm === want) return;
    this._bm = want;
    try { this.chart.priceScale('right').applyOptions({ scaleMargins: { top: 0.08, bottom: want } }); } catch (e) {}
  }
  render() {
    try { this.guardAxis(this.chart.timeScale().getVisibleLogicalRange()); } catch (e) {}
    const ctx = this.ctx, d = window.devicePixelRatio || 1, W = this.wrap.clientWidth, H = this.wrap.clientHeight;
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, W, H);
    if (!this.data.length) return;
    const ps = this.plotSize(); CLIPW = ps.w; CLIPH = ps.h; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, ps.w, ps.h); ctx.clip();
    try { this.drawSMC(ctx, ps); this.drawAll(ctx, ps); this.drawLast(ctx, ps); this.drawCur(ctx, ps); } catch (e) { /* ignore transient coordinate errors */ }
    ctx.restore();
  }
  drawSMC(ctx, ps) {
    const o = this.smc, cfg = S.smc; if (!o || !cfg.on) return;
    const ts = this.chart.timeScale(), X = (i) => ts.logicalToCoordinate(i), Y = (p) => this.series.priceToCoordinate(p);
    const bs = ts.options().barSpacing || 8, right = X(this.data.length - 1) + bs / 2, W = ps.w;
    const lab = (t, x, y, col, bg) => { if (!cfg.labels || bs < 3.5) return; ctx.font = '600 10px sans-serif'; const w = ctx.measureText(t).width + 6; if (bg) { ctx.fillStyle = 'rgba(19,23,34,.75)'; ctx.fillRect(x - w / 2, y - 7, w, 14); } ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y); };
    if (cfg.fvg) for (const f of o.fvgs) { const x1 = X(f.idx), x2 = Math.min(right, X(f.end)), y1 = Y(f.top), y2 = Y(f.bottom); if (x1 == null || y1 == null) continue; ctx.fillStyle = hexA(f.dir > 0 ? cfg.cb : cfg.cr, cfg.fvgA); ctx.fillRect(x1, y1, x2 - x1, y2 - y1); ctx.fillStyle = f.dir > 0 ? cfg.cb : cfg.cr; ctx.font = '9px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; if (cfg.labels && bs >= 3.5) ctx.fillText('FVG', Math.max(x1 + 2, 2), Math.min(y1, y2) + 1); }
    if (cfg.ob) for (const b of o.obs) { const x1 = X(b.idx), y1 = Y(b.top), y2 = Y(b.bottom); if (x1 == null || y1 == null) continue; const T = cfg.tch !== false, c = T ? '#b48ce6' : (b.dir > 0 ? cfg.cb : cfg.cr); ctx.fillStyle = hexA(c, T ? Math.min(cfg.obA, 0.22) : cfg.obA); ctx.fillRect(x1, y1, right - x1, y2 - y1); if (!T) { ctx.strokeStyle = hexA(c, 0.8); ctx.lineWidth = 1; ctx.strokeRect(x1, y1, right - x1, y2 - y1); lab(`OB ${b.score}/3${b.fresh && cfg.star !== false ? ' ★' : ''}`, Math.max(x1 + 30, 30), Math.min(y1, y2) + 8, c, false); } else { const ym = (y1 + y2) / 2; ctx.strokeStyle = hexA(c, 0.35); ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(x1, ym); ctx.lineTo(right, ym); ctx.stroke(); ctx.setLineDash([]); lab('0.5', right - 14, ym - 7, c); lab(`OB${b.dir > 0 ? '▲' : '▼'}${b.fresh && cfg.star !== false ? '★' : ''}`, Math.max(x1 + 18, 18), Math.min(y1, y2) + 7, c); } }
    if (cfg.eq) for (const e of o.eqs) { const x1 = X(e.from), y = Y(e.price); if (x1 == null || y == null) continue; ctx.strokeStyle = cfg.ce; ctx.setLineDash([4, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(right, y); ctx.stroke(); ctx.setLineDash([]); lab(e.type, right - 22, y - 8, cfg.ce); }
    const T = cfg.tch !== false, GR = '#8b93a7', lab9 = (t, x, y, col, bg) => { if (!cfg.labels || bs < 3.5) return; ctx.font = '500 9px sans-serif'; if (bg) { const w = ctx.measureText(t).width + 4; ctx.fillStyle = 'rgba(19,23,34,.85)'; ctx.fillRect(x - w / 2, y - 6, w, 12); } ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y); };
    for (const e of o.events) { const x1 = X(e.from), x2 = X(e.to), y = Y(e.price); if (x1 == null || x2 == null || y == null || x2 < -20 || x1 > W + 20) continue; if (T) { ctx.strokeStyle = GR; ctx.lineWidth = 1; ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); ctx.fillStyle = e.dir > 0 ? cfg.cb : cfg.cr; for (const xx of [x1, x2]) { ctx.beginPath(); ctx.arc(xx, y, 2.5, 0, 7); ctx.fill(); } lab9(e.kind, (x1 + x2) / 2, e.kind === 'CHoCH' ? y : y + (e.dir > 0 ? -7 : 8), e.kind === 'CHoCH' ? cfg.ce : '#c8ccd6', e.kind === 'CHoCH'); continue; } const col = e.dir > 0 ? cfg.cb : cfg.cr; ctx.strokeStyle = col; ctx.lineWidth = (e.kind === 'CHoCH' ? 1.6 : 1) * cfg.lw; ctx.setLineDash(e.kind === 'CHoCH' ? [] : [5, 3]); ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); ctx.setLineDash([]); lab(e.kind, (x1 + x2) / 2, y + (e.dir > 0 ? -8 : 9), e.kind === 'CHoCH' ? cfg.ce : col, true); }
    if (T && cfg.idm !== false) for (const p of o.points.slice(-8)) { if (!(p.ind >= 0) || p.ind >= p.at) continue; const xi = X(p.ind), xa = X(p.at), y = Y(p.indPrice); if (xi == null || xa == null || y == null) continue; ctx.strokeStyle = GR; ctx.lineWidth = 1; ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(xi, y); ctx.lineTo(xa, y); ctx.stroke(); lab9('idm', (xi + xa) / 2, y + (p.type === 'H' ? 7 : -7), GR); }
    if (cfg.grab) for (const g of o.grabs) { const x = X(g.idx), y = Y(g.price); if (x == null || y == null) continue; if (T) { const xf = X(g.from ?? g.idx - 1), sg = g.dir > 0 ? 1 : -1; ctx.strokeStyle = GR; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(xf, y + sg * 5); ctx.lineTo(xf, y); ctx.lineTo(x, y); ctx.stroke(); lab9('$', (xf + x) / 2, y - sg * 7, '#d8dbe4'); continue; } ctx.fillStyle = cfg.cg; ctx.beginPath(); if (g.dir > 0) { ctx.moveTo(x, y - 4); ctx.lineTo(x - 4, y - 11); ctx.lineTo(x + 4, y - 11); } else { ctx.moveTo(x, y + 4); ctx.lineTo(x - 4, y + 11); ctx.lineTo(x + 4, y + 11); } ctx.fill(); lab('LG', x, y + (g.dir > 0 ? -18 : 18), cfg.cg); }
    if (cfg.swing) for (const p of o.points.slice(-24)) { const x = X(p.idx), y = Y(p.price); if (x == null || y == null) continue; const xi = X(p.ind), yi = Y(p.indPrice); ctx.strokeStyle = '#8a8fa3'; if (!T) { ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(xi, yi); ctx.lineTo(x, yi); ctx.stroke(); ctx.setLineDash([]); lab('IDM', xi + 12, yi + (p.type === 'H' ? 8 : -8), '#8a8fa3'); } ctx.fillStyle = p.type === 'H' ? '#ef5350' : '#26a69a'; ctx.beginPath(); ctx.arc(x, y + (p.type === 'H' ? -6 : 6), 3, 0, 7); ctx.fill(); lab(p.type, x, y + (p.type === 'H' ? -15 : 15), '#b2b5be'); }
  }
  drawAll(ctx, ps) {
    const W = ps.w;
    if (S.hideDr) return;
    /* v128: عنوانين بنفس النص فوق بعضهم (رسمتين مكررين) → واحد بس يترسم */
    NOLBL = new Set();
    const seenL = [];
    for (let i = this.drawings.length - 1; i >= 0; i--) {
      const d = this.drawings[i]; if (!d || d.type === 'text' || !d.label) continue;
      const P = this.scr(d).filter((q) => q.x != null && q.y != null); if (!P.length) continue;
      const q = this.labelPos(d, P, W); if (!q) continue;
      if (seenL.some((r) => r.t === d.label && Math.abs(r.x - q.x) < 26 && Math.abs(r.y - q.y) < 26)) NOLBL.add(d);
      else seenL.push({ t: d.label, x: q.x, y: q.y });
    }
    /* v125: نصوص فوق بعضها؟ واحد بس اللي يترسم — الأحدث (آخر واحد اتضاف) اللي يكسب */
    const skipT = new Set(), taken = [];
    const txts = this.drawings.filter((d) => d && d.type === 'text');
    for (let i = txts.length - 1; i >= 0; i--) {
      const d = txts[i];
      if (d === this.sel) { taken.push({ sel: true }); continue; }
      const B = this.tbox(d);
      if (!B || B.off) { skipT.add(d); continue; }
      const hit = taken.some((r) => r && !r.sel && !(B.x + B.w < r.x || r.x + r.w < B.x || B.y + B.h < r.y || r.y + r.h < B.y));
      if (hit) { skipT.add(d); continue; }
      taken.push({ x: B.x, y: B.y, w: B.w, h: B.h });
    }
    for (const d of this.drawings) { if (skipT.has(d)) continue; this.drawShape(ctx, d, d === this.sel, W); }
    if (this.draft) { this.drawShape(ctx, this.draft, false, W, true); const q = this.scr(this.draft)[0]; if (q && q.x != null) { ctx.strokeStyle = this.draft.color; ctx.fillStyle = this.draft.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, 9, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(q.x, q.y, 3, 0, 7); ctx.fill(); const e = this.scr(this.draft)[1]; if (e && Math.hypot(e.x - q.x, e.y - q.y) > 4) { ctx.beginPath(); ctx.arc(e.x, e.y, 6, 0, 7); ctx.stroke(); } } }
    if (this.meas) this.drawShape(ctx, this.meas, false, W);
    // alerts + paper positions for this symbol
    const key = symKey(this.sym);
    for (const a of S.alerts) if (a.key === key && !a.done) { const y = this.p2y(a.price); if (y == null) continue; ctx.strokeStyle = '#ff9800'; ctx.setLineDash([6, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); ctx.setLineDash([]); tag(ctx, '🔔 ' + fmtP(a.price) + '  ✕', W - 4, y - 9, '#ff9800'); }
    for (const p of S.paper.pos) if (p.key === key) { const y = this.p2y(p.entry); if (y == null) continue; const px = S.last[key] || p.entry, pl = (p.side === 'long' ? 1 : -1) * (px - p.entry) * p.qty; ctx.strokeStyle = p.side === 'long' ? '#26a69a' : '#ef5350'; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); ctx.setLineDash([]); tag(ctx, (p.side === 'long' ? 'LONG ' : 'SHORT ') + (pl >= 0 ? '+' : '') + pl.toFixed(2) + '$', 6, y - 9, p.side === 'long' ? '#26a69a' : '#ef5350', 'left'); }
  }
  drawShape(ctx, d, sel, W, draft) {
    const P = this.scr(d); if (P.some((q) => q.x == null || q.y == null)) return; const a = P[0], b = P[1], base = d.color || '#2962ff', col = d.la != null && d.la < 1 ? hexA(base, d.la) : base, DS = dashOf(d);
    ctx.lineWidth = (d.w || 1.5) + (sel && d.type !== 'rect' ? 1.5 : 0); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.setLineDash(DS); if (sel && d.type !== 'rect') { ctx.shadowColor = col; ctx.shadowBlur = 10; }
    const handles = () => { if (!sel) return; this.hpts(d, P).forEach((q) => { ctx.fillStyle = '#131722'; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, (matchMedia('(pointer:coarse)').matches ? 10 : 6) * (d.type === 'rect' && P.length === 2 && this.hpts(d, P).indexOf(q) > 3 ? 0.8 : 1), 0, 7); ctx.fill(); ctx.stroke(); }); };
    if (d.type === 'hline') { ctx.beginPath(); ctx.moveTo(0, a.y); ctx.lineTo(W, a.y); ctx.stroke(); if (d.pl !== false) tag(ctx, fmtP(d.pts[0].p), W - 4, a.y - 9, base); if (sel) { ctx.fillStyle = '#131722'; ctx.beginPath(); ctx.arc(W / 2, a.y, 5, 0, 7); ctx.fill(); ctx.stroke(); } }
    else if (d.type === 'rect') {
      const l0 = Math.min(a.x, b.x), tp = Math.min(a.y, b.y), w0 = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y), fa = d.fa == null ? 0.14 : d.fa;
      /* v110: مد المستطيل لليسار/لليمين + خطوط مساعدة (منتصف أفقي/رأسي) */
      const l = d.exl ? 0 : l0, w = d.exr ? Math.max(4, W - l) : w0;
      ctx.shadowBlur = 0; ctx.globalAlpha = fa; ctx.fillStyle = d.fc || base; ctx.fillRect(l, tp, w, h); ctx.globalAlpha = 1;
      ctx.lineWidth = d.w == null ? 1.5 : d.w; ctx.setLineDash(DS); ctx.strokeStyle = col; if (ctx.lineWidth > 0) ctx.strokeRect(l, tp, w, h); ctx.setLineDash([]);
      if (d.midh !== false && d.midh != null) { ctx.save(); ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.strokeStyle = hexA(base, .75); ctx.beginPath(); ctx.moveTo(l, tp + h / 2); ctx.lineTo(l + w, tp + h / 2); ctx.stroke(); ctx.restore(); }
      if (d.midv) { ctx.save(); ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.strokeStyle = hexA(base, .75); ctx.beginPath(); ctx.moveTo(l + w / 2, tp); ctx.lineTo(l + w / 2, tp + h); ctx.stroke(); ctx.restore(); }
      if (sel || d.pl) { tag(ctx, fmtP(Math.max(d.pts[0].p, d.pts[1].p)), W - 4, tp, '#2a2e39'); tag(ctx, fmtP(Math.min(d.pts[0].p, d.pts[1].p)), W - 4, tp + h, '#2a2e39'); }
      handles();
    }
    else if (d.type === 'fib' || d.type === 'fibext') {
      const L = fibList(d), x1 = Math.min(a.x, b.x), x2 = d.exr ? W : Math.max(Math.max(a.x, b.x), x1 + 40), p0 = d.pts[0].p, p1 = d.pts[1].p, fa = d.fa == null ? 0.07 : d.fa;
      L.forEach((l, k) => { const f = l.v, y = a.y + (b.y - a.y) * f, pr = p0 + (p1 - p0) * f; ctx.strokeStyle = l.c; ctx.lineWidth = d.w || 1; ctx.setLineDash(DS); ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); ctx.setLineDash([]); if (k < L.length - 1 && fa > 0) { const yn = a.y + (b.y - a.y) * L[k + 1].v; ctx.globalAlpha = fa; ctx.fillStyle = l.c; ctx.fillRect(x1, Math.min(y, yn), x2 - x1, Math.abs(yn - y)); ctx.globalAlpha = 1; } ctx.fillStyle = l.c; ctx.font = '10px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(f + (d.np === false ? '' : ' (' + fmtP(pr) + ')'), x1 + 4, y - 2); });
      if (d.conn !== false) { ctx.strokeStyle = '#787b86'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]); }
      handles();
    }
    else if (d.type === 'brush') { ctx.lineWidth = d.w || 2; ctx.beginPath(); P.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke(); handles(); }
    else if (d.type === 'hray') { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(W, a.y); ctx.stroke(); if (d.pl !== false) tag(ctx, fmtP(d.pts[0].p), W - 4, a.y - 9, base); if (sel) { ctx.fillStyle = '#131722'; ctx.beginPath(); ctx.arc(a.x, a.y, 5, 0, 7); ctx.fill(); ctx.stroke(); } }
    else if (d.type === 'vline') { ctx.beginPath(); ctx.moveTo(a.x, 0); ctx.lineTo(a.x, 4000); ctx.stroke(); if (sel) { ctx.fillStyle = '#131722'; ctx.beginPath(); ctx.arc(a.x, 40, 5, 0, 7); ctx.fill(); ctx.stroke(); } }
    else if (this.isLineT(d.type)) {
      const L = this.lines(d, P, W); ctx.beginPath(); L.forEach((q) => { ctx.moveTo(q[0], q[1]); ctx.lineTo(q[2], q[3]); }); ctx.stroke();
      if (d.type === 'channel') { ctx.globalAlpha = d.fa == null ? 0.1 : d.fa; ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]); ctx.lineTo(L[0][2], L[0][3]); ctx.lineTo(L[1][2], L[1][3]); ctx.lineTo(L[1][0], L[1][1]); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; if (d.mid !== false) { ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo((L[0][0] + L[1][0]) / 2, (L[0][1] + L[1][1]) / 2); ctx.lineTo((L[0][2] + L[1][2]) / 2, (L[0][3] + L[1][3]) / 2); ctx.stroke(); ctx.setLineDash([]); } }
      if (d.type === 'arrow') { const ang = Math.atan2(b.y - a.y, b.x - a.x); ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - 14 * Math.cos(ang - 0.4), b.y - 14 * Math.sin(ang - 0.4)); ctx.lineTo(b.x - 14 * Math.cos(ang + 0.4), b.y - 14 * Math.sin(ang + 0.4)); ctx.closePath(); ctx.fill(); }
      handles();
    }
    else if (d.type === 'pos') {
      const c = P[2] || { x: b.x, y: a.y }, x1 = Math.min(a.x, b.x), w = Math.max(Math.abs(b.x - a.x), 30), tp = d.pts[1].p, ep = d.pts[0].p, sp = (d.pts[2] || this.third(d)).p, long = tp >= ep;
      const rr = Math.abs(tp - ep) / Math.max(Math.abs(ep - sp), 1e-12), pc = (v) => ((v - ep) / ep * 100 >= 0 ? '+' : '') + ((v - ep) / ep * 100).toFixed(2) + '%';
      ctx.globalAlpha = d.fa == null ? 0.2 : d.fa; ctx.fillStyle = '#26a69a'; ctx.fillRect(x1, Math.min(a.y, b.y), w, Math.abs(b.y - a.y)); ctx.fillStyle = '#ef5350'; ctx.fillRect(x1, Math.min(a.y, c.y), w, Math.abs(c.y - a.y)); ctx.globalAlpha = 1;
      /* v110: كل خط في الصفقة لوحده (هدف/دخول/وقف) */
      ctx.lineWidth = 1.2; if (d.ltp !== false) { ctx.strokeStyle = '#26a69a'; ctx.strokeRect(x1, Math.min(a.y, b.y), w, Math.abs(b.y - a.y)); }
      if (d.lsl !== false) { ctx.strokeStyle = '#ef5350'; ctx.strokeRect(x1, Math.min(a.y, c.y), w, Math.abs(c.y - a.y)); }
      if (d.lin !== false) { ctx.strokeStyle = '#b2b5be'; ctx.beginPath(); ctx.moveTo(x1, a.y); ctx.lineTo(x1 + w, a.y); ctx.stroke(); }
      if (d.ltp !== false) tag(ctx, (long ? 'LONG ' : 'SHORT ') + 'RR 1:' + rr.toFixed(1) + ' | TP ' + fmtP(tp) + ' (' + pc(tp) + ')', x1, Math.min(a.y, b.y) - 11, '#26a69a', 'left');
      if (d.lsl !== false) tag(ctx, 'SL ' + fmtP(sp) + ' (' + pc(sp) + ')', x1, Math.max(a.y, c.y) + 11, '#ef5350', 'left');
      P[0] = a; P[1] = { x: x1 + w, y: b.y }; if (P[2]) P[2] = { x: x1 + w, y: c.y }; handles();
    }
    else if (d.type === 'measure') {
      const dp = d.pts[1].p - d.pts[0].p, pct = dp / d.pts[0].p * 100, up = dp >= 0, c = up ? '38,166,154' : '239,83,80';
      const i0 = this.idxOfTime(d.pts[0].t), i1 = this.idxOfTime(d.pts[1].t), bars = Math.round(i1 - i0), secs = Math.abs(d.pts[1].t - d.pts[0].t);
      ctx.fillStyle = `rgba(${c},.18)`; ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y)); ctx.strokeStyle = `rgba(${c},.9)`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      const dur = secs >= 86400 ? (secs / 86400).toFixed(1) + ' يوم' : secs >= 3600 ? (secs / 3600).toFixed(1) + ' ساعة' : Math.round(secs / 60) + ' دقيقة';
      if (d.nolbl !== true) tag(ctx, `${dp >= 0 ? '+' : ''}${fmtP(dp)} (${pct.toFixed(2)}%) | ${Math.abs(bars)} شمعة | ${dur}`, (a.x + b.x) / 2, Math.min(a.y, b.y) - 12, up ? '#26a69a' : '#ef5350', 'center');
    }
    else if (d.type === 'text') {
      /* v108: النص بيترسم حسب موضعه (داخل/فوق/تحت/يمين/شمال) ومحاذاته، والحجم من إعدادات الرسم */
      const B = this.tbox(d); if (!B || B.off) { ctx.shadowBlur = 0; ctx.setLineDash([]); return; }
      if (d.nobg !== true) { ctx.fillStyle = 'rgba(19,23,34,.8)'; ctx.fillRect(B.x, B.y, B.w, B.h); ctx.strokeStyle = col; ctx.lineWidth = sel ? 2 : 1; ctx.strokeRect(B.x, B.y, B.w, B.h); }
      else if (sel) { ctx.setLineDash([4, 3]); ctx.strokeStyle = hexA(base, 0.75); ctx.lineWidth = 1; ctx.strokeRect(B.x, B.y, B.w, B.h); ctx.setLineDash([]); }
      const al = d.tal || 'center';
      const tcol = d.tc || col;
      ctx.fillStyle = tcol; ctx.textAlign = al === 'left' ? 'left' : al === 'right' ? 'right' : 'center'; ctx.textBaseline = 'middle';
      const tx = al === 'left' ? B.x + B.pad : al === 'right' ? B.x + B.w - B.pad : B.x + B.w / 2;
      ctx.fillText(B.txt != null ? B.txt : (d.text || ''), tx, B.y + B.h / 2);
      /* نص صغير جدا (1px) ما يضيعش: نقطة مرساة رفيعة على مكان النص */
      if (B.fs < 8) { ctx.fillStyle = hexA(base, 0.9); ctx.beginPath(); ctx.arc(B.a.x, B.a.y, 2.5, 0, 7); ctx.fill(); }
    }
    ctx.shadowBlur = 0; ctx.setLineDash([]);
    if (d.pl && (d.type === 'trend' || d.type === 'ray' || d.type === 'arrow' || d.type === 'channel' || d.type === 'fork')) P.slice(0, d.type === 'channel' || d.type === 'fork' ? 3 : 2).forEach((q, k) => tag(ctx, fmtP(d.pts[k].p), q.x, q.y - 14, base, 'center'));
    if (d.label && d.type !== 'text' && !NOLBL.has(d)) {
      const q = this.labelPos(d, P, W);
      if (q) {
        /* v128: عنوان الرسمة يفضل ظاهر عند الحد ما دام جزء من الرسمة ظاهر — يتزحزح لجوه بدل ما يختفي */
        const sz = this.plotSize();
        if (P.some((v) => v.x >= 0 && v.x <= sz.w)) { q.x = Math.min(Math.max(q.x, 6), sz.w - 6); q.y = Math.min(Math.max(q.y, 10), sz.h - 10); plainText(ctx, d.label, q.x, q.y, base, q.al); }
      }
    }
  }
  dispose() { this.alive = false; cancelAnimationFrame(this.raf); this.stopLive(); this.exitReplay(true); this.ro.disconnect(); this.chart.remove(); ['rsi', 'macd', 'stoch', 'atr'].forEach((k) => this['ch_' + k] && this['ch_' + k].remove()); this.el.remove(); }
}
/* v127: حدود مساحة الشارت وقت الرسم.
   v125 كان بيسقط أي نص مش داخل بالكامل، فالنص اللي عدّى الحد كان يختفي.
   v127: المرساة جوه الشارت = النص يتزحزح لجوه ويترسم كامل؛ المرساة برّه الشارت = ما يترسمش. */
let CLIPW = 0, CLIPH = 0;
let NOLBL = new Set();
function fitText(ctx, t, maxW) {
  if (!t || maxW <= 0) return '';
  if (ctx.measureText(t).width <= maxW) return t;
  let s = t;
  while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
  return s + '…';
}
function clampTxt(ax, ay, x0, y0, w, h) {
  if (CLIPW <= 8 || CLIPH <= 8) return { x: x0, y: y0 };
  if (!(ax >= 0 && ay >= 0 && ax <= CLIPW && ay <= CLIPH)) return null;
  return { x: Math.min(Math.max(x0, 2), Math.max(2, CLIPW - 2 - w)), y: Math.min(Math.max(y0, 2), Math.max(2, CLIPH - 2 - h)) };
}
function tag(ctx, t, x, y, col, al = 'right') {
  ctx.font = '600 11px sans-serif';
  const w = ctx.measureText(t).width + 10;
  const x0 = al === 'right' ? x - w : al === 'center' ? x - w / 2 : x;
  const c = clampTxt(x, y, x0, y - 8, w, 17);
  if (!c) return;
  ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(c.x, c.y, w, 17, 4) : ctx.rect(c.x, c.y, w, 17); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(t, c.x + 5, c.y + 8.5);
}
/* v111: نص عادي من غير صندوق — زي تريدنج فيو (بحد رفيع غامق للقراءة فوق الشموع) */
function plainText(ctx, t, x, y, col, al = 'center') {
  if (!t) return;
  ctx.save();
  ctx.font = '600 12px sans-serif';
  const tw = ctx.measureText(t).width;
  const x0 = al === 'left' ? x : al === 'right' ? x - tw : x - tw / 2;
  /* v127: مرساة جوه الشارت = يتزحزح لجوه ويظهر؛ مرساة برّه = ما يترسمش */
  /* v128: النص الأطول من الشارت يتقصّر بـ«…» بدل ما يتقص على الحرف */
  const tt = CLIPW > 8 ? fitText(ctx, t, CLIPW - 10) : t;
  const tw2 = tt === t ? tw : ctx.measureText(tt).width;
  const x1 = al === 'left' ? x : al === 'right' ? x - tw2 : x - tw2 / 2;
  const c = clampTxt(x, y, x1, y - 8, tw2, 16);
  if (!c) { ctx.restore(); return; }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,12,18,.85)'; ctx.lineJoin = 'round';
  ctx.strokeText(tt, c.x, c.y + 8);
  ctx.fillStyle = col; ctx.fillText(tt, c.x, c.y + 8);
  ctx.restore();
}
function segDist(px, py, x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy; let t = l ? ((px - x1) * dx + (py - y1) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)); }

/* ---------------- app wiring ---------------- */
/* v153: الإعدادات بتتقري من الستور بعد ما الهوية تتحدد (المفاتيح بقت مربوطة بالحساب من v148) */
window.__smccPrefs = function () {
  try {
    S.magnet = store.get('magnet', S.magnet);
    S.color = store.get('color', S.color);
    S.ind = store.get('ind', S.ind); normInd();   /* v194: تطبيع بعد أي قراءة من التخزين */
    S.smc = store.get('smc', S.smc);
    S.watch = store.get('watch', S.watch);
    S.alerts = store.get('alerts', S.alerts);
    S.paper = store.get('paper', S.paper);
    S.hideDr = !!store.get('hideDr', S.hideDr);
    const mg = document.getElementById('sbMag');
    if (mg) { const m = magMode(); mg.classList.toggle('on', m !== 'off'); mg.classList.toggle('magweak', m === 'weak'); mg.title = 'المغناطيس: ' + MAG_LBL[m] + ' (دوس تبدّل)'; }
    S.panes.forEach((p) => { try { p.refreshInd(); } catch (e) {} try { p.runSMC(); } catch (e) {} p.sig = null; });
    try { renderWatch(); } catch (e) {}
  } catch (e) {}
};
function saveCfg() { store.set('cfg', S.panes.map((p) => ({ sym: p.sym, tf: p.tf })).concat(S.cfg.slice(S.panes.length))); S.cfg = store.get('cfg', S.cfg); }
function endTool() { setTool('select'); }
function setTool(t) { S.tool = t; updateHint(); $$('#tools [data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === t)); S.panes.forEach((p) => { p.draft = null; p.cur = null; p.curSet = false; p.sig = null; }); }
function syncSel() { updateHint(); const p = S.act; $('#delBtn') && ($('#delBtn').style.opacity = p && p.sel ? 1 : 0.4); if (p && p.sel && p.sel.color) $('#colorIn').value = toHex(p.sel.color); }
function toHex(c) { return /^#[0-9a-f]{6}$/i.test(c) ? c : '#2962ff'; }
function buildTools() {
  const n = $('#tools'); n.innerHTML = '';
  const mkTool = ([k, t], lab) => { const b = document.createElement('button'); b.dataset.tool = k; b.title = t; b.innerHTML = `<svg viewBox="0 0 24 24">${SVG[k]}</svg>${lab ? `<i>${t}</i>` : ''}`; b.onclick = () => { const p = S.act; if (p && p.rp && p.rp.state === 'pick') return; setTool(k); if (matchMedia('(pointer:coarse)').matches && k !== 'select') setDrawOpen(false); }; return b; };
  const T = Object.fromEntries(TOOLS);
  n.appendChild(mkTool(['select', T.select]));
  const body = document.createElement('div'); body.id = 'drawBody';
  const secs = [];
  [['خطوط', 'خطوط', ['trend', 'brush', 'ray', 'arrow', 'hline', 'hray', 'vline']], ['قنوات وPitchfork', 'قنوات', ['channel', 'fork']], ['فيبوناتشي', 'فيبو', ['fib', 'fibext']], ['أشكال', 'أشكال', ['rect']], ['صفقة وقياس', 'صفقة', ['pos', 'measure']], ['نص وتنبيه', 'نص', ['text', 'alert']]].forEach(([title, sh, ks]) => {
    const sec = document.createElement('div'); sec.className = 'dsec'; const h = document.createElement('button'); h.className = 'dst'; h.innerHTML = `<b>▸</b><span class="f">${title}</span><span class="shl">${sh}</span>`; h.title = title; const g = document.createElement('div'); g.className = 'dgrid'; ks.forEach((k) => g.appendChild(mkTool([k, T[k]], true)));
    h.onclick = () => { const o = !sec.classList.contains('o'); sec.classList.toggle('o', o); h.firstChild.textContent = o ? '▾' : '▸'; n.classList.toggle('open', secs.some((x) => x.classList.contains('o'))); };
    sec.appendChild(h); sec.appendChild(g); body.appendChild(sec); secs.push(sec); });
  n.appendChild(body);
  window.setDrawOpen = (o) => { if (!o) secs.forEach((x) => { x.classList.remove('o'); x.firstChild.firstChild.textContent = '▸'; }); n.classList.toggle('open', secs.some((x) => x.classList.contains('o'))); };
  n.insertAdjacentHTML('beforeend', '<div class="sep"></div>');
  const mg = document.createElement('button'); mg.id = 'sbMag'; mg.innerHTML = `<svg viewBox="0 0 24 24">${SVG.magnet}</svg>`;
  const paintMg = () => { const m = magMode(); mg.title = 'المغناطيس: ' + MAG_LBL[m] + ' (دوس تبدّل)'; mg.classList.toggle('on', m !== 'off'); mg.classList.toggle('magweak', m === 'weak'); };
  paintMg(); mg.onclick = () => { magCycle(); paintMg(); }; n.appendChild(mg);
  const ci = document.createElement('input'); ci.type = 'color'; ci.id = 'colorIn'; ci.value = S.color; ci.title = 'لون الرسم'; ci.oninput = () => { S.color = ci.value; store.set('color', S.color); const p = S.act; if (p && p.sel) { p.sel.color = ci.value; p.saveDr(); p.sig = null; } }; n.appendChild(ci);
  [['undo', 'تراجع (Ctrl+Z)', () => { const p = S.act; if (!p) return; const before = p.drawings.length; p.undoRedo(-1); toast(p.drawings.length !== before || p.hist && p.hi >= 0 ? 'تراجع ✓' : 'مفيش حاجة تتراجع'); }],
   ['redo', 'إعادة (Ctrl+Y)', () => { const p = S.act; if (!p) return; const before = p.drawings.length; p.undoRedo(1); toast(p.drawings.length !== before ? 'إعادة ✓' : 'مفيش حاجة تتكرر'); }],
   ['eye', 'إخفاء/إظهار الرسومات (مناطق SMC والمؤشرات بتفضل ظاهرة)', (b) => { S.hideDr = !S.hideDr; try { store.set('hideDr', S.hideDr); } catch (e) {} b.classList.toggle('on', S.hideDr); S.panes.forEach((q) => (q.sig = null)); toast(S.hideDr ? 'الرسومات مخفية — مناطق SMC والمؤشرات لسه ظاهرة' : 'الرسومات ظاهرة تاني'); }]].forEach(([k, t, f]) => { const b = document.createElement('button'); b.title = t; b.innerHTML = `<svg viewBox="0 0 24 24">${SVG[k]}</svg>`; b.onclick = () => f(b); n.appendChild(b); });
  const del = document.createElement('button'); del.id = 'delBtn'; del.title = 'حذف المحدد (Delete)'; del.innerHTML = `<svg viewBox="0 0 24 24">${SVG.trash}</svg>`; del.style.opacity = 0.4; del.onclick = () => S.act && S.act.delSel(); n.appendChild(del);
  const clr = document.createElement('button'); clr.title = 'مسح كل الرسومات'; clr.textContent = '✕'; clr.style.color = '#ef5350'; clr.onclick = () => S.act && S.act.clearAll(); n.appendChild(clr);
  /* v82: «مسح الكل» في الشريط الجانبي (طلب المستخدم) — أيقونة + ليبل، بتأكيد قبل التنفيذ */
  if (!document.getElementById('clrAllBtn')) { const ca = document.createElement('button'); ca.id = 'clrAllBtn'; ca.type = 'button'; ca.title = 'مسح كل الرسومات على الرمز الحالي (بيتأكد الأول)';
    ca.innerHTML = `<svg viewBox="0 0 24 24">${SVG.trash}</svg><i>مسح الكل</i>`;
    ca.onclick = (e) => { e.preventDefault(); e.stopPropagation(); if (S.act) S.act.clearAll(); };
    n.appendChild(ca); }
  n.insertAdjacentHTML('beforeend', '<div class="sep"></div>');
  const fit = document.createElement('button'); fit.title = 'إعادة ضبط العرض'; fit.innerHTML = `<svg viewBox="0 0 24 24">${SVG.fit}</svg>`; fit.onclick = () => { const p = S.act; if (!p) return; const n2 = p.data.length; p.chart.priceScale('right').applyOptions({ autoScale: true }); p.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n2 - 120), to: n2 + 8 }); }; n.appendChild(fit);
  setTool('select');
}
function buildTfs() {
  const n = $('#tfs'); n.innerHTML = '';
  const b = document.createElement('button'); b.className = 'tb'; b.id = 'tfBtn'; b.title = 'الفريم الزمني';
  const m = document.createElement('div'); m.id = 'tfMenu'; m.hidden = true;
  Object.keys(TFS).forEach((tf) => { const it = document.createElement('button'); it.dataset.tf = tf; it.textContent = tf; it.onclick = () => { m.hidden = true; S.act && S.act.setTf(tf); }; m.appendChild(it); });
  document.body.appendChild(m);
  b.onclick = (e) => { e.stopPropagation(); const r = b.getBoundingClientRect(); m.style.top = (r.bottom + 4) + 'px'; m.style.left = Math.max(4, Math.min(r.left, window.innerWidth - 130)) + 'px'; m.hidden = !m.hidden; };
  document.addEventListener('click', (e) => { if (!m.hidden && !m.contains(e.target) && e.target !== b) m.hidden = true; });
  n.appendChild(b);
}
function refreshTop() {
  const p = S.act; if (!p) return;
  { const sl = $('#symLabel'); const sd = symDisp(p.sym); sl.textContent = sd; sl.classList.toggle('lg', sd.length > 7); const _sb = $('#btnSym'); if (_sb) _sb.classList.toggle('long', sd.length > 10); } { const vt = $('#venTag'); if (vt) { const vx = venueOf(p.sym); const sh = vx === 'binance' || vx === 'yahoo' ? '' : (VEN_SHORT[vx] || ''); vt.textContent = sh; vt.hidden = !sh; vt.title = sh ? 'البيانات من ' + VEN[vx] : ''; } }
  { const tb = $('#tfBtn'); if (tb) tb.textContent = p.tf + ' \u25be'; const tm = $('#tfMenu'); if (tm) $$('#tfMenu button').forEach((x) => x.classList.toggle('on', x.dataset.tf === p.tf)); }
  $$('#layouts .tb').forEach((b) => b.classList.toggle('on', +b.dataset.l === S.layout)); $('#btnSMC').classList.toggle('on', S.smc.on);
  $$('.wrow').forEach((r) => r.classList.toggle('cur', r.dataset.k === symKey(p.sym)));
  p.updateHtf(); syncSel(); renderPaper(); renderAlerts();
}
function buildPanes() {
  const old = S.panes; const want = S.layout;
  while (old.length > want) old.pop().dispose();
  $('#panes').className = 'l' + want;
  for (let i = old.length; i < want; i++) { const p = new Pane(S.cfg[i] || { sym: { k: 'c', s: 'BTCUSDT' }, tf: '1h' }, i); old.push(p); p.drawings = p.ldDr(p.sym); p.load(); }
  S.act = null; old[0].setActive(); old.forEach((p) => p.resize()); saveCfg();
}
function setLayout(l) { S.layout = l; store.set('layout', l); buildPanes(); }

/* modals */
/* v112: عنصر جديد لكل مودال — عشان مستمعين الأحداث ما يتراكموش كل مرة (كان بيخلي زرار القالب يتنفّذ مرتين) */
function modal(html, onMount) {
  const old = document.getElementById('modalBox');
  const box = document.createElement('div'); box.className = 'box'; box.id = 'modalBox';
  box.innerHTML = html;
  if (old && old.parentNode) old.parentNode.replaceChild(box, old); else document.getElementById('modal').appendChild(box);
  document.getElementById('modal').hidden = false;
  onMount && onMount(box);
}
function closeModal() { $('#modal').hidden = true; }
/* v108: تأكيد جوه التطبيق — confirm() بيرجّع false في WebView تطبيق أندرويد فمكانش ينفع يأكد حاجة */
function uiConfirm(title, msg, okText, onYes) {
  modal(`<div class="mh"><b>${title}</b><span style="flex:1"></span><button class="btn" id="ucNo">إلغاء</button></div><div class="mb"><div class="tg"><span>${msg}</span></div><div class="tg"><span></span><button class="btn s" id="ucYes">${okText || 'تم'}</button></div></div>`, (bx) => {
    const no = bx.querySelector('#ucNo'), yes = bx.querySelector('#ucYes');
    if (no) no.onclick = closeModal;
    if (yes) yes.onclick = () => { closeModal(); try { onYes && onYes(); } catch (e) {} };
  });
}
$('#modal').addEventListener('pointerdown', (e) => { if (e.target.id === 'modal') closeModal(); });
const STOCKS = [['AAPL', 'Apple'], ['MSFT', 'Microsoft'], ['GOOGL', 'Alphabet'], ['AMZN', 'Amazon'], ['NVDA', 'Nvidia'], ['TSLA', 'Tesla'], ['META', 'Meta'], ['NFLX', 'Netflix'], ['AMD', 'AMD'], ['^GSPC', 'S&P 500'], ['^IXIC', 'Nasdaq'], ['^DJI', 'Dow Jones'], ['COMI.CA', 'CIB مصر (EGX)'], ['HRHO.CA', 'هيرميس (EGX)'], ['TMGH.CA', 'طلعت مصطفى (EGX)'], ['EAST.CA', 'الشرقية للدخان (EGX)'], ['SWDY.CA', 'السويدي (EGX)'], ['ORAS.CA', 'أوراسكوم (EGX)'], ['ABUK.CA', 'أبوقير للأسمدة (EGX)'], ['FWRY.CA', 'فوري (EGX)'], ['ETEL.CA', 'المصرية للاتصالات (EGX)'], ['EFIH.CA', 'إي فاينانس (EGX)'], ['PHDC.CA', 'بالم هيلز (EGX)'], ['MNHD.CA', 'مدينة نصر (EGX)'],
  /* v133: صناديق مؤشرات شائعة (الذهب ليه قائمة خاصة فوق) */
  ['SPY', 'SPDR S&P 500 ETF'], ['QQQ', 'Invesco Nasdaq 100 ETF'], ['VOO', 'Vanguard S&P 500 ETF'],
  ['IWM', 'iShares Russell 2000 ETF'], ['DIA', 'SPDR Dow Jones ETF'], ['GLD', 'SPDR Gold Shares ETF'],
  ['SLV', 'iShares Silver ETF'], ['TLT', 'iShares 20y Treasury ETF'], ['USO', 'United States Oil ETF']];
let universe = null;
/* v155: الرموز اللي فشل تحميل بياناتها بنعلّمها في البحث بدل ما المستخدم يختارها ويقع في شارت ميت */
let _badSym = null;
function badMap() { if (_badSym) return _badSym; try { _badSym = store.get('badSym', {}) || {}; } catch (e) { _badSym = {}; } return _badSym; }
function markBadSym(sym) { try { const m = badMap(), k = symKey(sym), e = m[k] || {}; const n = (e.n || 0) + 1; if (n < 2) { m[k] = { t: e.t || Date.now(), n: n }; store.set('badSym', m); return; } m[k] = { t: Date.now(), n: n }; store.set('badSym', m); } catch (e) {} }
function clearBadSym(sym) { try { const m = badMap(), k = symKey(sym); if (m[k]) { delete m[k]; store.set('badSym', m); } } catch (e) {} }
function isBadSym(sym) { try { const m = badMap(), k = symKey(sym), e = m[k]; if (!e) return false; const t = e.t || e; if (Date.now() - t > 14 * 86400000) { delete m[k]; store.set('badSym', m); return false; } return (e.n || 1) >= 2; } catch (e) { return false; } }
async function loadUniverse() {
  if (universe) return universe;
  try { const a = await binGet('/api/v3/ticker/price'); universe = a.map((x) => x.symbol).filter((s) => /(USDT|USDC|FDUSD|BTC|ETH|BNB|EUR|TRY|BRL|TUSD)$/.test(s) && !/(UP|DOWN|BULL|BEAR)(USDT)$/.test(s)); universe.sort((a, b) => (b.endsWith('USDT') - a.endsWith('USDT')) || a.localeCompare(b)); } catch (e) { universe = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT']; toast('تعذر تحميل كل العملات، عرض مختصر'); }
  return universe;
}
async function openSearch(onPick) {
  modal(`<div class="mh"><input id="q" class="in" placeholder="ابحث: BTC, ETHUSDT, AAPL, SPY, ذهب ..." autofocus><button class="btn" id="qc">✕</button></div><div class="mb" id="ql"><div class="muted">جاري تحميل الرموز من Binance + Bybit + OKX + Gate...</div></div>`, async (bx) => {
    $('#qc').onclick = closeModal;
    const q = $('#q'); q.focus();
    const pick = (sym) => { closeModal(); (onPick || ((s) => S.act.setSymbol(s)))(sym); };
    const box = () => $('#ql');
    let uni = [], ys = [], ysQ = '', ysFor = '', db = null;
    const row = (a, b, sym, tag) => { const bad = isBadSym(sym); const r = document.createElement('div'); r.className = 'srow' + (bad ? ' bad' : ''); r.innerHTML = `<span><b>${a}</b> <small>${b}</small></span>${bad ? '<em class="vtag warn">⚠ مفيش بيانات</em>' : ''}${tag ? `<em class="vtag">${tag}</em>` : ''}`; r.onclick = () => pick(sym); box().appendChild(r); };
    /* v133: الذهب على Binance = PAXG / XAUT. GC=F و XAUUSD=X من Yahoo (متأخر) كخيار تاني */
    const GOLD = [['PAXGUSDT', 'ذهب PAXG · Binance', { k: 'c', s: 'PAXGUSDT' }], ['XAUTUSDT', 'ذهب XAUT · Binance', { k: 'c', s: 'XAUTUSDT' }], ['GC=F', 'ذهب COMEX · Yahoo (متأخر)', { k: 's', s: 'GC=F' }], ['XAUUSD=X', 'ذهب فوري · Yahoo (متأخر)', { k: 's', s: 'XAUUSD=X' }]];
    /* v133: أسهم وصناديق مرمّزة — Binance بيستخدم لاحقة B (AAPLB, TSLAB, SPYB)،
       Bybit لاحقة X (AAPLX)، Gate لاحقة X أو ON (AAPLON). الذهب على Binance = PAXG / XAUT */
    const TICK = new Set(['AAPL', 'TSLA', 'NVDA', 'AMZN', 'GOOGL', 'META', 'MSFT', 'NFLX', 'AMD', 'AVGO', 'INTC', 'ORCL', 'CRM', 'ADBE', 'PYPL', 'BABA', 'SHOP', 'SNOW', 'UBER', 'ABNB', 'PLTR', 'COIN', 'MSTR', 'HOOD', 'CRCL', 'SOFI', 'RIVN', 'LCID', 'GME', 'AMC', 'MRNA', 'PFE', 'JPM', 'BAC', 'KO', 'WMT', 'XOM', 'CVX', 'DIS', 'SPY', 'QQQ', 'DIA', 'IWM', 'VOO', 'GLD', 'SLV', 'TLT', 'SMH', 'ARKK', 'IBIT', 'FBTC', 'ETHA']);
    const NAME = { AAPL: 'Apple', TSLA: 'Tesla', NVDA: 'Nvidia', AMZN: 'Amazon', GOOGL: 'Alphabet', META: 'Meta', MSFT: 'Microsoft', NFLX: 'Netflix', AMD: 'AMD', AVGO: 'Broadcom', INTC: 'Intel', ORCL: 'Oracle', CRM: 'Salesforce', ADBE: 'Adobe', PYPL: 'PayPal', BABA: 'Alibaba', PLTR: 'Palantir', COIN: 'Coinbase', MSTR: 'MicroStrategy', HOOD: 'Robinhood', CRCL: 'Circle', SPY: 'S&P 500 ETF', QQQ: 'Nasdaq 100 ETF', DIA: 'Dow ETF', IWM: 'Russell 2000 ETF', GLD: 'Gold ETF', SLV: 'Silver ETF', TLT: 'Treasury 20y ETF', SMH: 'Semis ETF', IBIT: 'Bitcoin ETF' };
    const tokInfo = (b) => { for (const sfx of ['ON', 'X', 'B']) { if (b.length > sfx.length + 1 && b.endsWith(sfx) && TICK.has(b.slice(0, -sfx.length))) return b.slice(0, -sfx.length); } return null; };
    /* v140: طبقة تحويل الأسماء — XAUUSD / «ذهب» / US100 / EURUSD تتحوّل لرمز يشتغل فعلًا */
    const draw = () => {
      const raw = q.value.trim(), t = raw.toUpperCase(), L = box(); L.innerHTML = '';
      const seen = new Set(); const rows = [];
      const add = (a, b, sym, tag, pri) => { const k = symKey(sym); if (seen.has(k)) return; if (!t && isBadSym(sym)) return; seen.add(k); rows.push({ a, b, sym, tag, pri: pri || 0, bad: isBadSym(sym) }); };
      const AL = aliasRows(raw);
      AL.forEach((x) => add(x.disp, x.label, x.sym, x.tag, 1));
      if (!t || /ذهب|دهب|GOLD|XAU/.test(t)) GOLD.forEach(([a, b, sym]) => add(a, b, sym));
      const cr = uni.filter((e) => { if (!t) return true; if (e[0].includes(t) || e[2].includes(t)) return true; const ti = tokInfo(e[0]); return !!ti && ((NAME[ti] || '') + ' ' + ti).toUpperCase().includes(t); }).slice(0, 50);
      cr.forEach((e) => { const ti = tokInfo(e[0]); add(symDisp({ k: 'c', s: e[2], x: e[1] }), (ti ? 'سهم/صندوق مرمّز · ' + (NAME[ti] || ti) + ' · ' : 'كريبتو · ') + VEN[e[1]], { k: 'c', s: e[2], x: e[1] }); });
      STOCKS.filter(([s, n]) => !t || s.includes(t) || n.toUpperCase().includes(t)).forEach(([s, n]) => add(s, (s.endsWith('.CA') || s === 'GC=F' || s === 'XAUUSD=X' || s[0] === '^' ? 'سوق · ' : 'سهم/ETF · ') + n, { k: 's', s }));
      if (ysFor === raw) ys.slice(0, 8).forEach((x) => add(x.symbol, (x.type === 'ETF' ? 'ETF · ' : x.type === 'INDEX' ? 'مؤشر · ' : x.type === 'FUTURE' ? 'عقود · ' : 'سهم · ') + (x.name || ''), { k: 's', s: x.symbol }, x.exch || ''));
      if (t && /^[A-Z0-9.\-^=]{1,20}$/.test(t) && !AL.some((x) => symNorm(x.disp) === symNorm(t) || symNorm(x.disp).replace(/[\/\-_.]/g, '') === symNorm(t)) && !uni.find((e) => e[2] === t) && !STOCKS.find(([s]) => s === t) && !ys.find((x) => x.symbol === t)) add(t, 'افتح من Yahoo', { k: 's', s: t });
      /* v140: الاسم اللي المستخدم كتبه بالحرف (GC=F / AAPL / BTCUSDT) يظهر الأول */
      const tt = symNorm(t);
      /* v153: الترتيب — رمز مطابق قابل للتداول عندنا الأول، وبعده الكريبتو، وبعده الأسهم،
         وأدوات Yahoo (زي ETH أو عقود الذهب) في الآخر عشان ما تسبقش ETHUSDT */
      const isY = (r) => r.sym.k === 's' && !STOCKS.find(([ss]) => ss === r.sym.s);
      const rk = (r) => {
        const exact = symNorm(r.a) === tt;
        if (r.bad) return 9;
        if (r.sym.k === 'c' && r.sym.s === tt + 'USDT') return 0;   /* ETH → ETHUSDT الأول */
        if (exact && !isY(r)) return 1;
        if (r.sym.k === 'c' && /USDT$/.test(r.sym.s)) return exact ? 1 : 2;
        if (!isY(r)) return 3;
        return exact ? 4 : 5;
      };
      rows.sort((x, y) => rk(x) - rk(y));
      rows.forEach((r) => row(r.a, r.b, r.sym, r.tag));
      if (!L.children.length) L.innerHTML = '<div class="muted">الرمز غير معروف — جرّب XAUUSD أو US100 أو اكتب اسم المعدن بالعربي (ذهب، فضة، نفط)</div>';

      else if (cr.length === 50) L.insertAdjacentHTML('beforeend', `<div class="muted">${uni.length} عملة من 4 منصات · اكتب أكتر للتصفية</div>`);
    };
    q.oninput = () => {
      draw();
      clearTimeout(db); const t = q.value.trim();
      if (t.length < 2 || /[^\x00-\x7F]/.test(t)) { ys = []; ysFor = ''; return; }
      db = setTimeout(async () => { if (t === ysQ) return; ysQ = t; const r = await yahooSearch(t); if (ysQ === t) { ys = r; ysFor = t; draw(); } }, 320);
    };
    draw();
    /* v133: نتائج Binance تظهر فورًا (طلب واحد)، وبعدها تتوسّع للمنصات التانية */
    try { const fast = await loadUniverse(); if (fast && fast.length) { uni = fast.map((s) => [s.replace(/(USDT|USDC|FDUSD|TUSD)$/, ''), 'binance', s]); draw(); } } catch (e) {}
    const all = await loadUniverseAll();
    if (all && all.length) { uni = all; draw(); }
  });
}
function openInd(tab) {
  const I = S.ind, M = S.smc, C = I.c;
  const N = (label, key, min, max, step) => ({ t: 'n', label, key, min, max, step }), K = (label, key) => ({ t: 'c', label, key }), WD = N('سمك الخط', 'w', 0.5, 6, 0.5);
  const maF = [{ t: 's', label: 'النوع', key: 'type', opts: [['ema', 'EMA'], ['sma', 'SMA']] }, N('الفترة', 'len', 2, 500, 1), K('اللون', 'color'), WD];
  const SC = [
    ...[0, 1, 2].map((i) => ({ id: 'ma' + i, name: 'متوسط متحرك ' + (i + 1), get: () => I.ma[i], on: () => I.ma[i].on, set: (v) => { I.ma[i].on = v; }, def: MADEF[i], f: maF, store: 'ind' })),
    { id: 'boll', name: 'Bollinger Bands', f: [N('الفترة', 'len', 2, 200, 1), N('الانحراف', 'mult', 0.5, 5, 0.1), K('لون الحدود', 'color'), K('لون الوسط', 'mid'), WD] },
    { id: 'vol', name: 'الفوليوم', f: [K('لون الصاعد', 'up'), K('لون الهابط', 'dn'), N('الشفافية', 'a', 0.1, 1, 0.05)] },
    { id: 'rsi', name: 'RSI', f: [N('الفترة', 'len', 2, 100, 1), K('اللون', 'color'), WD, N('تشبع شراء', 'ob', 50, 95, 1), N('تشبع بيع', 'os', 5, 50, 1)] },
    { id: 'macd', name: 'MACD', f: [N('سريع', 'f', 2, 100, 1), N('بطيء', 's', 3, 200, 1), N('إشارة', 'sg', 2, 50, 1), K('لون MACD', 'cm'), K('لون الإشارة', 'cs'), K('هيستوجرام صاعد', 'up'), K('هيستوجرام هابط', 'dn'), WD] },
    { id: 'stoch', name: 'Stochastic', f: [N('الفترة %K', 'len', 2, 100, 1), N('تنعيم K', 'sk', 1, 20, 1), N('تنعيم D', 'sd', 1, 20, 1), K('لون K', 'ck'), K('لون D', 'cd'), WD, N('أعلى', 'ob', 50, 99, 1), N('أدنى', 'os', 1, 50, 1)] },
    { id: 'atr', name: 'ATR', f: [N('الفترة', 'len', 2, 100, 1), K('اللون', 'color'), WD] },
    { id: 'vwap', name: 'VWAP (فريمات أقل من يوم)', f: [K('اللون', 'color'), WD] },
    { id: 'st', name: 'Supertrend', f: [N('الفترة', 'len', 2, 100, 1), N('المضاعف', 'mult', 0.5, 10, 0.1), K('لون الصعود', 'up'), K('لون الهبوط', 'dn'), WD] },
    { id: 'ich', name: 'Ichimoku', f: [N('Tenkan', 't', 2, 100, 1), N('Kijun', 'k', 2, 200, 1), N('Senkou B', 'b', 2, 300, 1), K('لون Tenkan', 'ct'), K('لون Kijun', 'ck'), K('لون السحابة A', 'ca'), K('لون السحابة B', 'cb'), WD] },
  ];
  SC.forEach((x) => { if (!x.get) { x.get = () => C[x.id]; x.on = () => I[x.id]; x.set = (v) => { I[x.id] = v; }; x.def = IDEF[x.id]; } });
  if (M.star === undefined) M.star = true; if (M.tch === undefined) M.tch = true; if (M.idm === undefined) M.idm = true;
  const smcSC = { id: 'smc', name: 'SMC (BOS / CHoCH)', get: () => M, on: () => M.on, set: (v) => { M.on = v; }, def: SDEF, f: [K('لون الصاعد', 'cb'), K('لون الهابط', 'cr'), K('لون EQH/EQL وCHoCH', 'ce'), K('لون LG', 'cg'), N('شفافية OB', 'obA', 0.05, 0.6, 0.01), N('شفافية FVG', 'fvgA', 0.03, 0.6, 0.01), N('سمك خطوط BOS', 'lw', 0.5, 4, 0.5), { t: 'b', label: 'إظهار النصوص', key: 'labels' }, { t: 'b', label: 'Order Blocks', key: 'ob' }, { t: 'b', label: 'FVG', key: 'fvg' }, { t: 'b', label: 'EQH / EQL', key: 'eq' }, { t: 'b', label: 'LG سحب سيولة', key: 'grab' }, { t: 'b', label: 'ستايل المدرس (خطوط رفيعة ورمادي وزون بنفسجي)', key: 'tch' }, { t: 'b', label: 'IDM (Inducement)', key: 'idm' }, { t: 'b', label: 'نجمة ★ على الـOB اللي لسه السعر ما رجعلوش', key: 'star' }, { t: 'b', label: 'نقاط القمم/القيعان', key: 'swing' }] };
  SC.push(smcSC);
  const fld = (x, f) => { const o = x.get(), v = o[f.key], id = `f_${x.id}_${f.key}`;
    if (f.t === 'n') return `<div class="tg"><span>${f.label}</span><input type="number" class="in" id="${id}" data-x="${x.id}" data-k="${f.key}" data-t="n" min="${f.min}" max="${f.max}" step="${f.step}" value="${v}"></div>`;
    if (f.t === 'c') return `<div class="tg"><span>${f.label}</span><input type="color" id="${id}" data-x="${x.id}" data-k="${f.key}" data-t="c" value="${v}"></div>`;
    if (f.t === 's') return `<div class="tg"><span>${f.label}</span><select id="${id}" data-x="${x.id}" data-k="${f.key}" data-t="s">${f.opts.map(([a, b]) => `<option value="${a}" ${a === v ? 'selected' : ''}>${b}</option>`).join('')}</select></div>`;
    return `<div class="tg"><label><input type="checkbox" id="${id}" data-x="${x.id}" data-k="${f.key}" data-t="b" ${v ? 'checked' : ''}> ${f.label}</label></div>`; };
  const html = SC.map((x) => `<div class="ind" data-id="${x.id}"><div class="tg ih"><label><input type="checkbox" data-on="${x.id}" ${x.on() ? 'checked' : ''}> <b>${x.name}</b></label><button class="tb" data-gear="${x.id}">⚙ إعدادات</button></div><div class="setp" id="sp_${x.id}" hidden>${x.f.map((f) => fld(x, f)).join('')}<div class="tg"><button class="tb" data-reset="${x.id}">↺ رجّع الافتراضي</button></div></div></div>`).join('');
  /* v154: نافذة واحدة للمؤشرات — تاب الأساسية + تاب المكتبة (٦٤ مؤشر) */
  const libN = (window.IND2 && IND2.REG) ? IND2.REG.length : 0;
  modal(`<div class="mh"><b>المؤشرات</b><span style="flex:1"></span><button class="btn" id="mc">تم</button></div><div class="libtabs"><button class="ltt on" data-t="c">ƒx الأساسية (${SC.length})</button><button class="ltt" data-t="l">📚 المكتبة (${libN})</button></div><div class="mb"><div id="libC"><div style="padding:4px 2px 8px"><button class="tb" id="resetAll">↺ كل الافتراضي</button></div>${html}</div><div id="libL" hidden></div></div>`, (bx) => {
    const cbox = $('#libC', bx), lbox = $('#libL', bx);
    let libBuilt = false;
    const by = (id) => SC.find((x) => x.id === id);
    const done = () => { saveInd(); saveSmc(); S.panes.forEach((p) => { p.refreshInd(); p.sig = null; }); refreshTop(); };
    cbox.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.on) { by(t.dataset.on).set(t.checked); done(); return; }
      if (t.dataset.x) { const x = by(t.dataset.x), o = x.get(), ty = t.dataset.t; o[t.dataset.k] = ty === 'n' ? (isFinite(+t.value) && t.value !== '' ? +t.value : x.def[t.dataset.k]) : ty === 'b' ? t.checked : t.value; if (ty === 'n') { const f = x.f.find((q) => q.key === t.dataset.k); o[t.dataset.k] = Math.min(f.max, Math.max(f.min, o[t.dataset.k])); t.value = o[t.dataset.k]; } done(); }
    });
    cbox.addEventListener('input', (e) => { const t = e.target; if (t.dataset.t === 'c') { by(t.dataset.x).get()[t.dataset.k] = t.value; done(); } });
    const reset = (x) => { const o = x.get(); Object.keys(x.def).forEach((k) => { o[k] = x.def[k]; }); const sp = $('#sp_' + x.id, bx); sp.innerHTML = x.f.map((f) => fld(x, f)).join('') + `<div class="tg"><button class="tb" data-reset="${x.id}">↺ رجّع الافتراضي</button></div>`; };
    cbox.addEventListener('click', (e) => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.gear) { const sp = $('#sp_' + t.dataset.gear, bx); sp.hidden = !sp.hidden; }
      if (t.dataset.reset) { reset(by(t.dataset.reset)); done(); toast('رجعت الإعدادات الافتراضية'); }
    });
    const goTab = (t) => { const isL = t === 'l'; $$('.ltt', bx).forEach((b) => b.classList.toggle('on', b.dataset.t === t)); cbox.hidden = isL; lbox.hidden = !isL; if (isL && !libBuilt) { libBuilt = true; try { window.renderLibInto(lbox); } catch (err) { lbox.textContent = 'مكتبة المؤشرات مش متاحة'; } } };
    $$('.ltt', bx).forEach((b) => (b.onclick = () => goTab(b.dataset.t)));
    if (tab === 'l') goTab('l');
    $('#resetAll').onclick = () => { uiConfirm('إعدادات المؤشرات', 'رجّع كل إعدادات المؤشرات الأساسية للافتراضي؟', 'رجّع', () => { SC.forEach(reset); done(); toast('رجعت كل الإعدادات الافتراضية'); }); };
    $('#mc').onclick = closeModal;
  });
}

/* side panel */
function buildSide() {
  $$('#side .tabs button').forEach((b) => b.onclick = () => { $$('#side .tabs button').forEach((x) => x.classList.toggle('on', x === b)); $$('.tabc').forEach((c) => c.hidden = c.id !== 'tab-' + b.dataset.t); });
  renderWatch(); renderPaper(); renderAlerts();
}
function renderWatch() {
  const n = $('#tab-watch'); n.innerHTML = '<div class="row"><button class="btn" id="wAdd" style="flex:1">★ أضف الرمز الحالي</button><button class="btn" id="wSearch">＋</button></div>';
  S.watch.forEach((s, i) => {
    const k = symKey(s), r = document.createElement('div'); r.className = 'wrow'; r.dataset.k = k;
    const px = S.last[k], ch = S.chg[k];
    const chTxt = (typeof ch === 'number' && isFinite(ch)) ? (ch >= 0 ? '+' : '') + ch.toFixed(2) + '%' : '—';
    let oldTag = '';
    if (s.k === 's' && S.lastT && S.lastT[symKey(s)]) { const dt = new Date(S.lastT[symKey(s)]); if (dt.toDateString() !== new Date().toDateString()) oldTag = `<div class="old" title="آخر بيانات ${dt.toLocaleDateString('en-GB')}">· ${dt.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit' })}</div>`; }
    const pxTxt = px > 0 ? fmtP(px) : (s.k === 's' ? '<span class="late" title="سعر متأخر من Yahoo — مفيش تحديث لحظي">متأخر</span>' : '...');
    r.innerHTML = `<span class="nm">${s.s}</span><span class="pr">${pxTxt}<div class="ch ${(typeof ch === 'number' && isFinite(ch)) ? (ch >= 0 ? 'up' : 'dn') : ''}">${chTxt}</div>${oldTag}</span><span class="x" data-i="${i}">×</span>`;
    r.onclick = (e) => { if (e.target.classList.contains('x')) { S.watch.splice(i, 1); store.set('watch', S.watch); renderWatch(); return; } S.act.setSymbol(s); if (innerWidth <= 820) $('#side').classList.add('hide'); };
    n.appendChild(r);
  });
  $('#wAdd').onclick = () => { const s = S.act.sym; if (!S.watch.find((x) => symKey(x) === symKey(s))) { S.watch.push(s); store.set('watch', S.watch); renderWatch(); pollWatch(); } };
  $('#wSearch').onclick = () => openSearch((s) => { if (!S.watch.find((x) => symKey(x) === symKey(s))) { S.watch.push(s); store.set('watch', S.watch); renderWatch(); pollWatch(); } });
  const c = S.act && symKey(S.act.sym); $$('.wrow', n).forEach((r) => r.classList.toggle('cur', r.dataset.k === c));
}
let polling = false;
async function pollWatch() {
  if (polling) return; polling = true;
  try {
    const keys = new Set([...S.watch, ...S.alerts.filter((a) => !a.done).map((a) => ({ k: a.key.split(':')[0], s: a.key.split(':').slice(1).join(':') })), ...S.paper.pos.map((p) => ({ k: p.key.split(':')[0], s: p.key.split(':').slice(1).join(':') }))].map(symKey));
    const cr = [...keys].filter((k) => k[0] === 'c').map((k) => k.slice(2));
    if (cr.length) { const a = await binGet('/api/v3/ticker/24hr?symbols=' + encodeURIComponent(JSON.stringify(cr.slice(0, 100)))); a.forEach((x) => { const k = 'c:' + x.symbol; S.last[k] = +x.lastPrice; S.chg[k] = +x.priceChangePercent; checkAlerts(k, +x.lastPrice); }); }
    /* v148: كل الأسهم بتتجاب (مش ٨ بس)، والسعر بيتحط حتى لو شمعة واحدة — عشان الأسهم المصرية */
    const stk = [...keys].filter((k) => k[0] === 's');
    for (const k of stk) {
      try {
        const r = await fetch(`/api/yf?symbol=${encodeURIComponent(k.slice(2))}&interval=1d&range=5d`);
        const d = await r.json();
        const cs = (d.candles || []).filter((x) => x && isFinite(x.c) && x.c > 0);
        if (!cs.length) continue;
        S.lastT = S.lastT || {};
        S.lastT[k] = cs[cs.length - 1].t;
        const p = cs[cs.length - 1].c;
        if (p > 0) { S.last[k] = p; checkAlerts(k, p); }
        if (cs.length > 1) { const prev = cs[cs.length - 2].c; S.chg[k] = (p > 0 && prev > 0) ? (p - prev) / prev * 100 : null; }
        else S.chg[k] = null;
      } catch (e) {}
    }
    renderWatch(); paperTick();
  } catch (e) {}
  polling = false;
}

/* paper trading */
function savePaper() { store.set('paper', S.paper); }
function equity() { let e = S.paper.cash; for (const p of S.paper.pos) { const px = S.last[p.key] || p.entry; e += p.notional + (p.side === 'long' ? 1 : -1) * (px - p.entry) * p.qty; } return e; }
function openPos(side) {
  const p = S.act, px = p.lastPx(), usd = +$('#pSize').value; if (!px || !(usd > 0)) return toast('أدخل حجم صحيح');
  if (usd > S.paper.cash) return toast('الرصيد التجريبي لا يكفي');
  S.paper.cash -= usd; S.paper.pos.push({ id: uid(), key: symKey(p.sym), name: p.sym.s, side, entry: px, qty: usd / px, notional: usd, t: Date.now() }); savePaper(); renderPaper(); p.sig = null; toast((side === 'long' ? 'فتح Long' : 'فتح Short') + ' تجريبي على ' + p.sym.s + ' عند ' + fmtP(px));
}
function closePos(id) { const i = S.paper.pos.findIndex((x) => x.id === id); if (i < 0) return; const p = S.paper.pos[i], px = S.last[p.key] || p.entry, pl = (p.side === 'long' ? 1 : -1) * (px - p.entry) * p.qty; S.paper.cash += p.notional + pl; S.paper.hist.unshift({ name: p.name, side: p.side, entry: p.entry, exit: px, pl }); S.paper.hist = S.paper.hist.slice(0, 30); S.paper.pos.splice(i, 1); savePaper(); renderPaper(); S.panes.forEach((x) => (x.sig = null)); }
let ptT = 0;
function paperTick() { const t = Date.now(); if (t - ptT < 1000) return; ptT = t; renderPaper(true); }
function renderPaper(soft) {
  const n = $('#tab-paper'); if (soft && n.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
  const sz = $('#pSize') ? $('#pSize').value : 1000, e = equity(), pl = e - 10000;
  n.innerHTML = `<div class="card"><h4>حساب تجريبي (فلوس وهمية، مش حقيقية)</h4><div>الرصيد الحر: <b>${fmtP(S.paper.cash, 2)}$</b></div><div>إجمالي الحساب: <b>${fmtP(e, 2)}$</b> <span class="${pl >= 0 ? 'up' : 'dn'}">(${pl >= 0 ? '+' : ''}${pl.toFixed(2)}$)</span></div></div>
  ${(() => { const px0 = S.act ? S.act.lastPx() : 0; const ok = px0 > 0; return `<div class="card"><h4>صفقة تجريبية على ${S.act ? S.act.sym.s : ''} (${ok ? 'السعر الحالي ' + fmtP(px0) : 'مفيش سعر متاح للرمز ده'})</h4><div class="row"><input type="number" id="pSize" value="${sz}" min="1" ${ok ? '' : 'disabled'}><span>$</span></div><div class="row"><button class="btn b" id="pBuy" style="flex:1" ${ok ? '' : 'disabled'}>Long (صعود)</button><button class="btn s" id="pSell" style="flex:1" ${ok ? '' : 'disabled'}>Short (هبوط)</button></div>${ok ? '' : '<div class="muted">الرمز ده مش بيرجّع سعر دلوقتي، فمش هينفع تفتح صفقة تجريبية عليه.</div>'}</div>`; })()}
  <div class="card"><h4>المراكز المفتوحة</h4>${S.paper.pos.length ? '' : '<div class="muted">مفيش</div>'}${S.paper.pos.map((p) => { const px = S.last[p.key] || p.entry, v = (p.side === 'long' ? 1 : -1) * (px - p.entry) * p.qty; return `<div class="pos"><span>${p.name} ${p.side === 'long' ? 'L' : 'S'}<br><small class="muted">دخول ${fmtP(p.entry)}</small></span><span class="${v >= 0 ? 'up' : 'dn'}">${v >= 0 ? '+' : ''}${v.toFixed(2)}$</span><button class="btn" data-close="${p.id}">إغلاق</button></div>`; }).join('')}</div>
  <div class="card"><h4>آخر الصفقات المغلقة</h4>${S.paper.hist.slice(0, 6).map((h) => `<div class="pos"><span>${h.name} ${h.side === 'long' ? 'L' : 'S'}</span><span class="${h.pl >= 0 ? 'up' : 'dn'}">${h.pl >= 0 ? '+' : ''}${h.pl.toFixed(2)}$</span></div>`).join('') || '<div class="muted">لسه</div>'}</div>
  <button class="btn" id="pReset">إعادة ضبط الحساب (10,000$)</button><div class="muted">مع وضع الإعادة (Replay) تقدر تتمرن على صفقات تجريبية من الماضي.</div>`;
  $('#pBuy').onclick = () => openPos('long'); $('#pSell').onclick = () => openPos('short');
  $$('[data-close]', n).forEach((b) => b.onclick = () => closePos(b.dataset.close));
  $('#pReset').onclick = () => { uiConfirm('الحساب التجريبي', 'إعادة ضبط الحساب التجريبي؟', 'اضبط', () => { S.paper = { cash: 10000, pos: [], hist: [] }; savePaper(); renderPaper(); S.panes.forEach((x) => (x.sig = null)); }); };
}


Pane.prototype.chips = function () {
  const I = S.ind, box = $('.lg', this.el); if (!box) return; const items = [];
  const C = (I && I.c) || {};
  /* v198: كل شيب لازم يعرض الاسم والفترة الحقيقية — ممنوع «undefined» لو الإعدادات ناقصة */
  const gp = (k, f) => { const v = C[k] && +C[k][f]; if (v > 0) return Math.round(v); const dv = IDEF[k] && +IDEF[k][f]; return dv > 0 ? Math.round(dv) : ''; };
  (I.ma || []).forEach((m, i) => { if (m && m.on) { const t = String(m.type || 'ema').toUpperCase(); const L = +m.len > 0 ? Math.round(+m.len) : ((MADEF[i] || MADEF[0]).len); items.push([t + ' ' + L, m.color || '#8b93a7', () => { m.on = false; }]); } });
  const pairs = [['vol', 'الفوليوم', null], ['boll', 'Bollinger', () => 'Bollinger ' + gp('boll', 'len')], ['vwap', 'VWAP', null], ['st', 'Supertrend', () => 'Supertrend ' + gp('st', 'len')], ['ich', 'Ichimoku', null], ['rsi', 'RSI', () => 'RSI ' + gp('rsi', 'len')], ['macd', 'MACD', () => 'MACD ' + gp('macd', 'f') + '/' + gp('macd', 's') + '/' + gp('macd', 'sg')], ['stoch', 'Stoch', () => 'Stoch ' + gp('stoch', 'len')], ['atr', 'ATR', () => 'ATR ' + gp('atr', 'len')]];
  pairs.forEach(([k, n, lab]) => { if (I[k]) items.push([lab ? lab() : n, '#8b93a7', () => { I[k] = false; }]); });
  box.innerHTML = ''; items.forEach(([n, col, off]) => { const b = document.createElement('button'); b.className = 'chip'; b.style.borderColor = col; b.innerHTML = `<i style="background:${col}"></i>${n} <u>✕</u>`; b.onclick = (ev) => { ev.stopPropagation(); off(); saveInd(); S.panes.forEach((p) => { p.refreshInd(); p.sig = null; }); }; box.appendChild(b); });
};
{ const _ri = Pane.prototype.refreshInd; Pane.prototype.refreshInd = function () { const r = _ri.apply(this, arguments); try { this.chips(); } catch (e) {} return r; }; }
/* alerts */
function saveAlerts() { store.set('alerts', S.alerts); }
function addAlert(sym, price, cur) {
  if (!(price > 0)) return;
  if (window.__smcCanAlert && !window.__smcCanAlert()) return;   /* v190: حد الخطة */ const dir = price >= cur ? 'above' : 'below';
  S.alerts.push({ id: uid(), key: symKey(sym), name: sym.s, price, dir, done: false }); saveAlerts(); renderAlerts(); toast('تنبيه على ' + sym.s + ' عند ' + fmtP(price));
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
  pollWatch();
}
function beep() { try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.connect(g); g.connect(a.destination); o.frequency.value = 880; g.gain.value = 0.15; o.start(); o.stop(a.currentTime + 0.35); } catch (e) {} }
function checkAlerts(key, px) {
  if (!(typeof px === 'number' && isFinite(px) && px > 0)) return; /* v75: قراءة صفرية ما تفعّلش تنبيه */
  let ch = false;
  for (const a of S.alerts) if (!a.done && a.key === key && ((a.dir === 'above' && px >= a.price) || (a.dir === 'below' && px <= a.price))) {
    a.done = true; ch = true; const msg = `${a.name} وصل ${fmtP(a.price)} (السعر ${fmtP(px)})`; toast('🔔 ' + msg); beep();
    try { if ('Notification' in window && Notification.permission === 'granted') new Notification('تنبيه سعر', { body: msg }); } catch (e) {}
  }
  if (ch) { saveAlerts(); renderAlerts(); }
}
function renderAlerts() {
  const n = $('#tab-alerts'), s = S.act, cur = s ? s.lastPx() : 0;
  n.innerHTML = `<div class="card"><h4>تنبيه جديد على ${s ? s.sym.s : ''}</h4><div class="row"><input type="number" id="aPrice" value="${cur ? +cur.toPrecision(7) : ''}" step="any"><button class="btn p" id="aAdd">أضف</button></div><div class="muted">أو اختر أداة الجرس من الشريط الجانبي واضغط على السعر في الشارت.</div></div>
  <div class="card"><h4>التنبيهات</h4>${S.alerts.length ? '' : '<div class="muted">مفيش</div>'}${S.alerts.map((a) => `<div class="pos"><span>${a.name} ${a.dir === 'above' ? '≥' : '≤'} ${fmtP(a.price)}${a.done ? ' <span class="up">✓ اتفعل</span>' : ''}</span><button class="btn" data-ad="${a.id}">×</button></div>`).join('')}</div>
  <div class="muted">مهم: التنبيهات بتشتغل والتطبيق مفتوح بس (في تبويب أو PWA شغال). مفيش سيرفر يبعت إشعارات والتطبيق مقفول.</div>`;
  $('#aAdd').onclick = () => { if (!s) return; addAlert(s.sym, +$('#aPrice').value, s.lastPx()); };
  $$('[data-ad]', n).forEach((b) => b.onclick = () => { S.alerts = S.alerts.filter((a) => a.id !== b.dataset.ad); saveAlerts(); renderAlerts(); S.panes.forEach((x) => (x.sig = null)); });
}

/* init */
$('#btnSym').onclick = () => openSearch();
$('#btnInd').onclick = () => openInd('c');
window.openInd = openInd;
$('#btnSMC').onclick = () => { S.smc.on = !S.smc.on; saveSmc(); S.panes.forEach((p) => (p.sig = null)); refreshTop(); };
$('#btnReplay').onclick = () => S.act && S.act.startReplay();
$('#rpPlay').onclick = () => S.act && S.act.playReplay();
$('#rpStep').onclick = () => S.act && S.act.stepReplay();
$('#rpBack').onclick = () => S.act && S.act.stepBack();
$('#rpLock').onclick = () => S.act && S.act.toggleLock();
$('#rpExit').onclick = () => S.act && S.act.exitReplay();
$$('#rpSpd button').forEach((b) => b.onclick = () => S.act && S.act.setRpSpd(+b.dataset.s));
$('#btnPanel').onclick = () => $('#side').classList.toggle('hide');
$$('#layouts .tb').forEach((b) => b.onclick = () => setLayout(+b.dataset.l));
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); S.act && S.act.undoRedo(e.shiftKey ? 1 : -1); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); S.act && S.act.undoRedo(1); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') S.act && S.act.delSel();
  if (e.key === 'Escape') { setTool('select'); closeModal(); const p = S.act; if (p) { p.sel = null; p.sig = null; } }
  if (e.key === ' ' && S.act && S.act.rp && S.act.rp.state === 'run') { e.preventDefault(); S.act.playReplay(); }
  if (e.key === 'ArrowRight' && S.act && S.act.rp && S.act.rp.state === 'run') S.act.stepReplay();
});
if (innerWidth <= 820) $('#side').classList.add('hide');
buildTools(); buildTfs(); buildSide(); buildPanes();
/* v190: الاستطلاع بيتأجل لأول رسم + وقت خمول، وبيتوقف لما التاب مخفي — مايزاحمش أول شمعة */
function __smcStartPoll() {
  if (window.__smcPollOn) return; window.__smcPollOn = 1;
  var idle = window.requestIdleCallback ? function (f) { requestIdleCallback(f, { timeout: 1500 }); } : function (f) { setTimeout(f, 300); };
  idle(function () { if (!document.hidden) pollWatch(); });
  setInterval(function () { if (!document.hidden) pollWatch(); }, 20000);
}
if (window.__smccReady) __smcStartPoll(); else window.addEventListener('smcc:chart-ready', __smcStartPoll, { once: true });
document.addEventListener('visibilitychange', function () { if (!document.hidden) pollWatch(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});

const HINTS = { ray: 'شعاع: اسحب من نقطة لنقطة والخط بيكمل للنهاية', arrow: 'سهم: اسحب من الذيل للرأس', vline: 'خط رأسي: اضغط على الشمعة', channel: 'قناة: اسحب الخط الأساسي، بعدين اسحب الدايرة التالتة لعرض القناة', fork: 'Pitchfork: ٣ نقرات — البداية، القاع/القمة الأول، والتاني (أو اسحب من البداية وبعدها اضغط التالتة)', fibext: 'فيبوناتشي امتداد: اسحب من البداية للنهاية', pos: 'صفقة: اسحب من سعر الدخول للهدف، الوقف بيتحط تلقائي ويتعدل بالدايرة', trend: 'خط ترند: اسحب بإصبعك من نقطة البداية للنهاية، أو اضغط نقطتين (بداية ثم نهاية)', hline: 'خط أفقي: اضغط على السعر اللي عايزه', rect: 'مستطيل: اسحب بين ركنين، أو اضغط ركنين', fib: 'فيبوناتشي: اسحب من القاع للقمة (أو العكس)، أو اضغط نقطتين', measure: 'قياس: اسحب بين نقطتين، أو اضغط نقطتين', text: 'نص: اضغط مكان النص ثم اكتبه', alert: 'تنبيه: اضغط على السعر اللي عايز تتنبه عنده' };
const TYPE_NAME = { trend: 'خط ترند', hline: 'خط أفقي', vline: 'خط رأسي', ray: 'شعاع', arrow: 'سهم', rect: 'مستطيل', channel: 'قناة موازية', fork: 'Pitchfork', fib: 'فيبوناتشي', fibext: 'فيبوناتشي امتداد', pos: 'صفقة Long/Short', text: 'نص' };
function openDrawOpts(p) {
  const d = p.sel; if (!d) return; const T = d.type;
  const hasFill = ['rect', 'channel', 'pos', 'fib', 'fibext'].includes(T), canExt = ['trend', 'ray'].includes(T), canPl = !['text', 'vline'].includes(T);
  const row = (l, h) => `<div class="tg"><span>${l}</span>${h}</div>`, chk = (id, l, v) => `<div class="tg"><label><input type="checkbox" id="${id}" ${v ? 'checked' : ''}> ${l}</label></div>`;
  const ds = d.ds == null ? (d.dash ? 1 : 0) : d.ds;
  let h = `<div class="muted">${TYPE_NAME[T] || T}</div>`;
  if (window.DRTPL) { try { h += DRTPL.sectionHTML(d); } catch (e) {} }
  h += row('اللون', `<input type="color" id="do_c" value="${toHex(d.color)}">`);
  h += row('شفافية الخط', `<input type="range" id="do_la" min="0.1" max="1" step="0.05" value="${d.la == null ? 1 : d.la}">`);
  if (T !== 'text') { h += row('سمك الخط', `<input type="range" id="do_w" min="${hasFill ? 0 : 0.5}" max="6" step="0.5" value="${d.w == null ? 1.5 : d.w}">`); h += row('نمط الخط', `<select id="do_ds"><option value="0" ${ds === 0 ? 'selected' : ''}>متصل</option><option value="1" ${ds === 1 ? 'selected' : ''}>متقطع</option><option value="2" ${ds === 2 ? 'selected' : ''}>منقط</option></select>`); }
  if (hasFill) { h += row('شفافية التعبئة', `<input type="range" id="do_f" min="0" max="0.6" step="0.01" value="${d.fa == null ? (T === 'rect' ? 0.14 : T === 'channel' ? 0.1 : T === 'pos' ? 0.2 : 0.07) : d.fa}">`); if (T === 'rect') h += row('لون التعبئة', `<input type="color" id="do_fc" value="${toHex(d.fc || d.color)}">`); }
  if (canExt) h += chk('do_exl', 'مد لليسار', d.exl) + chk('do_exr', 'مد لليمين', T === 'ray' ? d.exr !== false : d.exr);
  /* v113: التسوية الرأسية اتنقلت من الشريط العائم للوحة ⋯ (الأفقية لسه في الشريط) */
  /* v174: شيلنا «تسوية رأسية» من ⋯ — زرار ∠ في الشريط بيعمل التسوية الاتجاهين، ومفيش زرارين بنفس الوظيفة */
  /* v173: تعديل الزاوية بالسحب اتنقل هنا من الشريط العائم */
  if (['trend', 'ray', 'arrow'].includes(T)) h += `<div class="tg"><span>تعديل الزاوية</span><span><button class="tb" id="doAng" title="اقفل اللوحة واسحب طرف الخط — بيلف حوالين نقطة البداية">∠ تعديل بالسحب</button></span></div>`;
  if (T === 'fib' || T === 'fibext') h += chk('do_exr', 'مد الخطوط لليمين', d.exr) + chk('do_np', 'إظهار الأسعار على المستويات', d.np !== false) + chk('do_conn', 'الخط الواصل بين النقطتين', d.conn !== false);
  if (T === 'rect') h += chk('do_midh', 'خط المنتصف الأفقي', d.midh !== false) + chk('do_midv', 'خط المنتصف الرأسي', !!d.midv) + chk('do_exl', 'مد لليسار', d.exl) + chk('do_exr', 'مد لليمين', d.exr);
  if (T === 'pos') h += chk('do_lin', 'خط الدخول', d.lin !== false) + chk('do_ltp', 'خط الهدف', d.ltp !== false) + chk('do_lsl', 'خط الوقف', d.lsl !== false);
  if (T === 'measure') h += chk('do_nolbl', 'إخفاء نص القياس', d.nolbl === true);
  if (canPl && T !== 'fib' && T !== 'fibext') h += chk('do_pl', 'إظهار الأسعار', T === 'hline' ? d.pl !== false : !!d.pl);
  if (T === 'text') {
    h += row('النص', `<input type="text" class="in" id="do_tx" value="${(d.text || '').replace(/"/g, '&quot;')}">`);
    h += row('حجم الخط', `<input type="range" id="do_fs" min="1" max="72" step="1" value="${d.fs == null ? S.drD.fs : d.fs}"><b class="fsv" id="do_fsv" style="min-width:34px;text-align:center">${d.fs == null ? S.drD.fs : d.fs}px</b>`);
    h += row('موضع الكتابة', `<select id="do_tpos">${DR_POS.map(([k, n]) => `<option value="${k}" ${(d.tpos || 'inside') === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`);
    h += row('محاذاة النص', `<select id="do_tal">${DR_AL.map(([k, n]) => `<option value="${k}" ${(d.tal || 'center') === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`);
    const fw = d.fw == null ? S.drD.fw : d.fw;
    h += `<div class="tg"><span>سُمك النص</span><span><button class="tb fwb ${fw <= 300 ? 'on' : ''}" data-fw="300">رفيع</button> <button class="tb fwb ${fw > 300 && fw < 700 ? 'on' : ''}" data-fw="600">عادي</button> <button class="tb fwb ${fw >= 700 ? 'on' : ''}" data-fw="800">عريض</button></span></div>`;
    h += row('سُمك رقمي (100–900)', `<input type="number" class="in" id="do_fw" min="100" max="900" step="100" value="${fw}">`);
    h += chk('do_bg', 'خلفية وإطار', d.nobg !== true);
  }
  else {
    h += row('عنوان (نص على الرسمة)', `<input type="text" class="in" id="do_lb" value="${(d.label || '').replace(/"/g, '&quot;')}">`);
    h += row('موضع العنوان', `<select id="do_lpos">${DR_POS.map(([k, n]) => `<option value="${k}" ${(d.lpos || 'inside') === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`);
  }
  if (T === 'channel') {
    const cw = p.chanW(d);
    h += `<div class="muted">القناة المتوازية</div>`;
    h += row('عرض القناة (بالسعر)', `<input type="number" class="in" id="do_cw" step="any" value="${+cw.toFixed(6)}">`);
    h += `<div class="tg"><span>ضبط سريع</span><span><button class="tb" id="do_cwHalf">نصّف</button> <button class="tb" id="do_cwDbl">ضاعف</button> <button class="tb" id="do_cwFlip">اعكس</button></span></div>`;
    h += chk('do_mid', 'خط المنتصف المتقطع', d.mid !== false);
  }
  if (T === 'fib' || T === 'fibext') { h += `<div class="muted">المستويات</div><div id="do_lv">${fibAll(d).map((l, k) => `<div class="tg lvr"><input type="checkbox" data-lv="${k}" data-f="on" ${l.on ? 'checked' : ''}><input type="number" class="in" step="any" data-lv="${k}" data-f="v" value="${l.v}"><input type="color" data-lv="${k}" data-f="c" value="${l.c}"><button class="tb" data-lvdel="${k}">✕</button></div>`).join('')}</div><div class="tg"><button class="tb" id="lvAdd">+ مستوى</button><button class="tb" id="lvReset">↺ الافتراضي</button></div><div class="tg"><button class="tb" id="lvAll">إظهار الكل</button><button class="tb" id="lvNone">إخفاء الكل</button></div>`; }
  const tz = (t) => { const x = new Date(t * 1000), z = (n) => String(n).padStart(2, '0'); return `${x.getFullYear()}-${z(x.getMonth() + 1)}-${z(x.getDate())}T${z(x.getHours())}:${z(x.getMinutes())}`; };
  const PN = T === 'pos' ? ['الدخول', 'الهدف', 'الوقف'] : T === 'fork' ? ['البداية', 'النقطة 2', 'النقطة 3'] : T === 'channel' ? ['نقطة 1', 'نقطة 2', 'عرض القناة'] : ['النقطة 1', 'النقطة 2'];
  const pts = d.pts.map((q, k) => q ? `<div class="tg lvr"><span>${PN[k] || 'نقطة ' + (k + 1)}</span>${T === 'hline' ? '' : `<input type="datetime-local" class="in" data-pt="${k}" data-f="t" value="${tz(q.t)}">`}${T === 'vline' ? '' : `<input type="number" class="in" step="any" data-pt="${k}" data-f="p" value="${q.p}">`}</div>` : '').join('');
  h += `<div class="muted">الإحداثيات</div>${pts}`;
  h += `<div class="muted">إجراءات</div>${chk('do_lk', 'قفل الرسمة (يمنع التحريك)', d.locked)}<div class="tg"><button class="tb" id="doFront">⬆ قدّام الكل</button><button class="tb" id="doBack">⬇ ورا الكل</button><button class="tb" id="doDup">⧉ نسخ</button><button class="tb" id="doDel" style="color:#ff9e9c">🗑 حذف</button></div>`;
  modal(`<div class="mh"><b>خصائص الرسمة</b><span style="flex:1"></span><button class="btn" id="mc">تم</button></div><div class="mb">${h}</div>`, (bx) => {
    const g = (id) => $('#' + id, bx), upd = () => { p.saveDr(); p.sig = null; };
    const ap = () => {
      d.color = g('do_c').value; d.la = +g('do_la').value; if (g('do_w')) d.w = +g('do_w').value; if (g('do_ds')) { d.ds = +g('do_ds').value; delete d.dash; }
      if (g('do_f')) d.fa = +g('do_f').value; if (g('do_fc')) d.fc = g('do_fc').value;
      if (g('do_exl')) d.exl = g('do_exl').checked; if (g('do_exr')) d.exr = g('do_exr').checked; if (g('do_np')) d.np = g('do_np').checked; if (g('do_pl')) d.pl = g('do_pl').checked;
      if (g('do_midh')) d.midh = g('do_midh').checked; if (g('do_midv')) d.midv = g('do_midv').checked;
      if (g('do_conn')) d.conn = g('do_conn').checked;
      if (g('do_lin')) d.lin = g('do_lin').checked; if (g('do_ltp')) d.ltp = g('do_ltp').checked; if (g('do_lsl')) d.lsl = g('do_lsl').checked;
      if (g('do_nolbl')) d.nolbl = g('do_nolbl').checked;
      if (g('do_tx')) d.text = g('do_tx').value || d.text;
      if (g('do_fs')) { d.fs = +g('do_fs').value; S.drD.fs = d.fs; saveDrD(); const v = g('do_fsv'); if (v) v.textContent = d.fs + 'px'; }
      if (g('do_fw')) { const v = +g('do_fw').value; if (isFinite(v)) { d.fw = Math.min(900, Math.max(100, v)); S.drD.fw = d.fw; saveDrD(); } }
      if (g('do_bg')) d.nobg = !g('do_bg').checked;
      if (g('do_lb')) d.label = g('do_lb').value;
      if (g('do_tpos')) { d.tpos = g('do_tpos').value; S.drD.tpos = d.tpos; saveDrD(); }
      if (g('do_tal')) { d.tal = g('do_tal').value; S.drD.tal = d.tal; saveDrD(); }
      if (g('do_lpos')) { d.lpos = g('do_lpos').value; S.drD.lpos = d.lpos; saveDrD(); }
      if (g('do_cw')) { const v = +g('do_cw').value; if (isFinite(v)) d.cw = v; }
      if (g('do_mid')) d.mid = g('do_mid').checked;
      if (g('do_w') && d.type !== 'text') { S.drD.w = d.w; saveDrD(); }
      if (g('do_ds') && d.type !== 'text') { S.drD.ds = d.ds; saveDrD(); }
      d.locked = g('do_lk').checked; upd();
    };
    bx.addEventListener('input', (e) => { if (!e.target.dataset.lv && !e.target.dataset.pt) ap(); }); bx.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.lv != null) { const lv = d.lv || (d.lv = fibAll(d).map((l) => ({ ...l }))), l = lv[+t.dataset.lv], f = t.dataset.f; l[f] = f === 'on' ? t.checked : f === 'v' ? (isFinite(+t.value) ? +t.value : l.v) : t.value; upd(); return; }
      if (t.dataset.pt != null) { const q = d.pts[+t.dataset.pt], f = t.dataset.f; if (f === 'p') { if (isFinite(+t.value) && t.value !== '') q.p = +t.value; } else { const ms = new Date(t.value).getTime(); if (isFinite(ms)) q.t = Math.floor(ms / 1000); } upd(); return; }
      ap();
    });
    bx.addEventListener('click', (e) => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.lvdel != null) { const lv = d.lv || (d.lv = fibAll(d).map((l) => ({ ...l }))); lv.splice(+t.dataset.lvdel, 1); upd(); closeModal(); openDrawOpts(p); }
      if (t.id === 'lvAdd') { const lv = d.lv || (d.lv = fibAll(d).map((l) => ({ ...l }))); lv.push({ v: 0.5, on: true, c: '#e91e63' }); upd(); closeModal(); openDrawOpts(p); }
      if (t.id === 'lvReset') { delete d.lv; upd(); closeModal(); openDrawOpts(p); }
      if (t.id === 'lvAll' || t.id === 'lvNone') { const lv = d.lv || (d.lv = fibAll(d).map((l) => ({ ...l }))); lv.forEach((l) => { l.on = t.id === 'lvAll'; }); upd(); closeModal(); openDrawOpts(p); }
      if (t.id === 'doFront') { p.drawings = p.drawings.filter((x) => x !== d).concat([d]); upd(); toast('اتنقلت قدّام'); }
      if (t.id === 'doBack') { p.drawings = [d].concat(p.drawings.filter((x) => x !== d)); upd(); toast('اتنقلت ورا'); }
      if (t.id === 'doDup') { closeModal(); p.dupSel(); }
      if (t.id === 'doDel') { closeModal(); p.delSel(); }
      if (t.id === 'doVt') { closeModal(); try { window.__smcAlign && window.__smcAlign('v'); } catch (e) {} return; }
      if (t.id === 'doAng') { closeModal(); p.angleMode = true; p.moveMode = false; p.sig = null; try { syncSel(); } catch (e) {} toast('تعديل الزاوية: اسحب طرف الخط وهو بيلف حوالين نقطة البداية'); return; }
      if (t.dataset.fw) { d.fw = +t.dataset.fw; S.drD.fw = d.fw; saveDrD(); upd(); closeModal(); openDrawOpts(p); return; }
      if (t.id === 'do_cwHalf') { d.cw = p.chanW(d) / 2; upd(); closeModal(); openDrawOpts(p); }
      if (t.id === 'do_cwDbl') { d.cw = p.chanW(d) * 2; upd(); closeModal(); openDrawOpts(p); }
      if (t.id === 'do_cwFlip') { d.cw = -p.chanW(d); upd(); closeModal(); openDrawOpts(p); }
      /* v112: أي زرار من قسم القوالب (صفوف القايمة مش ليها id — بتتعرف بالـdata attributes) */
      if (window.DRTPL) { try { if (DRTPL.onClick(t, p, d)) return; } catch (e) {} }
    });
    $('#mc').onclick = closeModal;
  });
}
function updateHint() {
  const h = $('#hint'); if (!h) return; const p = S.act;
  if (p && p.rp && p.rp.state === 'pick') { h.hidden = true; return; }
  if (S.tool !== 'select') {
    const second = p && p.draft && !p.draft.down; const tch = matchMedia('(pointer:coarse)').matches;
    h.hidden = false; const cm = tch && !S.panMode; h.innerHTML = `<span>${cm ? (second ? 'اسحب لتحريك الكروس هير لنقطة النهاية، وانقر في أي مكان للتثبيت' : 'اسحب لتحريك الكروس هير لنقطة البداية، وانقر في أي مكان للتثبيت (أول نقرة بتنقله لمكانها)') : (second ? '✔ تمام، حرّك الشارت براحتك ودوس على نقطة النهاية' : (tch ? 'اضغط (نقرة) على مكان النقطة الأولى. تقدر تسحب الشارت قبلها وبعدها' : (HINTS[S.tool] || '')))}</span>${tch ? `<button class="tb" id="hintPan">${S.panMode ? '✛ كروس هير' : '✋ حرّك الشارت'}</button>` : ''}<button class="tb" id="hintX">إلغاء</button>`;
    if (tch) { $('#hintPan').onclick = () => { S.panMode = !S.panMode; if (S.act) { S.act.sig = null; } updateHint(); }; }
    $('#hintX').onclick = () => setTool('select');
  } else if (p && p.sel) {
    h.hidden = false; h.innerHTML = `<span>${p.moveMode ? 'وضع التحريك شغال: اسحب بإصبعك في أي مكان على الشارت والرسم هيتحرك' : 'محدد: اسحبه لتحريكه، أو اسحب الدواير لتغيير شكله'}</span><button class="tb ${p.moveMode ? 'on' : ''}" id="hintMv">✥ تحريك</button><button class="tb ${p.sel.locked ? 'on' : ''}" id="hintLk">${p.sel.locked ? '🔒' : '🔓'} قفل</button><button class="tb" id="hintSet">⚙</button>${['trend', 'ray', 'arrow'].includes(p.sel.type) ? '<button class="tb" id="hintHz" title="تسوية أفقية: النقطة الأولى تفضل مكانها والتانية تتحرك لنفس سعرها">∠⬌</button><button class="tb" id="hintVt" title="تسوية رأسية: النقطة الأولى تفضل مكانها والتانية تتحرك لنفس وقتها">⬍</button>' : ''}<button class="tb" id="hintDup">⧉ نسخ</button><button class="tb" id="hintDel" style="color:#ff9e9c">🗑 حذف</button><button class="tb" id="hintOk">تم</button>`;
    $('#hintMv').onclick = () => { p.moveMode = !p.moveMode; updateHint(); };
    $('#hintLk').onclick = () => { p.sel.locked = !p.sel.locked; p.saveDr(); updateHint(); }; $('#hintDup').onclick = () => p.dupSel(); $('#hintSet').onclick = () => openDrawOpts(p);
    const hz = $('#hintHz'), vt = $('#hintVt');
    if (hz) hz.onclick = () => { if (window.__smcAlign) { window.__smcAlign('h'); return; } const a = p.sel.pts; if (a.length >= 2 && !p.sel.locked) { a[1].p = a[0].p; p.saveDr(); p.sig = null; updateHint(); } };
    if (vt) vt.onclick = () => { if (window.__smcAlign) { window.__smcAlign('v'); return; } const a = p.sel.pts; if (a.length >= 2 && !p.sel.locked) { a[1].t = a[0].t; p.saveDr(); p.sig = null; updateHint(); } };
    $('#hintDel').onclick = () => p.delSel(); $('#hintOk').onclick = () => { p.sel = null; p.moveMode = false; p.sig = null; syncSel(); };
  } else h.hidden = true;
}

/* v79: تسوية الرسمة — النقطة الأولى ثابتة والتانية هي اللي تتحرك لمحاذاتها (شكوى العميل 2026-12-22).
   الدالة هنا في app.js ومربوطة على أزرار الشريط العائم بالمراقبة، عشان تشتغل حتى لو نسخة dbar.js على الجهاز قديمة. */
window.__smcAlign = function (dir) {
  const p = S.act;
  dir = dir || 'auto';
  let d = p && (p.sel || p._lastSel);
  if (d && p.sel !== d) { try { p.sel = d; syncSel(); } catch (e) {} }
  if (!p || !d || !d.pts || d.pts.length < 2) { toast('تسوية: اللمسة وصلت — مفيش رسمة محددة، دوس على الرسمة الأول'); return false; }
  if (d.locked) { toast('تسوية: اللمسة وصلت — الرسمة مقفولة، افتحها الأول'); return false; }
  const a = d.pts;
  /* v171: الزرار واحد — بنقرر الاتجاه من ميل الخط على الشاشة: |dy| أكبر من |dx| = مايل رأسي */
  if (dir !== 'h' && dir !== 'v') {
    try {
      const q = p.scr(d).filter((z) => z.x != null && z.y != null);
      if (q.length >= 2) {
        const dx = Math.abs(q[q.length - 1].x - q[0].x), dy = Math.abs(q[q.length - 1].y - q[0].y);
        dir = dy > dx ? 'v' : 'h';
      } else dir = 'h';
    } catch (e) { dir = 'h'; }
  }
  /* v80: الثابتة هي نقطة البداية (أول ضغطة وقت الرسم = pts[0]) والمتحركة نقطة النهاية (pts[1])، مهما كان اتجاه الرسم */
  /* v149: النقطة الأولى ثابتة والباقي بيتسوّى معاها (الشوكة عندها ٣ نقط) */
  for (let i = 1; i < a.length; i++) { if (dir === 'v') a[i].t = a[0].t; else a[i].p = a[0].p; }
  p.drag = null; p.pend = null; p.draft = null; p.sig = null;
  try { p.saveDr(); } catch (e) {}
  try { if (typeof syncSel === 'function') syncSel(); else if (typeof updateHint === 'function') updateHint(); } catch (e) {}
  toast('تسوية ' + (dir === 'v' ? 'رأسية' : 'أفقية') + ' ✓ · ' + (a.length - 1) + ' نقطة على ' + (dir === 'v' ? 'وقت واحد' : 'سعر واحد') + ' (الأولى ثابتة)');
  return true;
};
(function () {
  const bind = () => {
    const al = document.getElementById('dbAng');
    if (al && !al.dataset.v79) { al.dataset.v79 = '1'; al.onclick = (e) => { if (e) { e.preventDefault(); e.stopPropagation(); } window.__smcAlign('auto'); }; }
  };
  try { new MutationObserver(bind).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
  bind();
})();

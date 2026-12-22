/* شات الذكاء الاصطناعي (Groq): زرار 🤖 في الهيدر يفتح بانل عايم.
   بيبعت سياق الشارت المفتوح (الرمز، الفريم، آخر سعر، اتجاه SMC، الفريم الأعلى، المؤشرات الشغالة، مستويات الأهداف)
   مع سؤال المستخدم لمسار /api/groq (الوسيط في _worker.js — المفتاح على السيرفر، مش في الكود).
   تحليل آلي فقط — ليس نصيحة مالية، وممنوع توصيات شراء/بيع (مثبت في برومبت السيرفر). */
(function () {
  const css = document.createElement('style');
  css.textContent = `
#aiChat[hidden]{display:none!important}
#aiChat{position:fixed;z-index:60;bottom:8px;inset-inline-start:8px;width:min(360px,94vw);max-height:70vh;display:flex;flex-direction:column;background:var(--bg,#131722);border:1px solid var(--line,#2a2e39);border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.5)}
#aiChat .ah{display:flex;align-items:center;gap:6px;padding:8px 10px;border-bottom:1px solid var(--line,#2a2e39);font-weight:600;font-size:14px}
#aiChat .ah .x{margin-inline-start:auto;cursor:pointer;border:0;background:none;color:var(--mut);font-size:20px;padding:10px 14px;min-width:44px;min-height:44px;line-height:1;touch-action:manipulation}
#aiChat .disc{padding:4px 10px;font-size:11px;color:var(--mut);border-bottom:1px solid var(--line,#2a2e39)}
#aiChat .log{flex:1;overflow-y:auto;padding:8px 10px;display:flex;flex-direction:column;gap:8px;min-height:120px}
#aiChat .m{max-width:88%;padding:7px 10px;border-radius:9px;font-size:13px;line-height:1.6;white-space:pre-wrap;word-break:break-word}
#aiChat .m.u{align-self:flex-end;background:#1e3a6e;color:#dfe8ff}
#aiChat .m.a{align-self:flex-start;background:#1b2030;border:1px solid var(--line,#2a2e39)}
#aiChat .row{display:flex;gap:6px;padding:8px 10px;border-top:1px solid var(--line,#2a2e39)}
#aiChat input{flex:1;background:#0e1118;border:1px solid var(--line,#2a2e39);border-radius:8px;color:inherit;padding:8px;font-size:13px}
#aiChat button.send{border:0;border-radius:8px;background:#2f5aa8;color:#fff;padding:0 14px;font-size:15px;cursor:pointer}
#aiChat button.send:disabled{opacity:.5}`;
  document.head.appendChild(css);

  const panel = document.createElement('div'); panel.id = 'aiChat'; panel.hidden = true;
  panel.innerHTML = `<div class="ah">🤖 مساعد الشارت <button class="x" title="إغلاق">✕</button></div>
    <div class="disc">تحليل آلي بيقرأ حالة الشارت المفتوح — وليس نصيحة مالية.</div>
    <div class="log"></div>
    <div class="row"><input placeholder="اسأل عن الشارت المفتوح..." enterkeyhint="send"><button class="send" title="إرسال">➤</button></div>`;
  document.body.appendChild(panel);
  const log = panel.querySelector('.log'), inp = panel.querySelector('input'), btn = panel.querySelector('.send');
  /* إغلاق الشات: الزرار بيستجيب لأي نوع لمس/ضغط، والضغط برا البانل بيقفله، والحالة بتتحفظ */
  const setOpen = (v) => { panel.hidden = !v; try { store.set('aiOpen', v); } catch (e) {} };
  const xBtn = panel.querySelector('.x');
  ['click', 'touchend', 'pointerup'].forEach((ev) => xBtn.addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); setOpen(false); }, { passive: false }));
  document.addEventListener('pointerdown', (e) => {
    if (panel.hidden) return;
    if (panel.contains(e.target)) return;
    if (e.target.closest && e.target.closest('#btnAI')) return;
    setOpen(false);
  }, true);

  /* زرار الهيدر */
  /* زرار ثابت في الشريط الجانبي الأيسر (جنب أدوات الرسم) يفتح ويقفل الشات في أي وقت */
  const hb = document.createElement('button'); hb.id = 'btnAI'; hb.title = 'شات الذكاء الاصطناعي'; hb.textContent = '🤖';
  hb.style.cssText = 'width:44px;height:44px;font-size:20px;margin-top:6px;border-top:1px solid var(--line,#2a2e39);border-radius:0 0 6px 6px;touch-action:manipulation;';
  (document.getElementById('tools') || document.body).appendChild(hb);
  hb.onclick = () => { setOpen(panel.hidden); if (!panel.hidden) inp.focus(); };
  try { if (store.get('aiOpen', false)) setOpen(true); } catch (e) {}

  const hist = [];
  function ctxText() {
    const p = S.act; if (!p) return 'لا يوجد شارت مفتوح حالياً.';
    if (!p.data.length) return 'الشارت لسه بيحمّل البيانات (مفيش شموع ظاهرة لحد دلوقتي) — اطلب من المستخدم يستنى لما الشموع تظهر ويعيد السؤال.';
    const d = p.data, c = d[d.length - 1] || {}, pr = d[d.length - 2];
    const P = (v) => (typeof fmtP === 'function' ? fmtP(v) : String(v));
    const L = [];
    L.push('الرمز: ' + p.sym.s + '، الفريم: ' + p.tf + (p.sym.k === 's' ? ' (بيانات متأخرة)' : ''));
    L.push('آخر شمعة: إغلاق ' + P(c.close) + '، فتح ' + P(c.open) + '، أعلى ' + P(c.high) + '، أدنى ' + P(c.low) + (pr ? '، تغير ' + (((c.close - pr.close) / pr.close) * 100).toFixed(2) + '%' : ''));
    /* نطاق آخر 120 شمعة ومكان السعر فيه */
    const win = d.slice(-120);
    let hi = -Infinity, lo = Infinity; win.forEach((x) => { if (x.high > hi) hi = x.high; if (x.low < lo) lo = x.low; });
    const posPct = hi > lo ? ((c.close - lo) / (hi - lo) * 100) : 50;
    L.push('نطاق آخر ' + win.length + ' شمعة: أعلى ' + P(hi) + '، أدنى ' + P(lo) + '، والسعر الحالي عند ' + posPct.toFixed(0) + '% من النطاق (0%=القاع، 100%=القمة)');
    /* آخر 40 شمعة OHLC مختصرة */
    const tf2 = (t) => { const dt = typeof t === 'number' ? new Date(t * 1000) : new Date(t + 'T00:00:00Z'); return isNaN(dt) ? '' : dt.toISOString().slice(5, 16).replace('T', ' '); };
    L.push('آخر 40 شمعة (وقت UTC | فتح/أعلى/أدنى/إغلاق):');
    d.slice(-40).forEach((x) => L.push(tf2(x.time) + ' | ' + P(x.open) + ' / ' + P(x.high) + ' / ' + P(x.low) + ' / ' + P(x.close)));
    if (p.smc && S.smc && S.smc.on) {
      const o = p.smc;
      L.push('اتجاه SMC على الفريم الحالي: ' + (o.trend > 0 ? 'صاعد' : o.trend < 0 ? 'هابط' : 'عرضي/غير واضح'));
      const ev = (o.events || []).slice(-3).map((e) => e.kind + ' ' + (e.dir > 0 ? 'صاعد' : 'هابط') + ' عند ' + P(e.price));
      if (ev.length) L.push('آخر أحداث هيكل: ' + ev.join('، '));
      const near = (arr, top, bot) => arr.filter((z) => z.fresh !== false).sort((a, b) => Math.abs((a[top] + a[bot]) / 2 - c.close) - Math.abs((b[top] + b[bot]) / 2 - c.close)).slice(0, 3);
      const obs = near(o.obs || [], 'top', 'bottom').map((z) => (z.dir > 0 ? 'OB شرائي ' : 'OB بيعي ') + P(z.bottom) + '–' + P(z.top));
      if (obs.length) L.push('أقرب Order Blocks للسعر: ' + obs.join('، '));
      const fv = near(o.fvgs || [], 'top', 'bottom').map((z) => (z.dir > 0 ? 'FVG صاعد ' : 'FVG هابط ') + P(z.bottom) + '–' + P(z.top));
      if (fv.length) L.push('أقرب FVG للسعر: ' + fv.join('، '));
      const eq = (o.eqs || []).slice(-2).map((e) => e.type + ' عند ' + P(e.price));
      if (eq.length) L.push('قيعان/قمم متساوية: ' + eq.join('، '));
    }
    const h = document.getElementById('htf'); if (h && h.textContent.trim()) L.push('الفريم الأعلى: ' + h.textContent.trim());
    const ind = [];
    try {
      S.ind.ma.forEach((m) => { if (m.on) ind.push((m.type || 'ema').toUpperCase() + ' ' + m.len); });
      const NM = { boll: 'Bollinger', vol: 'الفوليوم', rsi: 'RSI', macd: 'MACD', stoch: 'Stochastic', atr: 'ATR' };
      for (const k in (S.ind.c || {})) if (S.ind.c[k] && S.ind.c[k].on) ind.push(NM[k] || k);
    } catch (e) {}
    if (ind.length) L.push('المؤشرات الشغالة: ' + ind.join('، '));
    try {
      if (S.sltp && S.sltp.on && p.sltp && p.sltp.length) {
        const tr = p.sltp[p.sltp.length - 1];
        L.push('أحدث إعداد أهداف: دخول ' + P(tr.entry) + '، وقف ' + P(tr.sl) + '، وقف ثقيل ' + P(tr.hsl) + '، أهداف TP1..TP5: ' + tr.tps.map(P).join(' / ') + (tr.open ? ' (مفتوح)' : ' (مغلق)'));
      }
    } catch (e) {}
    return L.join('\n');
  }
  function add(role, txt) { const m = document.createElement('div'); m.className = 'm ' + role; m.textContent = txt; log.appendChild(m); log.scrollTop = log.scrollHeight; return m; }
  /* v81: الشات جوه التطبيق — لو فيه بريدج SMCApp.groq بنكلّمه هو (POST من أندرويد لوسيط Cloudflare)،
     وإلا بنستخدم /api/groq بتاع الموقع زي الأول. ولو الشات مش متاح خالص بنقول للمستخدم بالعربي
     وبنقفل الإدخال بدل ما يبعت رسايل فاشلة. */
  const APPB = (window.SMCApp && typeof window.SMCApp.groq === 'function') ? window.SMCApp : null;
  let dead = false;
  const ARERR = {
    not_available_in_app: 'الشات الذكي مش متاح في نسخة التطبيق دي. نزّل آخر نسخة من التطبيق (أو افتح الموقع من المتصفح) عشان يشتغل.',
    app_net: 'مفيش اتصال بسيرفر المساعد — اتأكد من النت وجرب تاني.',
  };
  function errText(j, status) {
    const code = j && (j.error || j.message);
    if (code === 'not_available_in_app') return ARERR.not_available_in_app;
    if (code === 'app_net') return ARERR.app_net;
    if (status === 429) return 'طلبات كتير — استنى دقيقة وجرب تاني.';
    if (status === 503) return 'الشات الذكي مش مفعّل على السيرفر دلوقتي — جرب تاني بعد شوية.';
    if (code) return 'حصلت مشكلة في الاتصال بالمساعد (' + code + ') — جرب تاني.';
    return 'مفيش اتصال — جرب تاني.';
  }
  function kill(msg) {
    dead = true; try { inp.disabled = true; btn.disabled = true; inp.placeholder = 'الشات مش متاح في النسخة دي'; } catch (e) {}
    if (msg) add('a', msg);
  }
  async function askGroq(payload) {
    if (APPB) {
      try { const t = APPB.groq(payload); return { j: JSON.parse(t), status: 200 }; }
      catch (e) { return { j: { error: 'app_net' }, status: 0 }; }
    }
    const r = await fetch('/api/groq', { method: 'POST', headers: { 'content-type': 'application/json' }, body: payload });
    const j = await r.json().catch(() => null);
    return { j, status: r.status };
  }
  async function send() {
    if (dead) return;
    const q = inp.value.trim(); if (!q) return;
    inp.value = ''; add('u', q); btn.disabled = true;
    const thinking = add('a', '⏳ ...');
    const body = hist.concat([{ role: 'user', content: 'سياق الشارت الحالي:\n' + ctxText() + '\n\nسؤال المستخدم: ' + q }]);
    try {
      const { j, status } = await askGroq(JSON.stringify({ messages: body }));
      const rep = j && j.reply;
      if (rep) {
        thinking.textContent = rep.replace(/\*\*/g, '').replace(/\u200f|\u200e/g, '');
        hist.push({ role: 'user', content: q }, { role: 'user', content: '(رد سابق من المساعد): ' + rep.slice(0, 500) }); while (hist.length > 8) hist.shift();
      } else {
        thinking.textContent = errText(j, status);
        const code = j && j.error;
        if (code === 'not_available_in_app' || code === 'app_net' || status === 503) kill('');
      }
    } catch (e) { thinking.textContent = 'مفيش اتصال — جرب تاني.'; }
    if (!dead) { btn.disabled = false; inp.focus(); }
  }
  btn.onclick = send;
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
})();

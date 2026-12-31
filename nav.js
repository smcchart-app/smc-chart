/* v143: البار السفلي وشاشاته — نفس تنقل تطبيق تريدنج فيو (طلب المستخدم 2026-12-30).
   التابات (من اليمين): قائمة المراقبة · رسوم بيانية · اكتشف · أفكار · ملف التعريف.
   كل تاب بيفتح شاشة حقيقية بمعطيات التطبيق نفسها — مفيش شاشات فاضية.
   الخامس «أفكار» = تحليلات بتتولد من محرك SMC بتاعنا (مش مجتمع مستخدمين). */
(function () {
  if (document.getElementById('bnav')) return;
  const ICO = {
    watch: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    chart: '<path d="M4 19V9M9 19V5M14 19v-6M19 19v-9"/><path d="M3 19h18"/>',
    discover: '<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    ideas: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-3.5 10.9V16h7v-2.1A6 6 0 0012 3z"/>',
    profile: '<circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 20c1.1-3.6 3.8-5.4 7.2-5.4s6.1 1.8 7.2 5.4"/>',
  };
  const TABS = [['watch', 'قائمة المراقبة'], ['chart', 'رسوم بيانية'], ['discover', 'اكتشف'], ['ideas', 'أفكار'], ['profile', 'ملف التعريف']];
  const nav = document.createElement('nav');
  nav.id = 'bnav'; nav.dir = 'rtl';
  nav.innerHTML = TABS.map(([k, t]) => `<button type="button" data-tab="${k}"><svg viewBox="0 0 24 24">${ICO[k]}</svg><i>${t}</i></button>`).join('');
  document.body.appendChild(nav);
  document.body.classList.add('has-bnav');
  /* أول تشغيل لـv143: شريط تريدنج فيو الجديد بياخد مكان شريط المفضلة القديم (يقدر يرجع من ⭐ أو من ⋯) */
  if (!store.get('tvbInit', 0)) { store.set('tvbInit', 1); store.set('favHide', 1); }
  const host = document.createElement('div');
  host.id = 'scrHost'; host.dir = 'rtl'; host.hidden = true;
  document.body.appendChild(host);

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const d = document.createElement(tag); if (cls) d.className = cls; if (html != null) d.innerHTML = html; return d; };
  const pctTxt = (v) => (typeof v === 'number' && isFinite(v)) ? (v >= 0 ? '+' : '') + v.toFixed(2) + '%' : '—';
  const colOf = (v) => (typeof v === 'number' && isFinite(v)) ? (v >= 0 ? 'up' : 'dn') : '';
  function spark(vals, w, h) {
    const a = (vals || []).filter((v) => typeof v === 'number' && isFinite(v));
    if (a.length < 2) return '';
    const mn = Math.min(...a), mx = Math.max(...a), sp = (mx - mn) || 1;
    const pts = a.map((v, i) => [(i / (a.length - 1)) * w, h - ((v - mn) / sp) * (h - 2) - 1]);
    const up = a[a.length - 1] >= a[0];
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    return `<svg class="spk ${up ? 'up' : 'dn'}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><path d="${d}"/></svg>`;
  }
  function niceDate(d) {
    const t = d ? new Date(d) : null; if (!t || isNaN(t)) return '';
    const day = t.getDate(), mon = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'][t.getMonth()];
    const hh = String(t.getHours()).padStart(2, '0'), mm = String(t.getMinutes()).padStart(2, '0');
    return `${day} ${mon} · ${hh}:${mm}`;
  }
  const cache = {};
  async function cached(key, ttl, fn) {
    const c = cache[key]; if (c && Date.now() - c.t < ttl) return c.v;
    const v = await fn(); cache[key] = { t: Date.now(), v }; return v;
  }
  async function yq(sym, range) {
    const r = await fetch(`/api/yf?symbol=${encodeURIComponent(sym)}&interval=1d&range=${range || '1mo'}`);
    const d = await r.json(); return (d.candles || []).filter((x) => x && isFinite(x.c) && x.c > 0);
  }
  function sheet(title, build) {
    const wrap = el('div', 'shx'); wrap.dir = 'rtl';
    wrap.innerHTML = `<div class="shx-bg"></div><div class="shx-p"><div class="shx-h"><b>${esc(title)}</b><button type="button" class="shx-x">✕</button></div><div class="shx-c"></div></div>`;
    document.body.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.querySelector('.shx-bg').onclick = close; wrap.querySelector('.shx-x').onclick = close;
    const box = wrap.querySelector('.shx-c');
    box.innerHTML = '<div class="scr-note">بيتحمّل…</div>';
    Promise.resolve(build(box)).catch((e) => { box.innerHTML = `<div class="scr-note">مش قادر أجيب البيانات دلوقتي (${esc(e && e.message ? e.message : 'خطأ')}).</div>`; });
    return wrap;
  }

  /* ---------- الراوتر ---------- */
  let cur = 'chart';
  function go(tab) {
    cur = tab;
    nav.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    if (tab === 'chart') { host.hidden = true; host.innerHTML = ''; document.body.classList.remove('scr-on'); setTimeout(() => { try { S.panes.forEach((p) => p.resize()); } catch (e) {} }, 60); return; }
    document.body.classList.add('scr-on');
    host.hidden = false; host.scrollTop = 0;
    host.innerHTML = '';
    const s = el('section', 'scr'); host.appendChild(s);
    ({ watch: scrWatch, discover: scrDiscover, ideas: scrIdeas, profile: scrProfile }[tab] || scrWatch)(s);
  }
  nav.addEventListener('click', (e) => { const b = e.target.closest('button[data-tab]'); if (b) go(b.dataset.tab); });
  window.__smcNav = go;
  go(store.get('bnavTab', 'chart') === 'chart' ? 'chart' : 'chart');

  /* ---------- قائمة المراقبة ---------- */
  function scrWatch(root) {
    root.innerHTML = `<div class="scr-h"><b>قائمة المراقبة</b><span class="scr-a"><button type="button" id="swAdd">＋</button><button type="button" id="swSearch">🔍</button></span></div>
      <div class="scr-sub"><span>الرمز</span><span>آخر سعر / التغيّر</span></div><div id="swList"></div>`;
    const list = root.querySelector('#swList');
    const groups = () => {
      const g = { crypto: [], stocks: [], other: [] };
      S.watch.forEach((s) => { const k = s.k; if (k === 'c') g.crypto.push(s); else if (['GC=F', 'GLD', 'XAUUSD=X', 'SI=F'].includes(s.s)) g.other.push(s); else g.stocks.push(s); });
      return g;
    };
    function row(s) {
      const k = symKey(s), px = S.last[k], ch = S.chg[k];
      const r = el('div', 'scr-row');
      const nm = s.s.replace(/USDT$/, '/USDT');
      r.innerHTML = `<span class="bdg">${esc((s.s || '?').slice(0, 2).toUpperCase())}</span>
        <span class="nm"><b>${esc(nm)}</b><i>${esc(s.k === 'c' ? 'كريبتو' : 'أسهم وعقود')}</i></span>
        <span class="pr" dir="ltr"><b>${px > 0 ? fmtP(px) : '···'}</b><i class="${colOf(ch)}">${pctTxt(ch)}</i></span>
        <button type="button" class="rx" title="حذف من القائمة">✕</button>`;
      r.onclick = (e) => {
        if (e.target.closest('.rx')) { const i = S.watch.indexOf(s); if (i >= 0) { S.watch.splice(i, 1); store.set('watch', S.watch); try { renderWatch(); } catch (er) {} draw(); } return; }
        try { S.act.setSymbol(s); } catch (er) {}
        go('chart');
      };
      return r;
    }
    function draw() {
      const g = groups(); list.innerHTML = '';
      const secs = [['كريبتو', g.crypto], ['أسهم', g.stocks], ['ذهب وسلع', g.other]];
      secs.forEach(([t, arr]) => {
        if (!arr.length) return;
        const h = el('div', 'scr-g'); h.innerHTML = `<span>${t}</span><em>${arr.length}</em>`; list.appendChild(h);
        arr.forEach((s) => list.appendChild(row(s)));
      });
      if (!S.watch.length) list.innerHTML = '<div class="scr-note">قائمتك فاضية — اضغط ＋ واختار رمز.</div>';
    }
    draw();
    root.querySelector('#swAdd').onclick = () => { const s = S.act.sym; if (!S.watch.find((x) => symKey(x) === symKey(s))) { S.watch.push(s); store.set('watch', S.watch); try { pollWatch(); renderWatch(); } catch (e) {} draw(); } };
    root.querySelector('#swSearch').onclick = () => openSearch((s) => { if (!S.watch.find((x) => symKey(x) === symKey(s))) { S.watch.push(s); store.set('watch', S.watch); try { pollWatch(); renderWatch(); } catch (e) {} draw(); } });
    const t = setInterval(() => { if (cur !== 'watch') { clearInterval(t); return; } draw(); }, 2500);
  }

  /* ---------- اكتشف ---------- */
  const IDX = {
    ov: [['S&P 500', '^GSPC'], ['ناسداك 100', '^NDX'], ['داو جونز', '^DJI'], ['الذهب', 'GC=F'], ['بيتكوين', 'BTCUSDT'], ['إيثيريوم', 'ETHUSDT']],
    st: [['أبل', 'AAPL'], ['تسلا', 'TSLA'], ['إنفيديا', 'NVDA'], ['مايكروسوفت', 'MSFT'], ['أرامكو', '2222.SR'], ['البنك التجاري', 'COMI.CA']],
    fu: [['الذهب', 'GC=F'], ['الفضة', 'SI=F'], ['النفط WTI', 'CL=F'], ['برنت', 'BZ=F'], ['الغاز', 'NG=F'], ['النحاس', 'HG=F']],
  };
  async function cryptoCards(n) {
    const j = await cached('cg' + n, 120000, async () => (await (await fetch('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=' + n + '&sparkline=true&price_change_percentage=24h')).json()));
    return (Array.isArray(j) ? j : []).map((c) => ({ name: (c.symbol || '').toUpperCase() + '/USD', val: c.current_price, chg: c.price_change_percentage_24h, sp: (c.sparkline_in_7d && c.sparkline_in_7d.price) || [], sym: { k: 'c', s: (c.symbol || '').toUpperCase() + 'USDT' } }));
  }
  async function yahooCards(list) {
    const out = [];
    for (const [name, sym] of list) {
      try {
        const cs = await cached('yq:' + sym, 300000, () => yq(sym, '1mo'));
        if (!cs.length) continue;
        const last = cs[cs.length - 1].c, prev = cs.length > 1 ? cs[cs.length - 2].c : last;
        out.push({ name, val: last, chg: prev ? (last - prev) / prev * 100 : null, sp: cs.map((x) => x.c), sym: { k: 's', s: sym } });
      } catch (e) {}
    }
    return out;
  }
  function cardHTML(c) {
    return `<div class="dcard" data-sym="${esc(c.sym.k + '|' + c.sym.s)}"><div class="dc-h"><span>${esc(c.name)}</span></div>
      <div class="dc-v" dir="ltr">${c.val > 0 ? fmtP(c.val) : '···'} <i class="${colOf(c.chg)}">${pctTxt(c.chg)}</i></div>${spark(c.sp.slice(-40), 100, 30)}</div>`;
  }
  function bindCards(root) {
    root.querySelectorAll('.dcard').forEach((d) => { d.onclick = () => { const [k, s] = d.dataset.sym.split('|'); try { S.act.setSymbol({ k, s }); } catch (e) {} go('chart'); }; });
  }
  async function newsItems(n) {
    return cached('news', 300000, async () => {
      const u = 'https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent('https://cointelegraph.com/rss') + '&count=' + (n || 6);
      const j = await (await fetch(u)).json();
      return (j.items || []).slice(0, n || 6).map((it) => ({ t: it.title, d: it.pubDate, src: 'Cointelegraph', link: it.link }));
    });
  }
  function scrDiscover(root) {
    root.innerHTML = `<div class="scr-h"><b>اكتشف</b><span class="scr-a"><button type="button" id="dcSearch">🔍</button></span></div>
      <div class="dc-q" id="dcQ">ابحث عن رمز أو سوق…</div>
      <div class="dc-3"><button type="button" data-x="news"><svg viewBox="0 0 24 24"><path d="M4 5h13v14H6a2 2 0 01-2-2z"/><path d="M17 9h3v8a2 2 0 01-2 2"/><path d="M7 9h7M7 12h7M7 15h4"/></svg><i>أخبار</i></button>
        <button type="button" data-x="cal"><svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="14" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/></svg><i>التقويم</i></button>
        <button type="button" data-x="brk"><svg viewBox="0 0 24 24"><path d="M3 20h18M6 20V9l6-4 6 4v11"/><path d="M10 20v-5h4v5"/></svg><i>الوسطاء</i></button></div>
      <div class="chips" id="dcChips"><button type="button" class="on" data-m="ov">نظرة عامة</button><button type="button" data-m="st">الأسهم</button><button type="button" data-m="cr">العملات الرقمية</button><button type="button" data-m="fu">العقود الآجلة</button></div>
      <div class="dgrid2" id="dcCards"><div class="scr-note">بيتحمّل…</div></div>
      <div class="scr-g"><span>موجز الأخبار</span><em>Cointelegraph</em></div><div id="dcNews"><div class="scr-note">بيتحمّل…</div></div>`;
    root.querySelector('#dcSearch').onclick = () => openSearch();
    root.querySelector('#dcQ').onclick = () => openSearch();
    root.querySelectorAll('.dc-3 button').forEach((b) => { b.onclick = () => { const x = b.dataset.x; if (x === 'news') openNews(); else if (x === 'cal') openCal(); else openBrokers(); }; });
    const cards = root.querySelector('#dcCards');
    async function fill(m) {
      cards.innerHTML = '<div class="scr-note">بيتحمّل…</div>';
      let arr = [];
      try {
        if (m === 'cr') arr = await cryptoCards(8);
        else if (m === 'st') arr = await yahooCards(IDX.st);
        else if (m === 'fu') arr = await yahooCards(IDX.fu);
        else {
          const half = await yahooCards(IDX.ov.slice(0, 4));
          const cr = await cryptoCards(2);
          arr = half.concat(cr);
        }
      } catch (e) {}
      cards.innerHTML = arr.length ? arr.map(cardHTML).join('') : '<div class="scr-note">مش قادر أجيب البيانات دلوقتي — جرّب تاني بعد شوية.</div>';
      bindCards(cards);
    }
    root.querySelectorAll('#dcChips button').forEach((b) => { b.onclick = () => { root.querySelectorAll('#dcChips button').forEach((x) => x.classList.toggle('on', x === b)); fill(b.dataset.m); }; });
    fill('ov');
    (async () => {
      const nb = root.querySelector('#dcNews');
      try {
        const it = await newsItems(4);
        nb.innerHTML = it.length ? it.map((n) => `<a class="nrow" href="${esc(n.link)}" target="_blank" rel="noopener"><span class="ns">${esc(n.src)}</span><b>${esc(n.t)}</b><i>${esc(niceDate(n.d))}</i></a>`).join('') : '<div class="scr-note">مفيش أخبار متاحة دلوقتي.</div>';
      } catch (e) { nb.innerHTML = '<div class="scr-note">الأخبار محتاجة اتصال — جرّب تاني.</div>'; }
    })();
  }
  function openNews() {
    sheet('أخبار السوق', async (box) => {
      const it = await newsItems(10);
      box.innerHTML = it.length ? it.map((n) => `<a class="nrow" href="${esc(n.link)}" target="_blank" rel="noopener"><span class="ns">${esc(n.src)}</span><b>${esc(n.t)}</b><i>${esc(niceDate(n.d))}</i></a>`).join('') : '<div class="scr-note">مفيش أخبار متاحة دلوقتي.</div>';
    });
  }
  function openCal() {
    sheet('التقويم — مواعيد الأسواق', (box) => {
      const now = new Date();
      const fmt = (d) => d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
      const utc = (h) => { const d = new Date(now); d.setUTCHours(h, 30, 0, 0); return fmt(d); };
      const rows = [
        ['الكريبتو', '٢٤ ساعة · ٧ أيام', 'مفتوح دايمًا'],
        ['البورصة الأمريكية', '١٠:٣٠ص – ٥:٠٠م نيويورك', `${utc(14)} – ${utc(20)} بتوقيتك`],
        ['البورصة المصرية', '١٠:٠٠ص – ٢:٣٠م القاهرة', 'مفتوح في ساعات العمل'],
        ['الذهب والفوركس', 'الأحد ٦:٠٠م – الجمعة ٦:٠٠م نيويورك', 'شبه مستمر'],
      ];
      box.innerHTML = `<div class="scr-note" style="text-align:right">مواعيد جلسات الأسواق ومحسوبة بتوقيتك. الأحداث الاقتصادية (فايدة/تضخم/وظائف) محتاجة مصدر بيانات مدفوع أو API — مش موجودة دلوقتي.</div>` +
        rows.map(([a, b, c]) => `<div class="calrow"><b>${esc(a)}</b><i>${esc(b)}</i><em>${esc(c)}</em></div>`).join('');
    });
  }
  function openBrokers() {
    sheet('الوسطاء', (box) => { box.innerHTML = '<div class="scr-note" style="text-align:right">مفيش وسطاء مربوطين بالتطبيق، والتطبيق مش بينفّذ صفقات — أداة تحليل بس. المكان ده محجوز لأي شراكة أو رابط وسيط لو حبيت نضيفه.</div>'; });
  }

  /* ---------- أفكار ---------- */
  function scoreOf(r, cs) {
    const n = cs.length, last = cs[n - 1].close, ev = r.events.length ? r.events[r.events.length - 1] : null;
    let s = 3;
    if (r.trend) s += 1;
    if (ev && n - 1 - ev.to <= 10) s += ev.kind === 'CHoCH' ? 3 : 2;
    const z = (r.obs || []).find((o) => last <= o.top && last >= o.bottom);
    if (z) s += 2;
    return Math.max(1, Math.min(10, s));
  }
  async function scrIdeas(root) {
    root.innerHTML = `<div class="scr-h"><b>أفكار</b><span class="scr-a"><button type="button" id="idRf">↻</button></span></div>
      <div class="scr-note" style="text-align:right">تحليلات بتتولد من محرك SMC بتاعنا على آخر الشموع — قراءة فنية، مش توصية.</div><div id="idFeed"><div class="scr-note">بيتحمّل…</div></div>`;
    root.querySelector('#idRf').onclick = () => { Object.keys(cache).forEach((k) => { if (k.indexOf('id:') === 0) delete cache[k]; }); feed(); };
    const feedEl = root.querySelector('#idFeed');
    const syms = () => {
      const out = [];
      S.watch.filter((s) => s.k === 'c').slice(0, 5).forEach((s) => out.push(s));
      ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'].forEach((s) => { if (!out.find((x) => x.s === s)) out.push({ k: 'c', s }); });
      return out.slice(0, 6);
    };
    async function feed() {
      feedEl.innerHTML = '<div class="scr-note">بيحلّل…</div>';
      const cards = [];
      for (const sym of syms()) {
        try {
          const got = await cached('id:' + sym.s + '4h', 180000, () => loadCandles(sym, '4h'));
          const cs = got && got.candles;
          if (!cs || cs.length < 60) continue;
          const r = SMC.computeSMC(cs), n = cs.length, last = cs[n - 1].close;
          const ev = r.events.length ? r.events[r.events.length - 1] : null;
          const z = (r.obs || []).find((o) => last <= o.top && last >= o.bottom) || (r.fvgs || []).find((f) => last <= f.top && last >= f.bottom);
          const dir = r.trend > 0 ? 'صاعد' : r.trend < 0 ? 'هابط' : 'عرضي';
          const evTxt = ev ? `${ev.kind === 'CHoCH' ? 'تغيير هيكل' : 'كسر هيكل'} ${ev.dir > 0 ? 'صاعد' : 'هابط'} عند ${fmtP(ev.price)}` : 'مفيش إشارة جديدة';
          const zTxt = z ? `${z.t || 'OB'} ${z.dir > 0 ? 'طلب' : 'عرض'} ${fmtP(z.bottom)}–${fmtP(z.top)}` : 'السعر بعيد عن المناطق';
          const sc = scoreOf(r, cs);
          cards.push({ sym, dir, evTxt, zTxt, sc, last, chg: (last - cs[Math.max(0, n - 25)].close) / cs[Math.max(0, n - 25)].close * 100, sp: cs.slice(-40).map((c) => c.close) });
        } catch (e) {}
      }
      if (!cards.length) { feedEl.innerHTML = '<div class="scr-note">مش قادر أجيب الشموع دلوقتي — جرّب ↻ بعد شوية.</div>'; return; }
      feedEl.innerHTML = cards.map((c) => `<div class="icard" data-sym="${esc(c.sym.k + '|' + c.sym.s)}">
        <div class="ic-img">${spark(c.sp, 100, 56)}<span class="ic-bb"><span class="ic-b">${esc(c.sym.s)}</span><span class="ic-d ${c.dir === 'هابط' ? 'dn' : 'up'}">${c.dir === 'هابط' ? '↘' : '↗'}</span></span></div>
        <b class="ic-t">${esc(c.sym.s.replace(/USDT$/, '/USDT'))} · ٤ ساعات — ${esc(c.evTxt)}</b>
        <span class="ic-p">الاتجاه ${esc(c.dir)} · ${esc(c.zTxt)}</span>
        <span class="ic-m"><em class="${colOf(c.chg)}" dir="ltr">${pctTxt(c.chg)}</em> <em style="font-style:normal">في ٢٤ شمعة</em><i>فرصة ${c.sc}/10</i></span></div>`).join('');
      feedEl.querySelectorAll('.icard').forEach((d) => { d.onclick = () => { const [k, s] = d.dataset.sym.split('|'); try { S.act.setSymbol({ k, s }); } catch (e) {} go('chart'); }; });
    }
    feed();
  }

  /* ---------- ملف التعريف ---------- */
  function scrProfile(root) {
    const u = (window.SMC_AUTH && SMC_AUTH.user) || null;
    const nm = u ? (u.name || String(u.email || '').split('@')[0]) : 'زائر';
    const mail = u ? (u.email || '') : 'مش مسجل دخول';
    /* v152: العدّاد كان بيدوّر على مفتاح «smcc:dr:» القديم، وبعد v147 كل المفاتيح بقت
       مربوطة بالهوية (smcc:_u:<id>:dr:<sym> / smcc:_g:dr:<sym>) فكان بيقرا صفر دايمًا.
       بنعدّ من store.keys() اللي بيرجّع مفاتيح الـnamespace الحالي من غير البادئة. */
    let drN = 0;
    try {
      store.keys().forEach((k) => {
        if (k.indexOf('dr:') !== 0) return;
        const v = store.get(k, []);
        if (Array.isArray(v)) drN += v.length;
      });
    } catch (e) {}
    const alN = (S.alerts || []).length, wN = (S.watch || []).length;
    const ver = window.__SMCC_V || 'v143';
    root.innerHTML = `<div class="scr-h"><b>ملف التعريف</b></div>
      <div class="pcard"><div class="pav">${esc(nm.slice(0, 1).toUpperCase())}</div><div class="pnm"><b>${esc(nm)}</b><i dir="ltr">${esc(mail)}</i></div></div>
      <div class="pstats"><div><b>${drN}</b><i>رسومات</i></div><div><b>${wN}</b><i>رموز</i></div><div><b>${alN}</b><i>تنبيهات</i></div></div>
      <div class="pplan"><div class="pp-t"><b>${u ? ((window.SMCPLAN && window.SMCPLAN.plan === 'pro') ? 'Pro' : (window.SMCPLAN && window.SMCPLAN.plan === 'proplus') ? 'Pro+' : 'Basic') : 'زائر'}</b><i>${u ? ((window.SMCPLAN && window.SMCPLAN.plan && window.SMCPLAN.plan !== 'basic') ? 'عضوية مدفوعة — كل المزايا مفتوحة' : 'عضوية مجانية — ١٠ رسومات و٣ مؤشرات') : 'سجّل دخول عشان رسوماتك تتزامن بين الأجهزة'}</i></div>${u ? '' : '<button type="button" id="pLogin">تسجيل الدخول</button>'}</div>
      <div class="plist">
        <button type="button" data-a="account"><svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.4"/><path d="M5 20c1-3.4 3.7-5.2 7-5.2s6 1.8 7 5.2"/></svg><span>الحساب والإعدادات</span><em>‹</em></button>
        <button type="button" data-a="sync"><svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 0113.7-5.6M20 12a8 8 0 01-13.7 5.6"/><path d="M17 3v4h-4M7 21v-4h4"/></svg><span>مزامنة الآن</span><em>‹</em></button>
        <button type="button" data-a="theme"><svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 100 18 7 7 0 010-18z"/></svg><span>تبديل الثيم (${document.body.classList.contains('light') ? 'فاتح' : 'داكن'})</span><em>‹</em></button>
        <button type="button" data-a="help"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.2a2.5 2.5 0 114 2.1c-.9.7-1.6 1.2-1.6 2.4"/><circle cx="12" cy="17" r=".9"/></svg><span>مركز المساعدة</span><em>‹</em></button>
        <button type="button" data-a="share"><svg viewBox="0 0 24 24"><path d="M12 16V4M8 8l4-4 4 4"/><path d="M5 14v5h14v-5"/></svg><span>شارك التطبيق</span><em>‹</em></button>
        <button type="button" data-a="about"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v6M12 8h.01"/></svg><span>عن التطبيق</span><em>‹</em></button>
      </div>
      <button type="button" class="plogout" id="pOut">${u ? 'تسجيل الخروج' : 'تسجيل الدخول / حساب جديد'}</button>`;
    const A = window.SMC_AUTH;
    if (root.querySelector('#pLogin')) root.querySelector('#pLogin').onclick = () => A && A.open('login');
    root.querySelector('#pOut').onclick = () => { if (!u) { A && A.open('login'); return; } if (A) A.account(); };
    root.querySelectorAll('.plist button').forEach((b) => {
      b.onclick = () => {
        const a = b.dataset.a;
        if (a === 'account') { if (A) A.account(); else toast('الحساب مش متاح'); }
        else if (a === 'sync') { if (A) { toast('بزامن…'); A.syncNow().then(() => toast('المزامنة خلصت')).catch(() => toast('المزامنة فشلت')); } }
        else if (a === 'theme') { const t = document.getElementById('btnTheme'); if (t) t.click(); else document.body.classList.toggle('light'); go('profile'); }
        else if (a === 'share') { const link = location.origin + '/'; if (navigator.share) navigator.share({ title: 'SMC Chart', url: link }).catch(() => {}); else { navigator.clipboard && navigator.clipboard.writeText(link); toast('اتنسخ لينك التطبيق'); } }
        else if (a === 'help') sheet('مركز المساعدة', (box) => { box.innerHTML = `<div class="calrow"><b>الرسم</b><i>اختار أداة من الشريط فوق الشارت، وبعدين دوس على نقطة البداية والنهاية. المغناطيس بيلزق الرسمة بأعلى/أدنى/فتح/إغلاق الشمعة.</i></div><div class="calrow"><b>الحساب والمزامنة</b><i>سجّل دخول من «الحساب والإعدادات» عشان رسوماتك وقائمتك تتنقل بين الموبايل والكمبيوتر.</i></div><div class="calrow"><b>الرموز</b><i>كريبتو من Binance، وأسهم وذهب من Yahoo (متأخرة شوية).</i></div><div class="calrow"><b>تنبيه</b><i>التطبيق أداة تحليل مش نصيحة مالية.</i></div>`; });
        else if (a === 'about') sheet('عن التطبيق', (box) => { const _env = /preview/i.test(location.hostname) ? ' — نسخة المعاينة' : ''; box.innerHTML = `<div class="calrow"><b>الإصدار</b><i>${esc(ver)}${_env}</i></div><div class="calrow"><b>الشارت</b><i>TradingView Lightweight Charts™ (رخصة Apache 2.0)</i></div><div class="calrow"><b>البيانات</b><i>Binance · Yahoo (غير رسمية) · CoinGecko</i></div><div class="calrow"><b>تنويه</b><i>أداة دراسة وتحليل فقط، مش نصيحة شراء أو بيع.</i></div>`; });
      };
    });
  }
})();

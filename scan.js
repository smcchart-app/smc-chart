/* الماسح (بند 5): بيمسح قائمة السوق المختار (كريبتو / أسهم مصرية / ذهب / أسهم أمريكية / قائمة المراقبة)
   على فريم مختار، ويطلع لكل رمز: الاتجاه، آخر إشارة SMC، أقرب منطقة للسعر، ودرجة الفرصة 1-10.
   الدرجة = مقياس التقاء فني (وجود السعر في منطقة طلب/عرض جديدة + إشارة حديثة في نفس الاتجاه + اتجاه مؤيد + كسر سيولة) — معلومات سوق فقط، مش توصية.
   الأسهم المصرية يومي فقط. الذهب من Yahoo (عقود GC=F وصندوق GLD — سبوت XAUUSD=X مش متاح في Yahoo). مصادر مجانية فقط: Binance + Yahoo (نفس مصادر التطبيق). */
(function () {
  let busy = false;
  const TFKEY = 'scanTf', MKKEY = 'scanMkt';
  const MARKETS = {
    watch: { n: 'قائمتي', tfs: ['15m', '1h', '4h', '1d'] },
    crypto: { n: 'كريبتو', tfs: ['15m', '1h', '4h', '1d'], list: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'AVAXUSDT', 'LINKUSDT', 'LTCUSDT', 'TRXUSDT', 'DOTUSDT'].map((s) => ({ k: 'c', s })) },
    egx: { n: 'أسهم مصرية', tfs: ['1d'], list: ['COMI.CA', 'HRHO.CA', 'TMGH.CA', 'EAST.CA', 'SWDY.CA', 'ORAS.CA', 'ABUK.CA', 'FWRY.CA', 'ETEL.CA', 'EFIH.CA', 'PHDC.CA', 'MNHD.CA'].map((s) => ({ k: 's', s })) },
    gold: { n: 'ذهب', tfs: ['1h', '1d'], list: [{ k: 's', s: 'GC=F' }, { k: 's', s: 'GLD' }] },
    us: { n: 'أسهم أمريكية', tfs: ['15m', '1h', '1d'], list: ['AAPL', 'MSFT', 'GOOGL', 'AMZN', 'NVDA', 'TSLA', 'META', 'NFLX', 'AMD', 'SPY'].map((s) => ({ k: 's', s })) },
  };
  window.SMC_MARKETS = MARKETS;
  function agoTxt(t) {
    const s = Math.max(0, Math.floor(Date.now() / 1000 - t));
    const m = Math.floor(s / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);
    if (d >= 1) return 'من ' + d + (d === 1 ? ' يوم' : d === 2 ? ' يومين' : ' أيام');
    if (h >= 1) return 'من ' + h + (h === 1 ? ' ساعة' : h === 2 ? ' ساعتين' : h <= 10 ? ' ساعات' : ' ساعة');
    if (m >= 1) return 'من ' + m + ' د';
    return 'دلوقتي';
  }
  function analyze(cs) {
    const r = SMC.computeSMC(cs), n = cs.length, last = cs[n - 1].close;
    const ev = r.events.length ? r.events[r.events.length - 1] : null;
    const zones = [];
    (r.obs || []).forEach((o) => { const dist = Math.min(Math.abs(last - o.top), Math.abs(last - o.bottom)) / last * 100; const inside = last <= o.top && last >= o.bottom; if (inside || dist < 3) zones.push({ t: 'OB', dir: o.dir, inside, dist, fresh: o.fresh, top: o.top, bottom: o.bottom, idx: o.idx }); });
    (r.fvgs || []).forEach((f) => { const dist = Math.min(Math.abs(last - f.top), Math.abs(last - f.bottom)) / last * 100; const inside = last <= f.top && last >= f.bottom; if (inside || dist < 3) zones.push({ t: 'FVG', dir: f.dir, inside, dist, fresh: true, top: f.top, bottom: f.bottom, idx: f.idx }); });
    zones.sort((a, b) => (b.inside - a.inside) || (b.fresh - a.fresh) || (a.dist - b.dist));
    const zone = zones[0] || null;
    let score = 1;
    if (zone) {
      score += zone.inside ? (zone.fresh ? 4 : 3) : zone.dist < 0.5 ? 2 : zone.dist < 1.5 ? 1 : 0;
      if (ev && ev.dir === zone.dir && n - 1 - ev.to <= 10) score += ev.kind === 'CHoCH' ? 3 : 2;
      if (r.trend === zone.dir) score += 1;
      if ((r.grabs || []).some((g) => g.dir === zone.dir && n - 1 - g.idx <= 15)) score += 1;
    } else { score += (ev && n - 1 - ev.to <= 10 ? 1 : 0) + (r.trend !== 0 ? 1 : 0); }
    score = Math.max(1, Math.min(10, score));
    return { trend: r.trend, ev, evTime: ev ? cs[Math.min(ev.to, n - 1)].time : null, zone, last, score, hlEv: ev ? { kind: ev.kind, dir: ev.dir, price: ev.price, idx: ev.to, time: cs[Math.min(ev.to, n - 1)].time } : null, zoneTime: zone && zone.idx != null ? cs[Math.min(zone.idx, n - 1)].time : null };
  }
  function fillTf(n) {
    const mk = MARKETS[n.querySelector('#scMkt').value];
    const sel = n.querySelector('#scTf'), cur = store.get(TFKEY, '1h');
    sel.innerHTML = mk.tfs.map((t) => `<option value="${t}" ${t === (mk.tfs.includes(cur) ? cur : mk.tfs[0]) ? 'selected' : ''}>${t}</option>`).join('');
    sel.value = mk.tfs.includes(cur) ? cur : mk.tfs[0];
  }
  function renderInit() {
    const n = document.getElementById('tab-scan'); if (!n || n._init) return; n._init = 1;
    const mk = store.get(MKKEY, 'watch');
    n.innerHTML = `<div class="row" style="display:flex;gap:6px;margin-bottom:6px"><select class="in" id="scMkt" style="flex:1">${Object.keys(MARKETS).map((k) => `<option value="${k}" ${k === mk ? 'selected' : ''}>${MARKETS[k].n}</option>`).join('')}</select><select class="in" id="scTf" style="width:70px"></select><button class="btn b" id="scGo" style="flex:1">امسح الآن</button></div><div id="scOut"><div class="muted">اختار السوق والفريم ودوس امسح. بيطلع الاتجاه وآخر إشارة وأقرب منطقة ودرجة الفرصة (1-10). معلومات سوق فقط، مش توصية.</div></div>`;
    fillTf(n);
    n.querySelector('#scMkt').onchange = (e) => { store.set(MKKEY, e.target.value); fillTf(n); };
    n.querySelector('#scTf').onchange = (e) => store.set(TFKEY, e.target.value);
    n.querySelector('#scGo').onclick = run;
  }
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
  /* كل سوق الكريبتو: أعلى أزواج USDT سيولة على Binance (حد أقصى 120)، بتتجدد كل 6 ساعات */
  async function cryptoUniverse() {
    if (window._cUni && Date.now() - window._cUni.t < 6 * 3600 * 1000) return window._cUni.list;
    const a = await withTimeout(binGet('/api/v3/ticker/24hr'), 15000);
    const usdt = a.filter((x) => x.symbol.endsWith('USDT') && !/(UP|DOWN|BULL|BEAR)USDT$/.test(x.symbol));
    usdt.sort((x, y) => (+y.quoteVolume) - (+x.quoteVolume));
    const list = usdt.slice(0, 120).map((x) => ({ k: 'c', s: x.symbol }));
    window._cUni = { t: Date.now(), list };
    return list;
  }
  async function run() {
    if (busy) return; busy = true;
    const n = document.getElementById('tab-scan'), out = n.querySelector('#scOut'), tf = n.querySelector('#scTf').value, mkKey = n.querySelector('#scMkt').value, mk = MARKETS[mkKey];
    let list = mkKey === 'watch' ? S.watch.slice() : mk.list.slice();
    if (!list.length && mkKey === 'watch') { out.innerHTML = '<div class="muted">القائمة فاضية. ضيف رموز من تاب المراقبة الأول.</div>'; busy = false; return; }
    out.innerHTML = '<div class="scProgWrap"><div class="scProgIn"></div><span class="scProgTxt">بيجهز قائمة السوق...</span></div>';
    const progIn = out.querySelector('.scProgIn'), progTxt = out.querySelector('.scProgTxt');
    if (mkKey === 'crypto') {
      try { list = await cryptoUniverse(); } catch (e) { /* نكمل بالقائمة الاحتياطية الثابتة */ }
    }
    let yahooFallback = 0;
    const loadSym = async (s) => {
      /* جلب خفيف للكريبتو (300 شمعة تكفي التحليل) بدل 1000 */
      const lightCrypto = async () => {
        const iv = (typeof AGR !== 'undefined' && AGR[tf]) || tf;
        const d = await withTimeout(binGet('/api/v3/klines?symbol=' + s.s + '&interval=' + iv + '&limit=300'), 12000);
        const cs = parseK(d);
        return { candles: (typeof AGR !== 'undefined' && AGR[tf]) ? aggC(cs, TFS[tf]) : cs };
      };
      try { return s.k === 'c' ? await lightCrypto() : await withTimeout(loadCandles(s, tf), 12000); }
      catch (e) {
        if (s.k === 'c') {
          /* مصدر بديل مجاني: Yahoo للكريبتو (BTCUSDT -> BTC-USD) لما Binance يتقطع */
          const ys = s.s.replace(/(USDT|USDC)$/i, '-USD');
          const base = tf === '4h' ? '1h' : (YF[tf] ? tf : '1d');
          const r = await withTimeout(loadCandles({ k: 's', s: ys }, base), 12000);
          if (tf === '4h') r.candles = aggC(r.candles, 4 * 3600);
          yahooFallback++;
          return r;
        }
        throw e;
      }
    };
    const rows = [];
    let done = 0;
    try {
      /* دفعات متوازية صغيرة (4) مع timeout لكل رمز وتخطي الفاشل */
      const queue = list.slice();
      const worker = async () => {
        while (queue.length) {
          const s = queue.shift();
          progTxt.textContent = 'تم ' + done + ' من ' + list.length + ' رمز — ' + s.s;
          try {
            const r = await loadSym(s);
            if (r.candles && r.candles.length >= 30) { const a = analyze(r.candles); a.sym = s; rows.push(a); }
            else rows.push({ sym: s, err: 'بيانات قليلة' });
          } catch (e) { rows.push({ sym: s, err: 'فشل الجلب (شبكة)' }); }
          done++;
          progIn.style.width = (done * 100 / list.length) + '%';
          progTxt.textContent = 'تم ' + done + ' من ' + list.length + ' رمز';
          await new Promise((x) => setTimeout(x, 80));
        }
      };
      await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
    } finally { busy = false; }
    rows.sort((a, b) => (b.score || 0) - (a.score || 0));
    const now = new Date(), ts = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    const tPill = (t) => `<span class="scPill ${t === 1 ? 'up' : t === -1 ? 'dn' : 'fl'}">${t === 1 ? 'صاعد' : t === -1 ? 'هابط' : 'عرضي'}</span>`;
    const badge = (sc) => `<b class="scb ${sc >= 7 ? 'hi' : sc >= 4 ? 'md' : 'lo'}" title="درجة الفرصة">${sc}<small>/10</small></b>`;
    const favKeys = new Set(S.watch.map((w) => symKey(w)));
    const okRows = rows.filter((a) => !a.err), errRows = rows.filter((a) => a.err);
    const favRows = okRows.filter((a) => favKeys.has(symKey(a.sym)));
    const restRows = okRows.filter((a) => !favKeys.has(symKey(a.sym)));
    const card = (a) => {
      const ev = a.ev ? `<span class="scPill ${a.ev.dir === 1 ? 'up' : 'dn'}">${a.ev.kind} ${a.ev.dir === 1 ? '▲' : '▼'}</span><span class="scAgo">${agoTxt(a.evTime)}</span>` : '<span class="scPill fl">مفيش إشارة</span>';
      const zn = a.zone ? `<span class="scLbl">المنطقة:</span><span class="${a.zone.dir === 1 ? 'up' : 'dn'}">${a.zone.inside ? 'داخل ' : ''}${a.zone.t} ${a.zone.dir === 1 ? 'طلب' : 'عرض'}${a.zone.fresh ? ' جديدة' : ''}</span>${a.zone.inside ? '' : `<small class="muted"> ${a.zone.dist.toFixed(1)}%</small>`}` : '<span class="scLbl">المنطقة:</span><span class="muted">مفيش قريبة</span>';
      const star = favKeys.has(symKey(a.sym)) ? '<span style="color:#f0b90b">⭐</span>' : '';
      return `<div class="scCard ${a.score >= 7 ? 'hi' : a.score >= 4 ? 'md' : 'lo'}" data-s="${a.sym.s}" data-k="${a.sym.k}"><div class="scTop"><span class="scSym">${a.sym.s}</span>${star}<span class="scChips">${tPill(a.trend)}</span>${badge(a.score)}</div><div class="scLine">${ev}</div><div class="scLine">${zn}</div><div class="scLine"><span class="scLbl">السعر:</span><span class="scP">${fmtP(a.last)}</span></div></div>`;
    };
    let html = okRows.length ? '<div class="scSort">↓ مرتب حسب درجة الفرصة</div>' : '';
    if (favRows.length) html += '<div class="scSort" style="color:#f0b90b">⭐ من قائمتك</div>' + favRows.map(card).join('') + (restRows.length ? '<div class="scSort">باقي السوق</div>' : '');
    html += restRows.map(card).join('');
    html += errRows.map((a) => `<div class="scCard lo" data-s="${a.sym.s}" data-k="${a.sym.k}"><div class="scTop"><span class="scSym">${a.sym.s}</span><span class="scChips"><span class="scPill fl">فشل: ${a.err}</span></span></div></div>`).join('');
    html += `<div class="muted" style="margin-top:6px;font-size:11px">${mk.n} · فريم ${tf} · ${list.length} رمز · كريبتو: Binance${yahooFallback ? ' (مع ' + yahooFallback + ' رمز من Yahoo لانقطاع Binance)' : ''} · أسهم وذهب: Yahoo (متأخرة) · وقت المسح ${ts}. درجة الفرصة = مقياس التقاء فني، معلومات سوق فقط مش توصية شراء أو بيع.</div>`;
    out.innerHTML = html;
    out.querySelectorAll('.scCard').forEach((r) => r.onclick = async () => {
      const s = { k: r.dataset.k, s: r.dataset.s };
      const a = rows.find((x) => !x.err && x.sym.s === s.s && x.sym.k === s.k);
      if (a) {
        window.__scanHL = { key: symKey(s), tf, ev: a.hlEv, zone: a.zone && a.zone.top != null ? { t: a.zone.t, dir: a.zone.dir, top: a.zone.top, bottom: a.zone.bottom, time: a.zoneTime } : null, scrolled: 0 };
      }
      await S.act.setSymbol(s);
      if (S.act.tf !== tf) await S.act.setTf(tf);
      try { refreshTop(); } catch (e) {}
      if (innerWidth <= 820) document.getElementById('side').classList.add('hide');
    });
  }
  /* التاب بيضاف هنا عشان نفضل وحدة منفصلة */
  const tabs = document.querySelector('#side .tabs');
  if (tabs && !tabs.querySelector('[data-t="scan"]')) {
    const b = document.createElement('button'); b.dataset.t = 'scan'; b.textContent = 'الماسح';
    tabs.appendChild(b);
    const c = document.createElement('div'); c.id = 'tab-scan'; c.className = 'tabc'; c.hidden = true;
    const anchor = document.getElementById('tab-alerts'); anchor.parentNode.insertBefore(c, anchor.nextSibling);
    b.onclick = () => { document.querySelectorAll('#side .tabs button').forEach((x) => x.classList.toggle('on', x === b)); document.querySelectorAll('.tabc').forEach((x) => x.hidden = x.id !== 'tab-scan'); renderInit(); };
  }
  /* زرار مباشر في الشريط العلوي يفتح البانل على تاب الماسح */
  const hdr = document.getElementById('btnPanel');
  if (hdr && !document.getElementById('btnScan')) {
    const sb = document.createElement('button'); sb.id = 'btnScan'; sb.className = 'tb'; sb.textContent = '🔎'; sb.title = 'الماسح';
    sb.onclick = () => {
      const side = document.getElementById('side'); side.classList.remove('hide');
      const b = document.querySelector('#side .tabs [data-t="scan"]'); if (b) b.click();
    };
    hdr.parentNode.insertBefore(sb, hdr);
  }
  renderInit();
})();

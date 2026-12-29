/* Multi-chart sync, symbol compare, chart templates. Loaded after ind2ui.js. */
(function () {
  if (!S.sync) S.sync = store.get('sync', { time: true, cross: true, sym: false, tf: false });
  if (!S.tpl) S.tpl = store.get('tpl', {});
  const saveSync = () => store.set('sync', S.sync), saveTpl = () => store.set('tpl', S.tpl);
  let lock = false;
  const others = (p) => S.panes.filter((q) => q !== p && q.alive !== false);

  /* time + crosshair sync, wired per pane once */
  function wire(p) {
    if (p._syncWired || !p.chart) return; p._syncWired = true;
    p.chart.timeScale().subscribeVisibleTimeRangeChange((r) => {
      if (lock || !S.sync.time || !r || S.panes.length < 2) return; lock = true;
      try { others(p).forEach((q) => { try { q.chart.timeScale().setVisibleRange({ from: r.from, to: r.to }); } catch (e) {} }); } finally { setTimeout(() => (lock = false), 30); }
    });
    p.chart.subscribeCrosshairMove((m) => {
      if (!S.sync.cross || S.panes.length < 2) return;
      others(p).forEach((q) => {
        try {
          if (!m || !m.time) { q.chart.clearCrosshairPosition(); return; }
          const bar = q.data.find((c) => c.time === m.time) || null; if (!bar) { q.chart.clearCrosshairPosition(); return; }
          q.chart.setCrosshairPosition(bar.close, m.time, q.series);
        } catch (e) {}
      });
    });
  }
  const wireAll = () => S.panes.forEach(wire);
  { const _rb = Pane.prototype.refreshInd; Pane.prototype.refreshInd = function () { const r = _rb.apply(this, arguments); try { wire(this); wireAll(); } catch (e) {} return r; }; }

  /* symbol / timeframe sync */
  { const _ss = Pane.prototype.setSymbol; Pane.prototype.setSymbol = async function (sym, keepTf) { const r = await _ss.apply(this, arguments); if (S.sync.sym && !Pane._syncing && S.panes.length > 1) { Pane._syncing = true; try { for (const q of others(this)) await _ss.call(q, sym, keepTf); } finally { Pane._syncing = false; } } return r; }; }
  { /* v121: مزامنة الفريم بين الشارتات بتشتغل بالتوازي مش واحدة ورا التانية */ const _st = Pane.prototype.setTf; Pane.prototype.setTf = async function (tf) { const r = await _st.apply(this, arguments); if (S.sync.tf && !Pane._syncing && S.panes.length > 1) { Pane._syncing = true; try { await Promise.all(others(this).map((q) => _st.call(q, tf))); } finally { Pane._syncing = false; } } return r; }; }

  /* compare symbols (rebased to the main price at the first common bar) */
  const symOf = (t) => { t = t.trim().toUpperCase(); return /(USDT|USDC|FDUSD|BUSD|BTC|ETH|BNB|TRY|EUR)$/.test(t) && !t.includes('.') && !t.includes('=') && !t.startsWith('^') ? { k: 'c', s: t } : { k: 's', s: t }; };
  const cache = {};
  async function getC(sym, tf) { const key = sym.k + sym.s + tf; const h = cache[key]; if (h && Date.now() - h.t < 60000) return h.c; const r = await loadCandles(sym, tf); cache[key] = { t: Date.now(), c: r.candles }; return r.candles; }
  const CMPC = ['#ffeb3b', '#00e5ff', '#e040fb', '#69f0ae'];
  Pane.prototype.refreshCmp = async function () {
    (this.cmpS || []).forEach((s) => { try { this.chart.removeSeries(s); } catch (e) {} }); this.cmpS = [];
    const list = S.cmp || []; const my = ++this._cmpTok;
    for (let i = 0; i < list.length; i++) {
      try {
        const c = await getC(list[i], this.tf); if (my !== this._cmpTok || !c.length || !this.data.length) return;
        const m = new Map(c.map((x) => [x.time, x.close])); let t0 = null, base = 0, b0 = 0;
        for (const x of this.data) { if (m.has(x.time)) { t0 = x.time; base = m.get(x.time); b0 = x.close; break; } }
        if (t0 == null) continue;
        const s = this.chart.addLineSeries({ color: CMPC[i % CMPC.length], lineWidth: 1.5, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false, title: list[i].s });
        s.setData(this.data.filter((x) => m.has(x.time)).map((x) => ({ time: x.time, value: m.get(x.time) / base * b0 }))); this.cmpS.push(s);
      } catch (e) { toast('تعذر تحميل ' + list[i].s + ' للمقارنة'); }
    }
  };
  Pane.prototype._cmpTok = 0;
  { const _rx = Pane.prototype.refreshX; Pane.prototype.refreshX = function () { const r = _rx.apply(this, arguments); try { const sig = (S.cmp ? S.cmp.length : 0) + '|' + this.data.length + '|' + this.tf; if (sig !== this._cmpSig) { this._cmpSig = sig; if ((S.cmp && S.cmp.length) || (this.cmpS || []).length) this.refreshCmp(); } } catch (e) {} return r; }; }
  if (!S.cmp) S.cmp = store.get('cmp', []);
  { const _ch = Pane.prototype.chips; Pane.prototype.chips = function () { _ch.apply(this, arguments); const box = $('.lg', this.el); if (!box) return; (S.cmp || []).forEach((c, i) => { const b = document.createElement('button'); b.className = 'chip'; b.style.borderColor = CMPC[i % CMPC.length]; b.innerHTML = `مقارنة ${c.s} <u>✕</u>`; b.onclick = (ev) => { ev.stopPropagation(); S.cmp.splice(i, 1); store.set('cmp', S.cmp); S.panes.forEach((p) => { p.refreshX(); }); }; box.appendChild(b); }); }; }

  /* templates */
  const snap = () => JSON.stringify({ ind: S.ind, ind2: S.ind2, smc: S.smc, subH: S.subH || 0 });
  function applyTpl(name) {
    const t = S.tpl[name]; if (!t) return; const o = JSON.parse(t);
    S.ind = Object.assign(S.ind, o.ind); S.ind.c = o.ind.c; S.ind.ma = o.ind.ma; Object.keys(S.ind2).forEach((k) => delete S.ind2[k]); Object.assign(S.ind2, o.ind2); Object.keys(S.smc).forEach((k) => delete S.smc[k]); Object.assign(S.smc, o.smc);
    saveInd(); saveSmc(); store.set('ind2', S.ind2); if (o.subH) { S.subH = o.subH; document.documentElement.style.setProperty('--subh', o.subH + 'px'); store.set('subH', o.subH); }
    S.panes.forEach((p) => { p.refreshInd(); p.sig = null; }); refreshTop(); toast('اتطبق التنسيق: ' + name);
  }

  function openSync() {
    const tl = Object.keys(S.tpl);
    modal(`<div class="mh"><b>مزامنة الشارتات والمقارنة والتنسيقات</b><span style="flex:1"></span><button class="btn" id="syX">تم</button></div><div class="mb">
      <div class="tg"><label><input type="checkbox" id="sy_time" ${S.sync.time ? 'checked' : ''}> مزامنة الوقت والتحريك بين الشارتات</label></div>
      <div class="tg"><label><input type="checkbox" id="sy_cross" ${S.sync.cross ? 'checked' : ''}> مزامنة الكروس هير</label></div>
      <div class="tg"><label><input type="checkbox" id="sy_sym" ${S.sync.sym ? 'checked' : ''}> نفس الرمز في كل الشارتات</label></div>
      <div class="tg"><label><input type="checkbox" id="sy_tf" ${S.sync.tf ? 'checked' : ''}> نفس الفريم في كل الشارتات</label></div>
      <div class="muted">للشارتات المتعددة اضغط ◫ أو ▦ فوق. المزامنة بتشتغل لما يكون في أكتر من شارت.</div><hr style="border-color:var(--line)">
      <b>مقارنة رموز</b><div class="row"><input class="in" id="cmpQ" placeholder="مثال: ETHUSDT أو AAPL أو ^GSPC أو COMI.CA"><button class="btn" id="cmpAdd">أضف</button></div>
      <div class="muted">الخط بيتعاد قياسه على سعر الشارت عند أول شمعة مشتركة، عشان تقارن الأداء النسبي.</div><hr style="border-color:var(--line)">
      <b>تنسيقات محفوظة</b><div class="row"><input class="in" id="tplN" placeholder="اسم التنسيق (مثال: سكالبينج)"><button class="btn" id="tplS">حفظ الحالي</button></div>
      <div id="tplL">${tl.length ? tl.map((n) => `<div class="row"><span style="flex:1">${n}</span><button class="btn" data-ap="${n}">طبّق</button><button class="btn" data-dl="${n}">✕</button></div>`).join('') : '<div class="muted">مفيش تنسيقات محفوظة</div>'}</div>
      <div class="muted">التنسيق بيحفظ المؤشرات وإعداداتها وSMC وارتفاع اللوحات السفلية.</div></div>`, (bx) => {
      $('#syX', bx).onclick = closeModal;
      [['time', 'sy_time'], ['cross', 'sy_cross'], ['sym', 'sy_sym'], ['tf', 'sy_tf']].forEach(([k, id]) => ($('#' + id, bx).onchange = (e) => { S.sync[k] = e.target.checked; saveSync(); }));
      $('#cmpAdd', bx).onclick = () => { const v = $('#cmpQ', bx).value.trim(); if (!v) return; if ((S.cmp || []).length >= 4) return toast('أقصى 4 مقارنات'); S.cmp.push(symOf(v)); store.set('cmp', S.cmp); S.panes.forEach((p) => p.refreshX()); closeModal(); };
      $('#tplS', bx).onclick = () => { const n = $('#tplN', bx).value.trim(); if (!n) return toast('اكتب اسم للتنسيق'); S.tpl[n] = snap(); saveTpl(); openSync(); toast('اتحفظ التنسيق'); };
      $$('[data-ap]', bx).forEach((b) => (b.onclick = () => { applyTpl(b.dataset.ap); closeModal(); }));
      $$('[data-dl]', bx).forEach((b) => (b.onclick = () => { delete S.tpl[b.dataset.dl]; saveTpl(); openSync(); }));
    });
  }
  window.openSync = openSync;
  const btn = document.createElement('button'); btn.id = 'btnSync'; btn.className = 'tb'; btn.textContent = '🔗 مزامنة'; const bl = $('#btnLib'); bl.parentNode.insertBefore(btn, bl.nextSibling); btn.onclick = openSync;
  wireAll();
})();

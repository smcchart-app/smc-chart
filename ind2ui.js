/* Indicator library UI + rendering (extends Pane). Loaded after app.js. */
(function () {
  const IND = window.IND2, REG = IND.REG;
  REG.push({ id: 'vp', name: 'Volume Profile (المدى الظاهر)', grp: 'v', needsVol: true, p: { rows: 48, wid: 30, va: 70 }, lbl: { rows: 'عدد الصفوف', wid: 'العرض % من الشارت', va: 'Value Area %' }, c: { up: '#26a69a', dn: '#ef5350', poc: '#ffd54f' }, clbl: { up: 'لون الشراء', dn: 'لون البيع', poc: 'لون POC' } });
  if (!S.ind2) S.ind2 = store.get('ind2', {});
  const save = () => store.set('ind2', S.ind2);
  const st = (id) => S.ind2[id] || (S.ind2[id] = { on: false, p: {}, c: {} });
  const refreshAllX = () => S.panes.forEach((p) => { p.refreshX(); p.sig = null; });

  function attachHandle(pane, sb) {
    const h = document.createElement('div'); h.className = 'sh'; h.innerHTML = '<span></span>'; sb.appendChild(h);
    h.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); const y0 = e.clientY, h0 = sb.getBoundingClientRect().height, maxH = Math.max(90, pane.getBoundingClientRect().height * 0.6 / Math.max(1, pane.querySelectorAll('.sub.show').length)); try { h.setPointerCapture(e.pointerId); } catch (_) {}
      const mv = (ev) => { const v = Math.round(Math.max(60, Math.min(maxH, h0 + (y0 - ev.clientY)))); document.documentElement.style.setProperty('--subh', v + 'px'); S.subH = v; };
      const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); store.set('subH', S.subH); S.panes.forEach((p) => p.resize()); };
      h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
    });
  }

  Pane.prototype.mkDyn = function (id) {
    this.dyn = this.dyn || {};
    if (this.dyn[id]) return this.dyn[id];
    const host = document.createElement('div'); host.className = 'sub dyn show'; host.innerHTML = '<span class="sublabel"></span>'; this.el.appendChild(host); attachHandle(this.el, host);
    const o = this.baseOpts(), ch = LightweightCharts.createChart(host, { ...o, timeScale: { ...o.timeScale, visible: false }, handleScroll: false, handleScale: false });
    return (this.dyn[id] = { host, ch, ser: [], pl: [] });
  };
  Pane.prototype.rmDyn = function (id) { const x = this.dyn && this.dyn[id]; if (!x) return; try { x.ch.remove(); } catch (e) {} x.host.remove(); delete this.dyn[id]; };

  function lineOpts(l) { return { color: l.c, lineWidth: l.w, lineStyle: l.st, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, lineVisible: !l.dots, pointMarkersVisible: !!l.dots, pointMarkersRadius: 1.5 }; }
  function lineData(d, l) { const o = []; for (let i = 0; i < d.length; i++) { const v = l.a[i]; if (l.perPoint) { if (v) o.push({ time: d[i].time, value: v.v, color: v.c }); continue; } if (IND.isn(v)) { if (l.gaps) o.push({ time: d[i].time }); continue; } o.push({ time: d[i].time, value: v }); } return o; }
  function histData(d, h) { const o = []; let prev = null; for (let i = 0; i < d.length; i++) { const v = h.a[i]; if (IND.isn(v)) { prev = null; continue; } let c = h.up; if (h.mode === 'sign') c = v >= 0 ? h.up : h.dn; else if (h.mode === 'rise') c = prev == null || v >= prev ? h.up : h.dn; else if (h.mode === 'thr') c = v >= h.thr ? h.up : h.dn; else if (h.mode === 'sqz') c = v > 0 ? (prev != null && v < prev ? h.up2 : h.up) : (prev != null && v > prev ? h.dn2 : h.dn); o.push({ time: d[i].time, value: v, color: c }); prev = v; } return o; }

  Pane.prototype.refreshX = function () {
    const d = this.data; if (!d || !this.chart) return;
    (this.x2S || []).forEach((s) => { try { this.chart.removeSeries(s); } catch (e) {} }); this.x2S = [];
    (this.x2PL || []).forEach((l) => { try { this.series.removePriceLine(l); } catch (e) {} }); this.x2PL = [];
    this.noVol = [];
    this.stats = null; this.trades = null;
    for (const reg of REG) {
      const s = S.ind2[reg.id];
      if (!s || !s.on || reg.grp === 'v') { if (reg.grp === 'p') this.rmDyn(reg.id); continue; }
      if (reg.needsVol && !IND.hasVol(d)) { this.noVol.push(reg.name); if (reg.grp === 'p') this.rmDyn(reg.id); continue; }
      let out; try { out = reg.run(d, Object.assign({}, reg.p, s.p), Object.assign({}, reg.c, s.c), { ivl: this.ivl(), htf: reg.id === 'mine' ? this.htfD() : null }); } catch (e) { console.warn(e); continue; }
      if (out.stats) this.stats = out.stats;
      if (reg.id === 'mine') this.trades = out.trades || [];
      if (reg.id === 'mine') { this.sigs = (out.markers || []).filter((m) => m.t === 'شراء' || m.t === 'بيع').map((m) => m.i); if (!this.sigs.length) this.stats = this.stats.concat(['مفيش إشارات دخول في الشموع المحملة (' + d.length + ' شمعة): الشروط ما اتحققتش، مش عطل. جرّب فريم/رمز تاني أو قلّل ADX']); else this.stats = this.stats.concat(['إشارات الدخول: ' + this.sigs.length + ' (اضغط 📍 آخر إشارة)']); }
      if (reg.grp === 'o') {
        let firstS = null;
        (out.lines || []).forEach((l) => { const x = this.chart.addLineSeries(lineOpts(l)); x.setData(lineData(d, l)); this.x2S.push(x); if (!firstS) firstS = x; });
        (out.levels || []).forEach((lv) => this.x2PL.push(this.series.createPriceLine({ price: lv.v, color: lv.c, lineWidth: 1, lineStyle: 2, title: lv.t || '', axisLabelVisible: true })));
        if (out.markers && out.markers.length && firstS) firstS.setMarkers(out.markers.map((m) => ({ time: d[m.i].time, position: m.pos, shape: m.shape, color: m.c, text: m.t })));
      } else if (reg.grp === 'p') {
        const x = this.mkDyn(reg.id); x.ser.forEach((q) => { try { x.ch.removeSeries(q); } catch (e) {} }); x.ser = []; x.pl = [];
        (out.hists || []).forEach((h) => { const q = x.ch.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false }); q.setData(histData(d, h)); x.ser.push(q); });
        (out.lines || []).forEach((l) => { const q = x.ch.addLineSeries(lineOpts(l)); q.setData(lineData(d, l)); x.ser.push(q); });
        const base = x.ser[0], lines = (out.lines || []).length ? x.ser[(out.hists || []).length] : base;
        if (base) (out.levels || []).forEach((lv) => x.pl.push(base.createPriceLine({ price: lv.v, color: '#555a68', lineWidth: 1, lineStyle: 2, axisLabelVisible: false })));
        if (out.markers && out.markers.length && lines) lines.setMarkers(out.markers.map((m) => ({ time: d[m.i].time, position: m.pos, shape: m.shape, color: m.c, text: m.t })));
        $('.sublabel', x.host).textContent = out.label || reg.name;
      }
    }
    this.chips && this.chips();
    this.el.style.setProperty('--ns', Math.max(1, this.el.querySelectorAll('.sub.show').length));
    setTimeout(() => this.syncSubs(this.chart.timeScale().getVisibleLogicalRange()), 80);
  };
  { const _ri = Pane.prototype.refreshInd; Pane.prototype.refreshInd = function () { const r = _ri.apply(this, arguments); try { this.refreshX(); } catch (e) { console.warn(e); } return r; }; }
  { const _ss = Pane.prototype.syncSubs; Pane.prototype.syncSubs = function (r) { _ss.call(this, r); if (!r || !this.dyn) return; for (const k in this.dyn) { try { this.dyn[k].ch.timeScale().setVisibleLogicalRange(r); } catch (e) {} } }; }
  { const _ch = Pane.prototype.chips; Pane.prototype.chips = function () { _ch.apply(this, arguments); const box = $('.lg', this.el); if (!box) return; for (const reg of REG) { const s = S.ind2[reg.id]; if (!s || !s.on) continue; const warn = reg.needsVol && this.noVol && this.noVol.indexOf(reg.name) >= 0; const b = document.createElement('button'); b.className = 'chip'; b.style.borderColor = warn ? '#ef5350' : (reg.c && Object.values(Object.assign({}, reg.c, s.c))[0]) || '#8b93a7'; b.innerHTML = `${reg.name.split(' (')[0]}${warn ? ' ⚠ مفيش حجم' : ''} <u>✕</u>`; b.onclick = (ev) => { ev.stopPropagation(); s.on = false; save(); refreshAllX(); }; box.appendChild(b);
      if (reg.id === 'mine') { const pn = this, g = document.createElement('button'); g.className = 'chip'; g.style.borderColor = '#ff9800'; g.textContent = '📍 آخر إشارة (' + ((pn.sigs || []).length) + ')'; g.onclick = (ev) => { ev.stopPropagation(); const L = pn.sigs || []; if (!L.length) { toast('مفيش إشارات دخول في الشموع المحملة'); return; } const i = L[L.length - 1], t = pn.data[i].time, span = Math.max(40, Math.min(120, pn.data.length)) * pn.ivl(); try { pn.chart.timeScale().setVisibleRange({ from: t - span * 0.6, to: Math.min(pn.data[pn.data.length - 1].time + pn.ivl() * 5, t + span * 0.6) }); } catch (e) {} toast('آخر إشارة: ' + new Date(t * 1000).toLocaleString('ar-EG')); }; box.appendChild(g); } } }; }

  /* شموع يومية للفلتر الأعلى (استراتيجيتي) */
  Pane.prototype.htfD = function () {
    const k = symKey(this.sym), s = S.ind2.mine; if (!s || !s.on || this.ivl() >= 86400) return null;
    if (this._htf && this._htf.k === k) return this._htf.d;
    if (!this._htfBusy) { this._htfBusy = true; loadCandles(this.sym, '1d').then((r) => { this._htf = { k, d: r.candles || [] }; }).catch(() => { this._htf = { k, d: [] }; }).finally(() => { this._htfBusy = false; try { this.refreshX(); } catch (e) {} }); }
    return null;
  };
  /* خطوط كل صفقة: دخول / وقف أولي / خروج مع السعر */
  function drawTrades(pane, ctx, ps) {
    const T = pane.trades, d = pane.data; if (!T || !T.length || !d.length) return; const ts = pane.chart.timeScale(), Y = (v) => pane.series.priceToCoordinate(v), X = (i) => ts.timeToCoordinate(d[Math.max(0, Math.min(d.length - 1, i))].time);
    const f = (v) => (v >= 1000 ? v.toFixed(1) : v >= 10 ? v.toFixed(2) : v.toFixed(4));
    ctx.save(); ctx.font = '10px sans-serif'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
    const tag = (txt, x, y, col, al) => { const w = ctx.measureText(txt).width + 8; let x0 = al === 'r' ? x - w : x; x0 = Math.max(2, Math.min(ps.w - w - 2, x0)); ctx.fillStyle = col; ctx.fillRect(x0, y - 7, w, 14); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(txt, x0 + w / 2, y); };
    for (const t of T) {
      let x0 = X(t.i0), x1 = X(t.i1); if (x0 == null || x1 == null) continue; if (x1 < -5 || x0 > ps.w + 5) continue;
      const ye = Y(t.ep), ys = Y(t.s0); if (ye == null || ys == null) continue; const win = t.open ? null : t.pnl > 0, xc = Math.max(x0, 0), xe = Math.min(x1, ps.w);
      ctx.lineWidth = 1.2; ctx.setLineDash([]); ctx.strokeStyle = '#42a5f5'; ctx.beginPath(); ctx.moveTo(xc, ye); ctx.lineTo(xe, ye); ctx.stroke();
      ctx.setLineDash([4, 3]); ctx.strokeStyle = '#ef5350'; ctx.beginPath(); ctx.moveTo(xc, ys); ctx.lineTo(xe, ys); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(66,165,245,.07)'; if (win != null) { ctx.fillStyle = win ? 'rgba(38,166,154,.10)' : 'rgba(239,83,80,.10)'; } const yx = t.open ? null : Y(t.xp); if (yx != null) ctx.fillRect(xc, Math.min(ye, yx), xe - xc, Math.abs(yx - ye));
      if (x0 >= 0 && x0 <= ps.w) tag('دخول ' + f(t.ep), x0 + 2, ye, '#1e88e5', 'l');
      if (x0 >= 0 && x0 <= ps.w) tag('وقف ' + f(t.s0), x0 + 2, ys + (t.dir > 0 ? 8 : -8), '#c62828', 'l');
      if (!t.open && yx != null && x1 >= 0 && x1 <= ps.w) { tag('خروج ' + f(t.xp) + ' (' + (t.pct >= 0 ? '+' : '') + t.pct.toFixed(1) + '%)', x1 - 2, yx + (t.dir > 0 ? (win ? -9 : 9) : (win ? 9 : -9)), win ? '#2e7d32' : '#c62828', 'r'); ctx.fillStyle = win ? '#26a69a' : '#ef5350'; ctx.beginPath(); ctx.arc(x1, yx, 3.5, 0, 7); ctx.fill(); }
      if (t.open && x1 >= 0 && x1 <= ps.w + 60) { const yn = Y(t.stopNow); if (yn != null) tag('وقف حالي ' + f(t.stopNow), Math.min(x1, ps.w) - 2, yn, '#ad1457', 'r'); }
    }
    ctx.restore();
  }
  { const _ds2 = Pane.prototype.drawSMC; Pane.prototype.drawSMC = function (ctx, ps) { _ds2.call(this, ctx, ps); try { drawTrades(this, ctx, ps); } catch (e) {} const st2 = this.stats; if (!st2 || !st2.length) return; ctx.save(); ctx.font = '11px sans-serif'; ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.textBaseline = 'top'; const wd = Math.min(ps.w - 8, Math.max(...st2.map((t) => ctx.measureText(t).width)) + 12), x0 = 6, y0 = Math.max(34, (ps.h || this.plotSize().h) - st2.length * 15 - 16); ctx.fillStyle = 'rgba(19,23,34,.82)'; ctx.fillRect(x0, y0, wd, st2.length * 15 + 8); ctx.strokeStyle = '#363a45'; ctx.strokeRect(x0, y0, wd, st2.length * 15 + 8); st2.forEach((t, i) => { ctx.fillStyle = i === 0 ? '#ff9800' : (t.indexOf('معطّل') >= 0 || t.indexOf('بيحمّل') >= 0 || t.indexOf('متجاهَل') >= 0 ? '#ffb74d' : '#d1d4dc'); ctx.fillText(t, x0 + wd - 6, y0 + 5 + i * 15); }); ctx.restore(); }; }

  /* Volume Profile on the overlay canvas */
  { const _ds = Pane.prototype.drawSMC; Pane.prototype.drawSMC = function (ctx, ps) { _ds.call(this, ctx, ps); const s = S.ind2.vp; if (s && s.on) { try { drawVP(this, ctx, ps, s); } catch (e) {} } }; }
  function drawVP(pane, ctx, ps, s) {
    const d = pane.data, p = Object.assign({}, REG.find((r) => r.id === 'vp').p, s.p), C = Object.assign({}, REG.find((r) => r.id === 'vp').c, s.c);
    if (!d.length) return; if (!IND.hasVol(d)) { ctx.fillStyle = '#ef5350'; ctx.font = '11px sans-serif'; ctx.textAlign = 'right'; ctx.fillText('Volume Profile: مفيش حجم حقيقي للرمز ده', ps.w - 8, 14); return; }
    const r = pane.chart.timeScale().getVisibleLogicalRange(); if (!r) return; const i0 = Math.max(0, Math.floor(r.from)), i1 = Math.min(d.length - 1, Math.ceil(r.to)); if (i1 <= i0) return;
    let lo = Infinity, hi = -Infinity; for (let i = i0; i <= i1; i++) { if (d[i].low < lo) lo = d[i].low; if (d[i].high > hi) hi = d[i].high; } if (!(hi > lo)) return;
    const R = Math.max(10, Math.min(120, p.rows | 0)), bh = (hi - lo) / R, up = new Array(R).fill(0), dn = new Array(R).fill(0);
    for (let i = i0; i <= i1; i++) { const c = d[i], a = Math.max(0, Math.floor((c.low - lo) / bh)), b = Math.min(R - 1, Math.floor((c.high - lo) / bh)), n = b - a + 1, v = c.volume / n, arr = c.close >= c.open ? up : dn; for (let k = a; k <= b; k++) arr[k] += v; }
    const tot = up.map((x, k) => x + dn[k]); let poc = 0, mx = 0, sum = 0; tot.forEach((x, k) => { sum += x; if (x > mx) { mx = x; poc = k; } });
    let a = poc, b = poc, acc = tot[poc]; while (acc < sum * p.va / 100 && (a > 0 || b < R - 1)) { const l = a > 0 ? tot[a - 1] : -1, u = b < R - 1 ? tot[b + 1] : -1; if (u >= l) { b++; acc += tot[b]; } else { a--; acc += tot[a]; } }
    const maxW = ps.w * p.wid / 100, Y = (pr) => pane.series.priceToCoordinate(pr);
    for (let k = 0; k < R; k++) { if (!tot[k]) continue; const y1 = Y(lo + (k + 1) * bh), y2 = Y(lo + k * bh); if (y1 == null || y2 == null) continue; const h = Math.max(1, y2 - y1 - 1), w1 = maxW * up[k] / mx, w2 = maxW * dn[k] / mx, inVA = k >= a && k <= b, al = inVA ? 0.5 : 0.25; ctx.fillStyle = hexA(C.up, al); ctx.fillRect(ps.w - w1 - w2, y1, w1, h); ctx.fillStyle = hexA(C.dn, al); ctx.fillRect(ps.w - w2, y1, w2, h); }
    const yp = Y(lo + (poc + 0.5) * bh); if (yp != null) { ctx.strokeStyle = C.poc; ctx.lineWidth = 1.2; ctx.setLineDash([5, 3]); ctx.beginPath(); ctx.moveTo(ps.w - maxW - 6, yp); ctx.lineTo(ps.w, yp); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = C.poc; ctx.font = '9px sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText('POC', ps.w - maxW - 8, yp - 1); }
  }

  /* v154: مكتبة المؤشرات — بترسم جوه نافذة المؤشرات الموحّدة (تاب) */
  const LGRP = { o: 'فوق الشارت', p: 'لوحات سفلية', v: 'على الشارت (حجم)' };
  function libRows() {
    return ['o', 'p', 'v'].map((g) => {
      const items = REG.filter((r) => (r.grp || 'o') === g);
      if (!items.length) return '';
      return `<div class="lgh" data-g="${g}">${LGRP[g]} <span class="lgc">${items.length}</span></div>` + items.map((r) => {
        const s = st(r.id), P = Object.assign({}, r.p, s.p), C = Object.assign({}, r.c, s.c);
        const flds = Object.keys(r.p).map((k) => `<label class="lf">${r.lbl[k]}<input type="number" inputmode="decimal" step="any" data-id="${r.id}" data-k="${k}" value="${P[k]}"></label>`).join('')
          + Object.keys(r.c).map((k) => `<label class="lf">${r.clbl[k]}<input type="color" data-id="${r.id}" data-c="${k}" value="${C[k]}"></label>`).join('');
        return `<div class="lrow${s.on ? ' on' : ''}" data-name="${(r.name + ' ' + r.id).toLowerCase()}"><div class="lh"><button class="lsw${s.on ? ' on' : ''}" data-on="${r.id}" role="switch" aria-checked="${s.on ? 'true' : 'false'}"><i></i></button><span class="lnm">${r.name}${r.approx ? ' <small class="bd">≈ تقريب</small>' : ''}${r.needsVol ? ' <small class="bd">📊 حجم</small>' : ''}</span><button class="lgr${s.on ? '' : ' dim'}" data-set="${r.id}" aria-label="إعدادات ${r.name}">⚙</button></div><div class="ls" hidden>${flds}<button class="tb" data-reset="${r.id}">رجّع الافتراضي</button></div></div>`;
      }).join('');
    }).join('');
  }
  function renderLibInto(host) {
    if (!host) return;
    host.innerHTML = `<div class="libw"><input class="in libq" id="libQ" type="search" placeholder="ابحث: RSI، vwap، ict…" autocomplete="off" autocapitalize="off" spellcheck="false"><div class="libn" id="libN"></div><div id="libL">${libRows()}</div><div class="muted libnote">كل المؤشرات بتتحسب جوه المتصفح. اللي عليه ≈ تقريب من عندي، و📊 محتاج حجم حقيقي (مش متاح للفوركس من Yahoo). الإعدادات بتفتح لما تشغّل المؤشر أو تدوس ⚙.</div></div>`;
    const L = $('#libL', host), Q = $('#libQ', host), N = $('#libN', host);
    const count = () => { N.textContent = `مفعّل ${REG.filter((r) => st(r.id).on).length} من ${REG.length}`; };
    const filt = () => {
      const q = Q.value.trim().toLowerCase(); let shown = 0;
      $$('.lrow', L).forEach((x) => { const hit = !q || x.dataset.name.includes(q); x.hidden = !hit; if (hit) shown++; });
      $$('.lgh', L).forEach((h) => { let n = 0; for (let e = h.nextElementSibling; e && !e.classList.contains('lgh'); e = e.nextElementSibling) if (e.classList.contains('lrow') && !e.hidden) n++; h.hidden = !n; });
      let none = $('#libNone', host);
      if (!shown) { if (!none) { none = document.createElement('div'); none.id = 'libNone'; none.className = 'muted'; none.style.padding = '10px 4px'; none.textContent = 'مفيش مؤشر بالاسم ده'; L.appendChild(none); } none.hidden = false; } else if (none) none.hidden = true;
    };
    Q.oninput = filt;
    $$('[data-on]', L).forEach((b) => (b.onclick = () => {
      const id = b.dataset.on, s = st(id), row = b.closest('.lrow');
      if (!s.on && window.__smcCanIndicator && !window.__smcCanIndicator()) return;
      s.on = !s.on; b.classList.toggle('on', s.on); b.setAttribute('aria-checked', s.on ? 'true' : 'false');
      row.classList.toggle('on', s.on); row.querySelector('[data-set]').classList.toggle('dim', !s.on);
      row.querySelector('.ls').hidden = !s.on;
      save(); refreshAllX(); count();
      if (s.on) setTimeout(() => { try { row.scrollIntoView({ block: 'nearest' }); } catch (e) {} }, 40);
    }));
    $$('[data-set]', L).forEach((b) => (b.onclick = () => {
      const id = b.dataset.set, s = st(id), row = b.closest('.lrow'), t = row.querySelector('.ls');
      if (!s.on && window.__smcCanIndicator && !window.__smcCanIndicator()) return;
      if (!s.on) { s.on = true; row.classList.add('on'); row.querySelector('[data-on]').classList.add('on'); b.classList.remove('dim'); t.hidden = false; save(); refreshAllX(); count(); setTimeout(() => { try { row.scrollIntoView({ block: 'nearest' }); } catch (e) {} }, 40); return; }
      t.hidden = !t.hidden;
    }));
    $$('input[data-k]', L).forEach((i) => (i.onchange = () => { const v = parseFloat(i.value); if (!isFinite(v)) return; st(i.dataset.id).p[i.dataset.k] = v; save(); refreshAllX(); }));
    $$('input[data-c]', L).forEach((i) => (i.oninput = () => { st(i.dataset.id).c[i.dataset.c] = i.value; save(); refreshAllX(); }));
    $$('[data-reset]', L).forEach((b) => (b.onclick = () => { const id = b.dataset.reset; S.ind2[id] = { on: st(id).on, p: {}, c: {} }; save(); refreshAllX(); renderLibInto(host); }));
    count();
  }
  window.renderLibInto = renderLibInto;
  window.openLib = () => { if (typeof openInd === 'function') openInd('l'); };
  const btn = document.createElement('button'); btn.id = 'btnLib'; btn.className = 'tb'; btn.textContent = '📚 مكتبة'; const bi = $('#btnInd'); bi.parentNode.insertBefore(btn, bi.nextSibling); btn.onclick = () => window.openLib();
  S.panes.forEach((p) => { try { p.refreshX(); } catch (e) {} });
})();

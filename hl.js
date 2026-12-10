/* خطوط أعلى قمة وأدنى قاع في النطاق الظاهر (زي تريدنج فيو) — طلب المستخدم 2026-12-08.
   خطان منقطان رفيعان بلون خافت بيتحدثوا مع التمرير والتكبير، وتوجل من قائمة 📊 المؤشرات.
   خط السعر الحالي موجود أصلا في السيريز (priceLineVisible). الوحدة منفصلة وبتعمل monkey-patch زي باقي الوحدات. */
(function () {
  const KEY = 'hlLines', COL = 'rgba(178,181,190,0.55)';
  /* v69: الخط بيبدأ من الشمعة اللي فيها القمة/القاع ويمتد لقدام بس (سيريز خط من نقطتين، مش priceLine ممتد للخلف) */
  function ensure(p) {
    if (p._hlHi || !p.chart) return;
    const mk = () => p.chart.addLineSeries({ color: COL, lineWidth: 1, lineStyle: 1, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false, autoscaleInfoProvider: () => null });
    p._hlHi = mk(); p._hlLo = mk();
  }
  function update(p) {
    try {
      if (!p || !p.series || !p.data || !p.data.length) return;
      ensure(p);
      const on = !!store.get(KEY, 1);
      const rg = p.chart.timeScale().getVisibleLogicalRange();
      if (!rg) return;
      const d = p.data, from = Math.max(0, Math.floor(rg.from)), to = Math.min(d.length - 1, Math.ceil(rg.to));
      let hi = -Infinity, lo = Infinity, hi_i = -1, lo_i = -1;
      for (let i = from; i <= to; i++) { const c = d[i]; if (c.high > hi) { hi = c.high; hi_i = i; } if (c.low < lo) { lo = c.low; lo_i = i; } }
      if (!on || !isFinite(hi) || !isFinite(lo) || hi_i < 0 || lo_i < 0) { p._hlHi.setData([]); p._hlLo.setData([]); return; }
      const tl = d[d.length - 1].time, seg = (i, v) => (d[i].time >= tl ? [{ time: tl, value: v }] : [{ time: d[i].time, value: v }, { time: tl, value: v }]);
      p._hlHi.setData(seg(hi_i, hi)); p._hlLo.setData(seg(lo_i, lo));
    } catch (e) {}
  }
  function hook(p) {
    if (p._hlHook || !p.chart) return;
    p._hlHook = 1;
    p.chart.timeScale().subscribeVisibleLogicalRangeChange(() => update(p));
    update(p);
  }
  const _ra = Pane.prototype.refreshAll;
  Pane.prototype.refreshAll = function () { const r = _ra.apply(this, arguments); try { hook(this); } catch (e) {} return r; };
  /* توجل في قائمة 📊 */
  const m = document.getElementById('indMenu');
  if (m) {
    const it = document.createElement('button');
    const syncIt = () => { const on = !!store.get(KEY, 1); it.innerHTML = '<span class="chk">' + (on ? '✓' : '') + '</span>قمة/قاع الظاهر'; it.classList.toggle('on', on); };
    it.onclick = () => { store.set(KEY, store.get(KEY, 1) ? 0 : 1); syncIt(); S.panes.forEach((p) => update(p)); };
    m.appendChild(it); syncIt();
  }
  setInterval(() => { try { S.panes.forEach((p) => { if (p._hlHook) update(p); }); } catch (e) {} }, 5000);
  if (window.S && S.panes) S.panes.forEach((p) => { try { hook(p); } catch (e) {} });
})();

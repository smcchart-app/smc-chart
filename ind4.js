/* v92 — مرحلة ٢ج: ZigZag + Fractals + Session VWAP (باندات).
   كل الحسابات جوه المتصفح من شموع الشارت. مفيش أي إشارات شراء/بيع هنا ومفيش وعود نتائج.
   الموديول ده مستقل تمامًا: مش بيلمس smc.js ولا «استراتيجيتي» ولا أي مؤشر شغال. */
(function () {
  const IND2 = window.IND2; if (!IND2 || !IND2.REG) return;
  const REG = IND2.REG, isn = IND2.isn, stdev = IND2.stdev;
  const L = (a, c, w = 1.5, st = 0, extra) => Object.assign({ a, c, w, st }, extra || {});
  const add = (o) => REG.push(o);
  const col = (d, k) => d.map((x) => x[k]);

  /* ---------- ZigZag: بيربط القمم/القيعان المهمة بنسبة انعكاس ---------- */
  function zigzagCalc(d, pct, depth) {
    const n = d.length, out = new Array(n).fill(null), piv = [];
    if (n < 2) return { out, piv };
    pct = Math.max(0.05, pct); depth = Math.max(1, depth | 0);
    let dir = 1, hiI = 0, hiP = d[0].high, loI = 0, loP = d[0].low, lastI = -depth;
    for (let i = 1; i < n; i++) {
      const x = d[i];
      if (dir > 0) {
        if (x.high > hiP) { hiP = x.high; hiI = i; }
        if (hiP > 0 && (hiP - x.low) / hiP * 100 >= pct && i - hiI >= depth && hiI - lastI >= depth) {
          piv.push({ i: hiI, p: hiP, t: 1 }); lastI = hiI; dir = -1; loP = x.low; loI = i;
        }
      } else {
        if (x.low < loP) { loP = x.low; loI = i; }
        if (loP > 0 && (x.high - loP) / loP * 100 >= pct && i - loI >= depth && loI - lastI >= depth) {
          piv.push({ i: loI, p: loP, t: -1 }); lastI = loI; dir = 1; hiP = x.high; hiI = i;
        }
      }
    }
    piv.forEach((q) => { out[q.i] = q.p; });
    return { out, piv };
  }
  add({ id: 'zigzag', name: 'ZigZag (قمم وقيعان)', grp: 'o', p: { pct: 1.5, depth: 3 }, lbl: { pct: 'نسبة الانعكاس %', depth: 'أقل عدد شموع بين النقطتين' },
    c: { c: '#ffb300' }, clbl: { c: 'اللون' },
    run: (d, p, C) => {
      const z = zigzagCalc(d, p.pct, p.depth);
      const dots = z.piv.map((q) => ({ v: q.p, c: q.t > 0 ? '#26a69a' : '#ef5350' }));
      const per = new Array(d.length).fill(null);
      z.piv.forEach((q) => { per[q.i] = { v: q.p, c: q.t > 0 ? '#26a69a' : '#ef5350' }; });
      return { lines: [L(z.out, C.c, 1.5, 0, { gaps: false }), L(per, '#26a69a', 1, 0, { dots: true, perPoint: true })], label: 'ZigZag ' + p.pct + '%' };
    } });

  /* ---------- Fractals: قمة/قاع أعلى (أو أقل) من شموع حواليه ---------- */
  add({ id: 'fractals', name: 'Fractals (فركتال)', grp: 'o', p: { n: 2 }, lbl: { n: 'عدد الشموع على كل جانب' },
    c: { up: '#26a69a', dn: '#ef5350' }, clbl: { up: 'قمة', dn: 'قاع' },
    run: (d, p, C) => {
      const n = Math.max(1, p.n | 0), N = d.length, per = new Array(N).fill(null), mk = [];
      for (let i = n; i < N - n; i++) {
        let isUp = true, isDn = true;
        for (let j = i - n; j <= i + n; j++) {
          if (j === i) continue;
          if (d[j].high >= d[i].high) isUp = false;
          if (d[j].low <= d[i].low) isDn = false;
        }
        if (isUp) { per[i] = { v: d[i].high, c: C.up }; mk.push({ i, pos: 'aboveBar', shape: 'arrowDown', c: C.up }); }
        else if (isDn) { per[i] = { v: d[i].low, c: C.dn }; mk.push({ i, pos: 'belowBar', shape: 'arrowUp', c: C.dn }); }
      }
      return { lines: [L(per, C.up, 1, 0, { dots: true, perPoint: true })], markers: mk.slice(-300), label: 'Fractals ' + n };
    } });

  /* ---------- Session VWAP: بيبدأ من جديد كل جلسة (بالساعة اللي تختارها) + باندات ---------- */
  add({ id: 'svwap', name: 'Session VWAP + باندات', grp: 'o', needsVol: true, p: { anchor: 0, m1: 1, m2: 2, bands: 1 }, lbl: { anchor: 'بداية الجلسة (ساعة UTC)', m1: 'الباند الأول (σ)', m2: 'الباند التاني (σ)', bands: 'إظهار الباندات (1 = نعم)' },
    c: { c: '#ffd54f', b: '#90a4ae' }, clbl: { c: 'لون VWAP', b: 'لون الباندات' },
    run: (d, p, C) => {
      const N = d.length, anchor = ((Math.round(p.anchor) % 24) + 24) % 24;
      const vw = new Array(N).fill(null), u1 = new Array(N).fill(null), l1 = new Array(N).fill(null), u2 = new Array(N).fill(null), l2 = new Array(N).fill(null);
      let sess = null, pv = 0, vv = 0, pv2 = 0;
      for (let i = 0; i < N; i++) {
        const x = d[i];
        const si = Math.floor((x.time - anchor * 3600) / 86400);
        if (si !== sess) { sess = si; pv = 0; vv = 0; pv2 = 0; }
        const tp = (x.high + x.low + x.close) / 3, v = x.volume || 0;
        pv += tp * v; vv += v; pv2 += tp * tp * v;
        if (vv > 0) {
          const m = pv / vv, va = Math.max(0, pv2 / vv - m * m), sd = Math.sqrt(va);
          vw[i] = m;
          if (p.bands) { u1[i] = m + p.m1 * sd; l1[i] = m - p.m1 * sd; u2[i] = m + p.m2 * sd; l2[i] = m - p.m2 * sd; }
        }
      }
      const lines = [L(vw, C.c, 1.8)];
      if (p.bands) lines.push(L(u1, C.b, 1, 0, { gaps: true }), L(l1, C.b, 1, 0, { gaps: true }), L(u2, C.b, 1, 0, { gaps: true }), L(l2, C.b, 1, 0, { gaps: true }));
      return { lines, label: 'Session VWAP (' + anchor + ':00 UTC)' };
    } });
})();

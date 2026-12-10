/* طلب المستخدم: "الغي كل الموقوف" — إخفاء الرموز الملغاة/الموقوفة من Binance (حالة غير TRADING زي BREAK).
   1) البحث: نتائج الكريبتو بتتفلتر بحالة exchangeInfo (كاش يومي عشان الموبايل).
   2) تنظيف المحفوظ عند الفتح: أي رمز كريبتو موقوف يتمسح من المراقبة والتنبيهات، وأي شارت عليه يتحول لـ BTCUSDT.
   الرموز اللي مش لاقيين لها حالة (بيانات ناقصة) بنسيبها زي ما هي — بنحذف المؤكد إنه موقوف بس. */
(function () {
  let statusMap = null;
  async function statuses() {
    if (statusMap) return statusMap;
    const c = store.get('exStatus', null);
    if (c && c.m && Date.now() - c.t < 864e5) return (statusMap = c.m);
    statusMap = {};
    try {
      const a = await binGet('/api/v3/exchangeInfo');
      a.symbols.forEach((s) => { statusMap[s.symbol] = s.status; });
      store.set('exStatus', { t: Date.now(), m: statusMap });
    } catch (e) { statusMap = c && c.m ? c.m : {}; }
    return statusMap;
  }
  const orig = window.loadUniverse;
  window.loadUniverse = async function () {
    const u = await orig();
    const st = await statuses();
    return Object.keys(st).length ? u.filter((s) => !st[s] || st[s] === 'TRADING') : u;
  };
  (async () => {
    const st = await statuses(); if (!Object.keys(st).length) return;
    const dead = (s) => st[s] && st[s] !== 'TRADING';
    let removed = 0;
    const w0 = S.watch.length;
    S.watch = S.watch.filter((x) => !(x.k === 'c' && dead(x.s)));
    if (S.watch.length !== w0) { removed += w0 - S.watch.length; store.set('watch', S.watch); renderWatch(); }
    const a0 = S.alerts.length;
    S.alerts = S.alerts.filter((a) => !(a.key && a.key.indexOf('c:') === 0 && dead(a.name)));
    if (S.alerts.length !== a0) { removed += a0 - S.alerts.length; saveAlerts(); renderAlerts(); }
    S.panes.forEach((p) => {
      if (p.sym.k === 'c' && dead(p.sym.s)) { removed++; p.setSymbol({ k: 'c', s: 'BTCUSDT' }); }
    });
    if (removed) { saveCfg(); toast('اتحذف ' + removed + ' رمز موقوف من Binance'); }
  })();
})();

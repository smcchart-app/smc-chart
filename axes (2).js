/* علامة "موقوف؟" في هيدر البانل لو آخر شمعة أقدم من 4 أيام أو 10 فريمات —
   زي BTCSTUSDT الملغي من Binance من نوفمبر 2022 (آخر بياناته 28 نوفمبر 2022) وكان بيظهر "مباشر" غلط. */
/* + v115: محور السعر الأيمن بقى متجاوب مع عرض الشاشة — أضيق على الموبايل 360–412
   (كان 54px على الموبايل؛ بقى 44px على شاشات ≤420، و54 على التابلت، و72 على الديسكتوب) */
(function () {
  function tune() {
    var w = Math.min(window.innerWidth || 360, document.documentElement.clientWidth || 360);
    if (w <= 420) return { fs: 9, mw: 40 };
    if (w <= 820) return { fs: 10, mw: 54 };
    return { fs: 11, mw: 72 };
  }
  const orig = Pane.prototype.baseOpts;
  Pane.prototype.baseOpts = function () {
    const o = orig.call(this);
    const t = tune();
    o.layout.fontSize = t.fs; o.rightPriceScale.minimumWidth = t.mw;
    return o;
  };
  function apply() {
    const t = tune();
    S.panes.forEach((p) => {
      const charts = [p.chart];
      for (const k in p) if (k.indexOf('ch_') === 0 && p[k] && p[k].applyOptions) charts.push(p[k]);
      charts.forEach((ch) => { try { ch.applyOptions({ layout: { fontSize: t.fs }, rightPriceScale: { minimumWidth: t.mw } }); } catch (e) {} });
    });
  }
  apply();
  let tm = null;
  window.addEventListener('resize', () => { clearTimeout(tm); tm = setTimeout(apply, 150); });
  window.addEventListener('orientationchange', () => { setTimeout(apply, 250); });
  const oHead = Pane.prototype.head;
  Pane.prototype.head = function (loading, err) {
    oHead.call(this, loading, err);
    const l = this.data[this.data.length - 1]; if (!l || this.rp) return;
    const tfSec = (typeof TFS !== 'undefined' && TFS[this.tf]) || 3600;
    if (Date.now() / 1000 - l.time > Math.max(4 * 86400, 10 * tfSec)) {
      const pt = $('.pt', $('.phead', this.el));
      if (pt) pt.textContent = this.tf.toUpperCase() + ' · موقوف؟ آخر بيانات ' + new Date(l.time * 1000).toLocaleDateString('en-GB');
    }
  };
  S.panes.forEach((p) => p.head(false));
})();

/* علامة "موقوف؟" في هيدر البانل لو آخر شمعة أقدم من 4 أيام أو 10 فريمات —
   زي BTCSTUSDT الملغي من Binance من نوفمبر 2022 (آخر بياناته 28 نوفمبر 2022) وكان بيظهر "مباشر" غلط. */
/* + طلب لاحق: تصغير عرض محور السعر الأيمن (خط أصغر + عرض أدنى أقل) على الموبايل مع إبقاء الأرقام مقروءة.
   الفراغ السفلي ومحور التاريخ بدون أي تغيير. */
(function () {
  const mob = matchMedia('(pointer:coarse)').matches || innerWidth <= 820;
  const fs = mob ? 10 : 11, mw = mob ? 54 : 72;
  const orig = Pane.prototype.baseOpts;
  Pane.prototype.baseOpts = function () {
    const o = orig.call(this);
    o.layout.fontSize = fs; o.rightPriceScale.minimumWidth = mw;
    return o;
  };
  S.panes.forEach((p) => p.chart.applyOptions({ layout: { fontSize: fs }, rightPriceScale: { minimumWidth: mw } }));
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

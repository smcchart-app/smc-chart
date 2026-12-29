/* حالة «الرمز غير متاح»: لما الرمز يفشل تحميله بنخفي سلم الأسعار وعلامات السعر خالص
   وبنحط لافتة واضحة فوق مساحة الشارت، عشان مفيش رقم أو مدى سعر لرمز قديم يتقرأ كسعر للرمز الحالي
   (بالذات في صورة مصدّرة). الحالة بتتشال أوتوماتيك أول ما الرمز يرجع يحمّل.
   v84: (١) متابعة تغيّر الرسالة كمان مش الحالة بس (رمز فاشل ← رمز فاشل تاني)،
        (٢) بناء عناصر بـtextContent بدل innerHTML (نص جاي من اسم الرمز/رسالة المزوّد)،
        (٣) تصحيح `;;` في CSS. */
(function () {
  if (typeof Pane === 'undefined' || !Pane.prototype.head) return;
  if (!document.getElementById('deaduiStyle')) {
    const st = document.createElement('style'); st.id = 'deaduiStyle';
    st.textContent = '.deadbadge{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:4}'
      + '.deadbadge>i{font-style:normal;text-align:center;padding:14px 20px;border-radius:10px;background:rgba(19,23,34,.94);'
      + 'border:1px solid #2a2e39;box-shadow:0 6px 24px rgba(0,0,0,.45);font-family:-apple-system,Segoe UI,Roboto,Tahoma,sans-serif}'
      + '.deadbadge b{display:block;color:#ef5350;font-size:15px;font-weight:700;margin-bottom:6px}'
      + '.deadbadge u{display:block;text-decoration:none;color:#d1d4dc;font-size:12px;font-weight:600}'
      + '.deadbadge s{display:block;text-decoration:none;color:#787b86;font-size:11px;font-weight:500;margin-top:7px}';
    document.head.appendChild(st);
  }
  function build(p) {
    const b = document.createElement('div'); b.className = 'deadbadge';
    const i = document.createElement('i');
    const t = document.createElement('b'); t.textContent = p.deadTitle || 'الرمز غير متاح';
    const u = document.createElement('u');
    const s = document.createElement('s'); s.textContent = 'جرّب رمز تاني أو فريم تاني';
    i.appendChild(t); i.appendChild(u); i.appendChild(s); b.appendChild(i);
    p.wrap.appendChild(b);
    return b;
  }
  function apply(p) {
    const dead = !!(p.dead && p.errMsg && p.sym && p.sym.s);
    const msg = dead ? String(p.errMsg || 'البيانات غير متاحة هنا') : '';
    const ttl = dead ? String(p.deadTitle || 'الرمز غير متاح') : '';
    if (p._deadUI === dead && p._deadMsg === msg && p._deadTtl === ttl) return;
    p._deadUI = dead; p._deadMsg = msg; p._deadTtl = ttl;
    try { p.chart.applyOptions({ rightPriceScale: { visible: !dead } }); } catch (e) {}
    p.el.classList.toggle('dead', dead);
    let b = p.el.querySelector('.deadbadge');
    if (dead) {
      if (!b) b = build(p);
      const tb = b.querySelector('b'); if (tb && tb.textContent !== ttl) tb.textContent = ttl;
      const u = b.querySelector('u');
      if (u && u.textContent !== msg) u.textContent = msg;
      b.hidden = false; b.style.display = 'flex';
    } else if (b) { b.hidden = true; b.style.display = 'none'; }
  }
  const _head = Pane.prototype.head;
  Pane.prototype.head = function () { _head.apply(this, arguments); try { apply(this); } catch (e) {} };
  const _load = Pane.prototype.load;
  Pane.prototype.load = async function () { const r = await _load.apply(this, arguments); try { apply(this); } catch (e) {} return r; };
})();

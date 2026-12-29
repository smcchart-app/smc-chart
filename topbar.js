/* v131: تنظيم البار العلوي — على 390px كان فيه عناصر كتير بره الشاشة (المكتبة، المزامنة،
   الاختبار، إعادة التشغيل، التخطيطات، الثيم، ملء الشاشة، المراقبة، السكانر، الحساب، والقائمة ☰ نفسها).
   الحل: السطح فيه اللي بيتستخدم كل يوم بس (الرمز، الفريم، نوع الشارت، المؤشرات، إعادة تشغيل، ⋯)
   والباقي جوه قائمة ⋯ — نفس العناصر بنفس الوظائف، مفيش حاجة اتشالت. */
(function () {
  const MOVE = ['htf', 'btnShare', 'btnLib', 'btnSync', 'btnTest', 'btnMst', 'btnSltp', 'btnTheme', 'btnFs', 'btnWatch', 'btnScan', 'acctBtn', 'btnPanel'];
  function mk() {
    if (document.getElementById('moreBtn')) return;
    const top = document.getElementById('top'); if (!top) return;
    const b = document.createElement('button');
    b.id = 'moreBtn'; b.className = 'tb'; b.textContent = '⋯'; b.title = 'المزيد'; b.setAttribute('aria-label', 'المزيد');
    const m = document.createElement('div'); m.id = 'moreMenu'; m.hidden = true;
    top.appendChild(b); document.body.appendChild(m);
    b.onclick = (e) => { e.stopPropagation(); if (m.hidden) { const r = b.getBoundingClientRect(); m.style.top = Math.round(r.bottom + 4) + 'px'; m.style.left = Math.max(6, Math.round(r.right - 200)) + 'px'; } m.hidden = !m.hidden; b.classList.toggle('on', !m.hidden); };
    document.addEventListener('pointerdown', (e) => { if (!m.hidden && !m.contains(e.target) && e.target !== b) { m.hidden = true; b.classList.remove('on'); } }, true);
  }
  function organize() {
    mk();
    const m = document.getElementById('moreMenu'); if (!m) return;
    MOVE.forEach((id) => { const el = document.getElementById(id); if (el && el.parentNode !== m) { if (!el.__mtb) { el.__mtb = 1; el.addEventListener('click', () => { m.hidden = true; const bb = document.getElementById('moreBtn'); if (bb) bb.classList.remove('on'); }); } m.appendChild(el); } });
    const lay = document.getElementById('layouts'); if (lay && lay.parentNode !== m) m.appendChild(lay);
    const rp = document.getElementById('btnReplay');
    if (rp) { rp.textContent = '⏪'; rp.title = 'إعادة تشغيل'; }
  }
  const tick = () => { try { organize(); } catch (e) {} };
  setTimeout(tick, 250); setTimeout(tick, 1200); setTimeout(tick, 2800);
  try { new MutationObserver(() => { const m = document.getElementById('moreMenu'); if (!m || m.children.length < 5) setTimeout(tick, 80); }).observe(document.getElementById('top'), { childList: true }); } catch (e) {}
})();

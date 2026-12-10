/* قائمة المؤشرات المجمعة 📊 + زرار الشاشة الكاملة (بند 1 و6 من التحسينات المعتمدة).
   بيجمع ƒx مؤشرات / SMC / ماستر / أهداف في قائمة واحدة؛ الأزرار الأصلية بتفضل موجودة ومخفية وبتتنادى عن بعد. */
(function () {
  const wrap = document.getElementById('btnInd'); if (!wrap) return;
  const btn = document.createElement('button'); btn.id = 'btnIndMenu'; btn.className = 'tb'; btn.textContent = '📊'; btn.title = 'المؤشرات';
  wrap.parentNode.insertBefore(btn, wrap);
  const m = document.createElement('div'); m.id = 'indMenu'; m.hidden = true; document.body.appendChild(m);
  const rows = [
    { id: 'btnInd', t: 'ƒx مؤشرات', tog: false },
    { id: 'btnSMC', t: 'SMC', tog: true },
    { id: 'btnMst', t: '🎓 ماستر', tog: true },
    { id: 'btnSltp', t: '🎯 أهداف', tog: true },
  ];
  rows.forEach((r) => {
    const el = document.getElementById(r.id); if (!el) return;
    el.style.display = 'none';
    const it = document.createElement('button'); it.dataset.for = r.id;
    it.onclick = () => { el.click(); sync(); if (!r.tog) m.hidden = true; };
    m.appendChild(it); r.it = it;
  });
  function sync() { rows.forEach((r) => { if (!r.it) return; const el = document.getElementById(r.id); const on = !!(el && el.classList.contains('on')); r.it.innerHTML = (r.tog ? '<span class="chk">' + (on ? '✓' : '') + '</span>' : '') + r.t; r.it.classList.toggle('on', on); }); }
  btn.onclick = (e) => { e.stopPropagation(); const r = btn.getBoundingClientRect(); m.style.top = (r.bottom + 4) + 'px'; m.style.left = Math.max(4, Math.min(r.left, window.innerWidth - 150)) + 'px'; sync(); m.hidden = !m.hidden; };
  document.addEventListener('click', (e) => { if (!m.hidden && !m.contains(e.target) && e.target !== btn) m.hidden = true; });
  /* شاشة كاملة */
  const fs = document.createElement('button'); fs.id = 'btnFs'; fs.className = 'tb'; fs.textContent = '⛶'; fs.title = 'شاشة كاملة';
  fs.onclick = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else document.documentElement.requestFullscreen().catch(() => {}); };
  const bp = document.getElementById('btnPanel'); if (bp) bp.parentNode.insertBefore(fs, bp);
})();

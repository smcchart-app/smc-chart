/* البانل الجانبي الأيمن (المراقبة/تجريبي/تنبيهات):
   - زرار ⭐ في الهيدر: توجل بضغطة يفتح البانل على تبويب المراقبة أو يقفله.
   - الاختيار بيتحفظ (فتح/قفل يفضل زي ما سيبه عند إعادة الفتح).
   - زرار ✕ جوه البانل نفسه للإغلاق الواضح على الموبايل.
   (☰ btnPanel الأصلي شغال زي ما هو وبيتحفظ برضه) */
(function () {
  const side = document.getElementById('side'); if (!side) return;
  const KEY = 'sideOpen';
  const saved = store.get(KEY, null);
  if (saved === true) side.classList.remove('hide');
  if (saved === false) side.classList.add('hide');
  const sv = () => store.set(KEY, !side.classList.contains('hide'));

  const panel = document.getElementById('btnPanel');
  const btn = document.createElement('button');
  btn.id = 'btnWatch'; btn.className = 'tb'; btn.title = 'قائمة المراقبة'; btn.textContent = '⭐';
  panel.parentNode.insertBefore(btn, panel);
  btn.onclick = () => {
    const wtab = document.querySelector('#side .tabs button[data-t="watch"]');
    const open = !side.classList.contains('hide');
    const onWatch = wtab && wtab.classList.contains('on');
    if (open && onWatch) { side.classList.add('hide'); sv(); return; }
    side.classList.remove('hide');
    wtab && wtab.click();
    sv();
  };
  panel.addEventListener('click', () => setTimeout(sv, 0));

  const tabs = side.querySelector('.tabs');
  if (tabs) {
    const x = document.createElement('button');
    x.id = 'sideX'; x.textContent = '✕'; x.title = 'إخفاء القائمة';
    x.style.cssText = 'flex:none;margin-inline-start:auto;background:none;border:0;color:var(--mut);font-size:15px;padding:8px 10px;cursor:pointer';
    x.onclick = () => { side.classList.add('hide'); sv(); };
    tabs.appendChild(x);
  }
})();

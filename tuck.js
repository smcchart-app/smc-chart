/* زرار على حرف القائمة الجانبية الشمال: يدخلها ويخرجها، وحالتها بتتحفظ */
(function () {
  const tools = document.getElementById('tools'); if (!tools) return;
  const tog = document.createElement('button'); tog.id = 'toolsTog'; tog.type = 'button';
  tools.parentNode.insertBefore(tog, tools.nextSibling);
  const apply = () => { const t = !!S.tucked; tools.classList.toggle('tucked', t); tog.textContent = t ? '❯' : '❮'; tog.title = t ? 'إظهار قائمة الرسم' : 'إخفاء قائمة الرسم'; };
  S.tucked = store.get('tucked', false);
  tog.onclick = () => { S.tucked = !S.tucked; store.set('tucked', S.tucked); apply(); };
  apply();
})();

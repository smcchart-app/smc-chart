/* رقم الإصدار الظاهر في الفوتر + تحديث تلقائي مرة واحدة لما توصل نسخة جديدة من الـ Service Worker */
(function () {
  const VER = 'smcc-v114';
  window.__SMCC_V = VER;
  function showVer() {
    const f = document.getElementById('foot'); if (!f || f._ver) return; f._ver = 1;
    const s = document.createElement('span');
    s.id = 'verTag';
    s.textContent = ' · ' + VER.replace('smcc-', '');
    s.style.cssText = 'opacity:.55;font-size:10px;white-space:nowrap';
    f.appendChild(s);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showVer); else showVer();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (e) => {
      const d = e.data || {};
      if (d.type === 'smcc-version' && d.v && d.v !== window.__SMCC_V) {
        if (sessionStorage.getItem('smccUpd') === d.v) return;
        sessionStorage.setItem('smccUpd', d.v);
        location.reload();
      }
    });
  }
})();

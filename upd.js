/* رقم الإصدار الظاهر في الفوتر + تحديث تلقائي مرة واحدة لما توصل نسخة جديدة من الـ Service Worker */
(function () {
  const VER = 'smcc-v181';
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
    /* v146: كل الملفات مربوطة بإصدار واحد — لو الـSW الشغال بنسخة مختلفة نحدّثه ونعمل reload مرة واحدة */
    const once = (v) => {
      if (sessionStorage.getItem('smccUpd') === v) return false;
      sessionStorage.setItem('smccUpd', v);
      return true;
    };
    navigator.serviceWorker.addEventListener('message', (e) => {
      const d = e.data || {};
      if (d.type === 'smcc-version' && d.v && d.v !== window.__SMCC_V && once(d.v)) location.reload();
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      try { reg.update(); } catch (e) {}
      const ask = () => {
        const c = navigator.serviceWorker.controller;
        if (c) { try { c.postMessage({ type: 'smcc-who' }); } catch (e) {} }
      };
      ask();
      setTimeout(ask, 1500);
    }).catch(() => {});
  }
})();

/* native.js — طبقة أندرويد 3.1: إشعارات أصلية، مشاركة أصلية، شريط سفلي أصلي،
   زرار رجوع متحضّر، منع أي أثر للمتصفح، وإطفاء الـService Worker عشان أي تحديث
   في الموقع يوصل من أول فتحة.
   بيتحقن في أول الـ<head> (قبل أي سكربت في الصفحة) وكمان عند نهاية التحميل كاحتياط. */
(function () {
  var A = window.SMCApp;
  if (!A) return;

  var LIVE = (location.hostname !== 'app.local');

  /* 0) الـService Worker: هو اللي كان بيخلي التطبيق يخدم نسخة قديمة من الكاش.
        أونلاين: بنلغي أي تسجيل قديم، وبنبلّغ الأبليكيشن لو الصفحة كانت متحكَّم فيها
        عشان يعمل reload واحد بس، وبعدها بنقفل الـAPI نفسه فمافيش تسجيل جديد. */
  try {
    var sw = navigator.serviceWorker;
    if (sw) {
      var controlled = !!sw.controller;
      if (LIVE) {
        try {
          if (sw.getRegistrations) {
            sw.getRegistrations().then(function (rs) {
              for (var i = 0; i < rs.length; i++) { try { rs[i].unregister(); } catch (e) {} }
            }).catch(function () {});
          }
        } catch (e) {}
        if (controlled) { try { A.swControlled(); } catch (e) {} }
      }
      var reg = { update: function () { return Promise.resolve(); }, unregister: function () { return Promise.resolve(true); }, addEventListener: function () {} };
      var stub = {
        register: function () { return Promise.resolve({ scope: location.origin + '/', update: reg.update, unregister: reg.unregister, addEventListener: reg.addEventListener, installing: null, waiting: null, active: null }); },
        getRegistration: function () { return Promise.resolve(undefined); },
        getRegistrations: function () { return Promise.resolve([]); },
        addEventListener: function () {}, removeEventListener: function () {},
        controller: null, ready: new Promise(function () {})
      };
      Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: function () { return stub; } });
    }
  } catch (e) {}

  if (window.__smcShimV >= 31) { try { A.ready(); } catch (e) {} return; }
  window.__smcShimV = 31;

  /* 1) إشعارات أصلية */
  try {
    function NativeNotification(title, opts) {
      try { A.notify(String(title == null ? 'SMC Chart' : title), String((opts && opts.body) || '')); } catch (e) {}
    }
    NativeNotification.permission = 'granted';
    NativeNotification.requestPermission = function () { return Promise.resolve('granted'); };
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: NativeNotification });
  } catch (e) {}

  /* 2) المشاركة الأصلية */
  try {
    navigator.canShare = function (d) { return !!(d && d.files && d.files.length); };
    navigator.share = function (d) {
      var f = d && d.files && d.files[0];
      if (!f) return Promise.reject(new Error('no file'));
      return new Promise(function (resolve, reject) {
        var fr = new FileReader();
        fr.onload = function () {
          try { A.shareDataUrl(String(fr.result), f.name || 'smc-chart.png'); resolve(); }
          catch (e) { reject(e); }
        };
        fr.onerror = function () { reject(new Error('read failed')); };
        fr.readAsDataURL(f);
      });
    };
  } catch (e) {}

  try {
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[download]') : null;
      if (!a) return;
      var h = a.getAttribute('href') || '';
      if (h.indexOf('blob:') !== 0) return;
      e.preventDefault();
      fetch(h).then(function (r) { return r.blob(); }).then(function (b) {
        var fr = new FileReader();
        fr.onload = function () {
          try { A.shareDataUrl(String(fr.result), a.getAttribute('download') || 'smc-chart.png'); } catch (err) {}
        };
        fr.readAsDataURL(b);
      }).catch(function () {});
    }, true);
  } catch (e) {}

  /* 3) صفر أثر للمتصفح */
  try {
    var css = 'html,body,*{-webkit-user-select:none;-webkit-touch-callout:none;user-select:none}'
      + 'input,textarea,select,[contenteditable="true"]{-webkit-user-select:text;user-select:text}'
      + '::-webkit-scrollbar{width:0;height:0;display:none}'
      + 'html,body{overscroll-behavior:none}';
    var st = document.getElementById('smcNativeCss');
    if (!st) {
      st = document.createElement('style');
      st.id = 'smcNativeCss';
      st.textContent = css;
      (document.head || document.documentElement).appendChild(st);
    }
  } catch (e) {}

  /* 4) التابات */
  function sideEl() { return document.getElementById('side'); }
  function tabBtn(t) { return document.querySelector('#side .tabs [data-t="' + t + '"]'); }
  function openSide() { var s = sideEl(); if (s) s.classList.remove('hide'); }
  function closeSide() { var s = sideEl(); if (s) s.classList.add('hide'); }
  function closeAnyModal() {
    try {
      var m = document.getElementById('modal');
      if (m && !m.hidden) {
        if (typeof window.closeModal === 'function') window.closeModal();
        else m.hidden = true;
      }
    } catch (e) {}
  }

  window.__smcTab = function (i) {
    try {
      i = i | 0;
      if (i === 0) { closeAnyModal(); closeSide(); }
      else if (i === 1) { closeAnyModal(); openSide(); var b = tabBtn('scan'); if (b) b.click(); }
      else if (i === 2) { closeAnyModal(); openSide(); var w = tabBtn('watch'); if (w) w.click(); }
      else if (i === 3) {
        var a = document.getElementById('acctBtn');
        if (a && !a.hidden) a.click();
        else if (window.SMC_AUTH && window.SMC_AUTH.open) window.SMC_AUTH.open('login');
      }
      report();
      return '1';
    } catch (e) { return '0'; }
  };

  /* 5) زرار الرجوع */
  window.__smcBack = function () {
    try {
      var m = document.getElementById('modal');
      if (m && !m.hidden) { closeAnyModal(); report(); return '1'; }
      var s = sideEl();
      if (s && !s.classList.contains('hide') && window.innerWidth <= 820) { closeSide(); report(); return '1'; }
      return '0';
    } catch (e) { return '0'; }
  };

  /* 6) مزامنة الشريط مع اللي مفتوح */
  function currentTab() {
    var m = document.getElementById('modal');
    if (m && !m.hidden) return 3;
    var s = sideEl();
    if (s && !s.classList.contains('hide')) {
      var on = document.querySelector('#side .tabs button.on');
      if (on && on.getAttribute('data-t') === 'scan') return 1;
      if (on && on.getAttribute('data-t') === 'watch') return 2;
    }
    return 0;
  }
  var lastReport = -1, reportTimer = null;
  function report() {
    var t = currentTab();
    if (t === lastReport) return;
    lastReport = t;
    try { A.setTab(t); } catch (e) {}
  }
  function scheduleReport() {
    if (reportTimer) return;
    reportTimer = setTimeout(function () { reportTimer = null; report(); }, 180);
  }
  try {
    var mo = new MutationObserver(scheduleReport);
    mo.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  } catch (e) {}

  /* 7) الصفحة جاهزة → اقفل السبليش */
  function ready() { try { A.ready(); } catch (e) {} }
  if (document.readyState === 'complete') setTimeout(ready, 120);
  else window.addEventListener('load', function () { setTimeout(ready, 160); });
  setTimeout(ready, 2500);

  try { window.__SMC_NATIVE_VER = (typeof A.version === 'function') ? A.version() : '3.1'; } catch (e) {}
})();

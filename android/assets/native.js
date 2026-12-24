/* native.js — طبقة أندرويد: إشعارات أصلية، مشاركة أصلية، وإطفاء الـService Worker.
   الملف بيتحقن أول حاجة جوه index.html وقت التحميل من داخل التطبيق بس. */
(function () {
  var A = window.SMCApp;
  if (!A) return;

  /* 1) إشعارات أصلية: موقع الشارت بيستخدم new Notification(...) لما التنبيه يضرب */
  try {
    function NativeNotification(title, opts) {
      try { A.notify(String(title == null ? 'SMC Chart' : title), String((opts && opts.body) || '')); } catch (e) {}
    }
    NativeNotification.permission = 'granted';
    NativeNotification.requestPermission = function () { return Promise.resolve('granted'); };
    Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: NativeNotification });
  } catch (e) {}

  /* 2) الـService Worker مالوش لازمة جوه التطبيق: الملفات جوه الـAPK وبتتحمّل من assets */
  try {
    var reg = { update: function () { return Promise.resolve(); }, unregister: function () { return Promise.resolve(true); }, addEventListener: function () {} };
    var sw = {
      register: function () { return Promise.resolve(reg); },
      getRegistration: function () { return Promise.resolve(undefined); },
      getRegistrations: function () { return Promise.resolve([]); },
      addEventListener: function () {}, removeEventListener: function () {},
      controller: null, ready: Promise.resolve(undefined)
    };
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: function () { return sw; } });
  } catch (e) {}

  /* 3) المشاركة الأصلية: share sheet أندرويد بدل التنزيل */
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

  /* 4) لو الكود رجع لطريقة التنزيل (a[download] + blob) نحوّلها برضه للمشاركة الأصلية */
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

  try { window.__SMC_NATIVE_VER = (typeof A.version === 'function') ? A.version() : '2.5'; } catch (e) {}
})();

/* المصدر الوحيد لأرقام النسخ على الموقع. عدّل هنا وبس. */
(function () {
  var APK = 'https://github.com/smcchart-app/smc-chart/releases/download/app-v4.15/smc-chart-4.15.apk';
  var APP = '4.15';
  var SIZE = '463';
  var SITE = '148';
  function setText(sel, txt) {
    var n = document.querySelectorAll(sel);
    for (var i = 0; i < n.length; i++) n[i].textContent = txt;
  }
  var links = document.querySelectorAll('[data-apk]');
  for (var i = 0; i < links.length; i++) links[i].setAttribute('href', APK);
  setText('[data-app-ver]', APP);
  setText('[data-app-size]', SIZE);
  setText('[data-site-ver]', SITE);
})();

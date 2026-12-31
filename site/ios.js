/* v150: مكان واحد لتبديل الآيفون — أندرويد بيفضل على الـAPK، والآيفون بياخد خطوات الشاشة الرئيسية. */
(function () {
  var ua = navigator.userAgent || '';
  var iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!iOS) return;
  document.documentElement.classList.add('ios');

  var onDownloadPage = /(^|\/)download(\.html)?$/.test(location.pathname);
  var dl = document.querySelector('a[href$="download.html"]') || document.querySelector('a[href*="/site/download"]');
  var dlHref = onDownloadPage ? '#ios-install' : (dl ? dl.getAttribute('href') : '/site/download');
  var target = onDownloadPage ? '#ios-install' : dlHref + '#ios-install';

  var nb = document.querySelector('.navdl');
  if (nb) { nb.setAttribute('href', dlHref); nb.textContent = 'التثبيت على الأيفون'; }

  var apk = document.querySelectorAll('a[data-apk], a[href$=".apk"]');
  for (var i = 0; i < apk.length; i++) {
    if (onDownloadPage) {
      /* صفحة التحميل عندها زرار الآيفون الخاص بيها فوق — منكررش الزرار */
      apk[i].style.display = 'none';
    } else {
      apk[i].setAttribute('href', target);
      apk[i].textContent = 'إزاي تضيفه على الأيفون';
    }
  }

  var hero = document.getElementById('iosHero');
  if (hero) hero.hidden = false;
  var sec = document.getElementById('ios-install');
  if (sec) sec.hidden = false;
  var and = document.getElementById('android');
  if (and) and.hidden = true;
  var k = document.getElementById('dlKicker');
  if (k) k.textContent = 'تطبيق ويب للآيفون';
  var m = document.getElementById('dlMeta');
  if (m) m.innerHTML = '<span>مجاني بالكامل</span><span>iPhone و iPad</span><span>من غير تحميل</span><span>واجهة عربية</span>';
})();

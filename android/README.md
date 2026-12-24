# SMC Chart — مشروع أندرويد (3.1)

بناء من غير Gradle: aapt2 + javac + d8 + zipalign + apksigner (الطريقة اللي اتبنت بيها 2.4 و2.5 و3.0 و3.1).

## إيه الجديد في 3.1 — التحديثات توصل من أول فتحة
- **الـService Worker اتشال من جوه التطبيق**: كان `sw.js` بيخدم `app.js` والملفات **cache-first**،
  فأي تحديث في الموقع كان بيتأخر. دلوقتي أول ما التطبيق يفتح أونلاين بيتحقن سكربت في **أول الـ`<head>`**
  (قبل أي سكربت في الصفحة) بيلغي أي تسجيل قديم، ويقفل `navigator.serviceWorker` فمافيش تسجيل جديد،
  ولو الصفحة كانت متحكَّم فيها بنسخة قديمة بيتبلّغ الأبليكيشن (`SMCApp.swControlled()`) ويعمل **reload واحد**
  (محمي بفلاج `swReloaded` في الـActivity عشان مايتكررش).
- **الصفحة الرئيسية بتتجاب من الشبكة بلا كاش** (`liveHtml()` بـ`no-store`) وبيتحقن فيها الشيم،
  بدل ما الـWebView يجيبها من كاشه.
- **النسخة المدمجة `assets/site` محدّثة لآخر نسخة من الموقع** (v107 وقت الإصدار).

## الغلاف الأصلي (3.0)
- **شريط سفلي أصلي** (`res/layout/main.xml` + `MainActivity`): الشارت · الماسح · المفضلة · حسابي.
  التابات بتتنقل جوه الصفحة عن طريق `window.__smcTab(i)` اللي في `assets/native.js`، والصفحة بتبلّغ
  التاب المفتوح بـ`SMCApp.setTab(i)` عشان الشريط يفضل متزامن.
- **سبليش أصلي**: الأكتيفيتي واحدة (`MainActivity` بثيم `Theme.SMC.Splash`)، واللوجو والاسم فوق
  الـWebView كـoverlay بيتشال لما الصفحة تبعت `SMCApp.ready()` (حد أقصى 9 ثواني).
- **زرار الرجوع**: `window.__smcBack()` يقفل المودال، بعده البانل، وبعدها التاب يرجع للشارت،
  وبعدها ضغطة تانية تقفل التطبيق.
- **صفر أثر للمتصفح**: CSS بيمنع تحديد النص والـcallout (ما عدا خانات الكتابة)، scrollbars مخفية،
  overscroll مقفول، ولينكات `target=_blank` بتفتح في متصفح النظام.
- **إشعارات أصلية** (`SMCApp.notify`) و**مشاركة أصلية** (`SMCApp.shareDataUrl` + `ShareProvider`).

## إزاي التطبيق بيشتغل
- **أونلاين**: `MainActivity` بيفتح الموقع الحي `https://smc-chart-6oa.pages.dev/` (ثابت `LIVE`)، فالحسابات
  والدخول بجوجل والمزامنة كلها من الموقع، وأي تحديث للموقع بيوصله من غير APK جديد.
- **أوفلاين** (أو لو الموقع فشل): بيفتح النسخة المدمجة من `assets/site` على أوريجين داخلي
  `https://app.local`، وبيحقن `native.js` + شريط «وضع أوفلاين».
- `Bridge` (اسمه في الصفحة `SMCApp`) بيرفض أي نداء لو الصفحة الحالية مش على دومين الموقع أو `app.local`.
- لما تحدّث الموقع، انسخ ملفاته (index.html + كل الـjs + style.css + الأيقونات + auth.js) إلى `assets/site`.

## المتطلبات
- Android build-tools 34 (فيه aapt2 / d8 / zipalign / apksigner) و`android.jar` بتاع API 34.
- JDK 17 (لـ javac و d8 و apksigner).
- ImageMagick لو عايز تعيد توليد الأيقونات: `icons/make-icons.sh`.

## البناء
```bash
# 1) ملفات الموقع
mkdir -p assets/site
rsync -a --exclude android --exclude .git --exclude site --exclude '*.md' ../ ./assets/site/
# 2) البناء (لازم ملفين باسورد منفصلين: واحد للـstore وواحد للـkey)
SDK=/path/to/sdk BT=$SDK/build-tools/34.0.0 AJ=$SDK/platforms/android-34/android.jar \
KS=/path/to/smc-chart.jks KS_PASS_FILE=/path/to/ks.txt ./build.sh out.apk
```
`build.sh` بيوقّع بـ`--ks-pass file:$KS_PASS_FILE` و`--key-pass file:$KS_PASS_FILE`؛ apksigner بيقرا
سطر لكل استخدام، فمرّر ملف فيه سطر واحد بس (أو عدّل السكربت لملفين).

## المفتاح
كل نسخة لازم توقّع بنفس المفتاح (`smcchart`): 2.4 و2.5 و3.0 كلهم بنفس الشهادة.
- alias `smcchart`، شهادة `CN=SMC Chart`، SHA-256:
  `D0:58:20:5B:73:53:2C:4F:0F:AB:C1:74:75:9E:F5:48:7D:F9:73:DB:6C:4B:50:22:82:80:41:22:8A:87:FF:CC`
- الباسورد محفوظ في vault الحساب (مش في الريبو).
- 3.0 = `versionCode 17`، و3.1 = `versionCode 18` و`versionName 3.1`، وبيركب فوق اللي قبله من غير مسح.

## الملفات الأصلية
- `MainActivity` — الشريط السفلي، السبليش، الإشعارات، المشاركة، زرار الرجوع، الـWebView والوسيط.
- `ShareProvider` — content:// لمشاركة صورة الشارت.
- `assets/native.js` — الطبقة اللي بتتحقن في الصفحة (إشعارات/مشاركة/تابات/رجوع/CSS).

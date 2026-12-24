# SMC Chart — مشروع أندرويد

بناء من غير Gradle: aapt2 + javac + d8 + zipalign + apksigner (الطريقة اللي اتبنت بيها نسخة 2.5).

## إزاي التطبيق بيشتغل
- **أونلاين**: `MainActivity` بيفتح الموقع الحي `https://smc-chart-6oa.pages.dev/` (ثابت `LIVE`)، فالحسابات والدخول بجوجل والمزامنة كلها من الموقع، وأي تحديث للموقع بيوصله من غير APK جديد.
- **أوفلاين** (أو لو الموقع فشل): بيفتح النسخة المدمجة من `assets/site` على أوريجين داخلي `https://app.local`، وبيحقن `native.js` + شريط «وضع أوفلاين».
- `native.js` بيشتغل في الحالتين: بيحوّل `new Notification` لإشعار أندرويد أصلي، و`navigator.share` لـshare sheet، وبيقفل الـService Worker في النسخة المحلية بس.
- `Bridge` (اسمه في الصفحة `SMCApp`) بيرفض أي نداء لو الصفحة الحالية مش على دومين الموقع أو `app.local`.
- لما تحدّث الموقع، انسخ ملفاته (index.html + كل الـjs + style.css + الأيقونات + auth.js) إلى `assets/site` عشان النسخة الأوفلاين تفضل مطابقة.

## المتطلبات
- Android build-tools 34 (فيه aapt2 / d8 / zipalign / apksigner) و `android.jar` بتاع API 34.
- JDK 17 (لـ javac و d8 و apksigner).
- ImageMagick لو عايز تعيد توليد الأيقونات: `icons/make-icons.sh`.

## البناء
```bash
# 1) ملفات الموقع: انسخ ملفات الريبو الرئيسية (index.html, *.js, style.css, icon-*.png ...) إلى assets/site
mkdir -p assets/site
rsync -a --exclude android --exclude .git --exclude site --exclude '*.md' ../ ./assets/site/
# 2) البناء
SDK=/path/to/sdk BT=$SDK/build-tools/34.0.0 AJ=$SDK/platforms/android-34/android.jar \
KS=/path/to/smc-chart.jks KS_PASS_FILE=/path/to/pass.txt ./build.sh out.apk
```

## المفتاح
كل نسخة لازم توقّع بنفس المفتاح (`smcchart`)، ونسخة 2.5 = versionCode 16 وإلا المستخدم لازم يمسح التطبيق ويثبته من جديد.
المفتاح الحالي: alias `smcchart`، شهادة `CN=SMC Chart`، بصمة SHA-256:
`D0:58:20:5B:73:53:2C:4F:0F:AB:C1:74:75:9E:F5:48:7D:F9:73:DB:6C:4B:50:22:82:80:41:22:8A:87:FF:CC`
الباسورد محفوظ في vault الحساب (مش في الريبو).

## اللي في الطبقة الأصلية
- `SplashActivity` — سبلاش بلوجو واسم التطبيق (وبيستخدم windowSplashScreen* على أندرويد 12+).
- `MainActivity` — WebView بيقدّم ملفات الموقع من `assets/site` على أوريجين `https://app.local`، وبيوسّط `/api/yf` لموقع Cloudflare.
- `Bridge` (اسمه في الصفحة `SMCApp`) — `notify` (إشعارات أندرويد)، `shareDataUrl` (share sheet)، `groq` (شات المساعد)، `version`.
- `assets/native.js` — بيتحقن في `index.html` جوه التطبيق: بيحوّل `new Notification(...)` لإشعار أصلي، و`navigator.share` لـshare sheet، وبيقفل الـService Worker.
- `ShareProvider` — content:// لمشاركة صورة الشارت.

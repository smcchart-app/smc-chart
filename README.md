# SMC Chart

أداة دراسة وتحليل فقط، مش نصيحة شراء أو بيع. Static web app (HTML/JS/CSS)، من غير build.

- التشغيل: افتح `index.html` من أي استضافة static (GitHub Pages: Settings > Pages > Deploy from branch > main / root).
- النسخة: v69 (`smcc-v69` في `sw.js` و`upd.js`).
- الرسم: TradingView Lightweight Charts (Apache 2.0).
- البيانات: Binance (عامة) للكريبتو مباشرة من المتصفح.

## حدود النسخة على GitHub Pages
- الذهب والأسهم (Yahoo) والشات الذكي محتاجين وسيط `/api/yf` و`/api/groq` (Cloudflare Worker)، ومش موجودين هنا. على GitHub Pages الكريبتو والرسم والمؤشرات والماسح بيشتغلوا، والذهب والأسهم والشات لأ.
- مفيش مفاتيح أو بيانات خاصة في الملفات.
- الإعدادات والرسومات بتتحفظ في localStorage المتصفح (`smcc:*`) ومش بتتنقل بين الدومينات.

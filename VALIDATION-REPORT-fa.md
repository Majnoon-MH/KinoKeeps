# گزارش بررسی KinoKeeps 1.4.1

## بررسی‌های انجام‌شده

- بررسی نحوی JavaScript با `node --check` برای `app.js`، فایل‌های Electron و اسکریپت‌های build: موفق.
- بررسی JSON برای `package.json`، `capacitor.config.json` و `manifest.webmanifest`: موفق.
- تجزیه YAML سه Workflow مربوط به Android، Windows و GitHub Pages: موفق.
- Workflow ساخت Android فقط دستی اجرا می‌شود تا پیش از افزودن GitHub Actions secrets باعث شکست Pushهای عادی نشود.
- تطبیق فیلدهای `normalizeItem()` با allowlist در `firestore.rules`: موفق.
- نگارش tombstone برای حذف: سند قبلی به‌طور کامل جایگزین می‌شود تا با قاعده امنیتی tombstone سازگار باشد.
- حذف‌های آفلاین در Object Store جداگانه IndexedDB نگهداری می‌شوند و همراه snapshot/رویدادهای محلی بازیابی خواهند شد؛ پس از اتصال، حذف به Firestore ارسال می‌شود.
- مهاجرت IndexedDB از نسخه ۱ به ۲، Object Store حذف‌ها را بدون پاک‌کردن کتابخانه قبلی اضافه می‌کند.
- نصب محلی به اولین Firebase UID همگام‌شده متصل می‌شود؛ ورود با حساب Google متفاوت، همگام‌سازی را مسدود می‌کند تا آرشیو به حساب دیگری ارسال نشود.
- بررسی ساختار بسته: هیچ `google-services.json`، keystore، فایل آرشیو خصوصی یا `node_modules` در آن قرار ندارد.

## بررسی‌هایی که هنوز انجام نشده‌اند

- `npm install` در این محیط به پایان نرسید (مهلت اجرای ابزار تمام شد)؛ بنابراین `npm run build:web`، `npm run dist:win` و Gradle اجرا نشدند و خروجی کامپایل‌شده EXE/APK را تأییدشده اعلام نمی‌کنیم.
- ورود Google در Electron شامل مسیر popup است، اما به دلیل محدودیت‌های Google OAuth در embedded user-agent تأیید نشده است؛ برای نسخه Windows باید روی سیستم واقعی آزمایش شود و در صورت رد شدن، مسیر OAuth با مرورگر پیش‌فرض سیستم پیاده‌سازی شود.
- Firestore Rules هنوز در کنسول Firebase منتشر نشده‌اند؛ تا آن زمان، deny-all فعلی به‌درستی همه درخواست‌های ابری را رد می‌کند.
- ورود Google و همگام‌سازی واقعی باید پس از انتشار کد و Rules در مرورگر آزمایش شود.
- Android به ثبت Firebase Android App با package `com.kinokeeps.app`، افزودن SHA-1/SHA-256، دانلود `google-services.json` و تعریف GitHub Actions secrets نیاز دارد.

## فایل‌های خصوصی

آرشیو شخصی TVtime و فایل‌های پشتیبان کاربران نباید در مخزن عمومی قرار بگیرند. Firebase Web config شناسه اتصال کلاینت است، نه کلید خصوصی سرور؛ حفاظت داده‌ها بر عهده Authentication و Rules است.

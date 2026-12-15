# اتصال Firebase برای KinoKeeps 1.4.1

## سرویس‌ها
- Firebase Authentication: ورود با Google؛ برنامه رمز Gmail را دریافت یا ذخیره نمی‌کند.
- Cloud Firestore: یک سند برای هر عنوان در مسیر خصوصی حساب.
- IndexedDB: مرجع محلی آرشیو و استفاده آفلاین.
- نسخه‌های نصب‌شدنی: علاوه بر IndexedDB، پشتیبان افزایشی محلی را نگه می‌دارند.

## Firebase Web App
Web App در پروژه `frame-personal-archive` ثبت شده است. پیکربندی عمومی آن در `scripts/firebase-bridge-entry.js` قرار دارد. Firebase Web config راز سرور نیست؛ امنیت داده‌ها با Authentication و Security Rules برقرار می‌شود.

## تنظیمات موردنیاز کنسول
1. Authentication → Sign-in method → Google باید Enabled باشد.
2. Authentication → Settings → Authorized domains باید `localhost` و دامنه GitHub Pages مانند `majnoon-mh.github.io` را داشته باشد.
3. Firestore Database باید ساخته شده باشد.
4. محتوای `firestore.rules` را در تب Rules قرار بده و Publish کن. تا پیش از انتشار آن، Rule فعلی `allow read, write: if false` را حفظ می‌کند و Sync به‌درستی رد می‌شود.

## مسیر داده و امنیت
هر عنوان در `users/{uid}/library/{itemId}` ذخیره می‌شود. تنها صاحب همان UID اجازه خواندن و نوشتن دارد. حذف‌ها به شکل tombstone ذخیره می‌شوند تا دستگاه آفلاین نیز حذف را دریافت کند.

## Android native Google Sign-In
1. در Firebase Console → Project settings → Your apps → Add app → Android ثبت کن.
2. Android package name را دقیقاً `com.kinokeeps.app` وارد کن.
3. برای Google Sign-In در APK، Firebase به SHA-1 و SHA-256 گواهی امضای APK نیاز دارد. برای اینکه خروجی GitHub Actions در هر build همان fingerprint را داشته باشد، از یک debug keystore ثابت استفاده می‌کنیم. این کلید فقط برای APK آزمایشی شخصی است و برای انتشار عمومی/فروشگاه مناسب نیست.
4. در ویندوز، اگر `%USERPROFILE%\.android\debug.keystore` از قبل وجود ندارد، این دستورات PowerShell را اجرا کن:
   ```powershell
   New-Item -ItemType Directory -Force "$env:USERPROFILE\.android" | Out-Null
   keytool -genkeypair -v -keystore "$env:USERPROFILE\.android\debug.keystore" -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
   ```
   برای debug keystore استاندارد، alias برابر `androiddebugkey` و رمزهای `android` هستند.
5. fingerprintها را با این دستور ببین و هر دو SHA-1 و SHA-256 را در Firebase Android App اضافه کن:
   `keytool -list -v -keystore "$env:USERPROFILE\.android\debug.keystore" -alias androiddebugkey -storepass android -keypass android`
6. فایل `google-services.json` را پس از ثبت fingerprintها از Firebase دانلود کن.
7. Workflow اندروید عمداً فقط دستی اجرا می‌شود تا قبل از آماده‌شدن تنظیمات، هر بار با Push شکست نخورد. برای فعال‌کردن ساخت APK، هر دو فایل را Base64 کن و به‌عنوان Repository → Settings → Secrets and variables → Actions secrets اضافه کن:
   - `GOOGLE_SERVICES_JSON_BASE64` برای `google-services.json`
   - `ANDROID_DEBUG_KEYSTORE_BASE64` برای `debug.keystore`
   در PowerShell برای هر فایل:
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes('C:\path\to\google-services.json'))
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:USERPROFILE\.android\debug.keystore"))
   ```
8. در Firebase، Google provider فعال باشد. پس از افزودن SHA fingerprint ممکن است لازم باشد `google-services.json` را دوباره دانلود کنی.
9. برنامه با افزونه `@capacitor-firebase/authentication` ورود بومی Google را انجام می‌دهد و اعتبار ID token را به Firebase JavaScript SDK منتقل می‌کند تا Firestore در همان نشست استفاده شود.

فایل `google-services.json` را به مخزن عمومی commit نکن؛ آن را فقط به‌صورت GitHub Actions secret نگه دار. شناسه بسته Android در این نسخه `com.kinokeeps.app` است. توجه: debug keystore استاندارد برای APK شخصی/آزمایشی است؛ برای انتشار پایدار، بعداً یک release keystore خصوصی و workflow امضای release می‌سازیم.

## Offline و sync
- بدون ورود، برنامه کاملاً محلی می‌ماند.
- بعد از ورود موفق، آرشیو محلی با اسناد ابری مقایسه می‌شود. نسخه جدیدتر هر سند بر اساس `updatedAt` انتخاب می‌شود.
- تغییرات محلی بعد از اتصال به Firestore ارسال می‌شوند. Firestore cache پایدار را برای استفاده آفلاین فعال می‌کند.
- دستگاه جدید پس از ورود، آرشیو ابری را در IndexedDB محلی خود دریافت می‌کند.
- حذف عنوان با tombstone همگام می‌شود.
- برای خروجی مستقل، همچنان از Markdown/JSON استفاده کن.

## آزمایش پس از انتشار کد
1. قوانین Firestore را Publish کن.
2. GitHub Pages را روی GitHub Actions تنظیم و Deploy workflow را اجرا کن.
3. از نسخه وب وارد Google شو و وضعیت «همگام‌سازی فعال است» را بررسی کن.
4. پس از ثبت Android app و Secret، workflow ساخت APK را اجرا کن.
5. ورود Google در نسخه Web و Android مسیر اختصاصی دارد. در Electron، Firebase JS SDK و پنجره OAuth ممکن است با محدودیت محیط Electron/سیاست مرورگر روبه‌رو شوند؛ آن را تا آزمایش واقعی، پشتیبانی تأییدشده حساب نکن. راهکار پایدار Windows باید ورود OAuth با مرورگر سیستم و بازگشت امن به برنامه باشد.

## یادآوری
Google Web config عمومی است و نباید با کلید خصوصی سرور اشتباه گرفته شود. هرگز رمز Google، service-account private key یا keystore خصوصی را در کد یا مخزن عمومی نگذار.

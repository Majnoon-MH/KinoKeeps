# ورود با Google و همگام‌سازی ابری — مرحله پیکربندی

## تفکیک سرویس‌ها

- Google Sign-In: فقط مشخص می‌کند کاربر چه کسی است و ایمیل او را برای ورود به Frame تأیید می‌کند.
- Firebase Authentication: نشست امن ورود Google را مدیریت می‌کند.
- Cloud Firestore: نسخه ابری خصوصی آرشیو هر کاربر را نگه می‌دارد.
- TMDB: پوستر، خلاصه، ژانر، سال و امتیاز عمومی فیلم/سریال را می‌دهد.
- IMDb: اتصال ورود مستقیم/همگام‌سازی Watchlist شخصی از API عمومی پشتیبانی نمی‌شود؛ CSV خروجی IMDb قابل ورود است.

## راه‌اندازی Firebase

1. در https://console.firebase.google.com یک پروژه بساز.
2. در Authentication → Sign-in method، Google را فعال کن.
3. در Firestore Database دیتابیس بساز.
4. در Project settings یک Web App ثبت کن و تنظیمات عمومی Firebase را بردار.
5. اپ Android را با شناسه `com.frame.personalarchive` ثبت کن و SHA-1/ SHA-256 گواهی امضا را پس از build استخراج و ثبت کن.
6. فقط دامنه GitHub Pages خودت را در Authentication → Settings → Authorized domains اضافه کن.
7. قواعد زیر را در Firestore منتشر کن.

## قواعد امنیتی Firestore

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

این قواعد هر کاربر را به مسیر UID خودش محدود می‌کند. استفاده از Google login بدون قواعد امنیتی مناسب، به‌تنهایی حریم خصوصی را تضمین نمی‌کند.

## نکته درباره رازها

- رمز Gmail را هرگز داخل اپ، GitHub یا گفتگو وارد نکن.
- Firebase Web config و OAuth Client ID عموماً شناسه‌های عمومی‌اند؛ امنیت باید با قواعد Firestore، تنظیم دامنه‌ها و محدودیت‌های API انجام شود.
- هیچ Access Token، Refresh Token، کلید خصوصی یا فایل keystore را commit نکن.
- مقدار TMDB Read Access Token را در تنظیمات محلی نگه دار یا از یک backend امن استفاده کن؛ در کد عمومی قرار نده.

## وضعیت پیاده‌سازی

این فایل راهنمای آماده‌سازی پروژه Firebase است، نه ادعای اتصال فعال. تا وقتی پروژه Firebase واقعی ساخته و شناسه‌های آن پیکربندی نشوند و کد ورود/همگام‌سازی به برنامه اضافه نشود، Google Sign-In و Cloud Sync فعال نیستند.

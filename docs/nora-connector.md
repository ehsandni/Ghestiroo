# اتصال قسطی‌رو به نورا

قرارداد: `ghestiroo.nora.v1`. این تغییر از `develop@25244d3` آماده شده است.
در این کار هیچ اتصال عملیاتی یا استقراری روی سرور انجام نشده است.

## راه‌اندازی پس از انتشار هم‌زمان دو سمت

1. از دیتابیس پشتیبان بگیرید. Migration افزایشی `20261101_nora_connector`
   بعد از `20261021_geo_priorities` دو جدول اختصاصی اتصال/بلیت ورود اضافه می‌کند؛
   داده‌های مشتریان، مالی و کاتالوگ تغییر نمی‌کنند. آن را با فرمان معمول
   `python -m services.admin.initialize` روی نسخه جدید اجرا کنید.
2. `NEXT_PUBLIC_APP_URL` را آدرس عمومی HTTPS سایت قرار دهید. Compose همین آدرس
   را به سرویس مدیریت هم می‌دهد. `ADMIN_SECURE_COOKIES=true` و
   `NORA_CONNECTOR_ALLOW_LOCAL=false` برای سرور لازم‌اند. مسیرهای `/admin/`
   باید از پراکسی فعلی به سایت برسند؛ پورت مستقیم API/دیتابیس را عمومی نکنید.
3. در `/admin/nora`، با حساب دارای مجوز تنظیمات، مبدأ دقیق پنل نورا
   (پروتکل، دامنه و در صورت نیاز پورت، بدون مسیر) را وارد کنید.
4. کارمند موجود و دسترسی‌های لازم را انتخاب کنید. نقش همان کارمند سقف دسترسی
   است؛ ارتقای خودکار نقش یا ساخت کارمند انجام نمی‌شود. ورود به پنل تمام مجوزهای
   همان نقش را دارد؛ برای حداقل دسترسی حساب اختصاصی با نقش مناسب بسازید.
5. «تولید بسته اتصال» و سپس «کپی بسته اتصال» را بزنید. کلید فقط در همین پاسخ
   نمایش داده می‌شود؛ دیتابیس فقط SHA-256 آن را نگه می‌دارد. بسته را در نورا،
   یکپارچه‌سازی‌ها ← راه‌اندازی اتصال ← اتصال قسطی‌رو، وارد کنید؛ شناسه کاربران
   مجاز نورا را تعیین، ذخیره و آزمون اتصال را اجرا کنید.

بسته خصوصی است؛ آن را در Git، تیکت، پیام عمومی یا گزارش خطا قرار ندهید.
برای کلید گم‌شده/منقضی، اتصال تازه بسازید و اتصال قبلی را لغو کنید.
کلیدها ۹۰ روز معتبرند. لغو اتصال، بلیت‌های مصرف‌نشده و نشست‌های صادرشده از همان
اتصال را غیرقابل استفاده می‌کند؛ نشست‌های عادی ورود با رمز تغییر نمی‌کنند.

## سطح داده و امنیت

- API پایه: `/admin/integration/nora/v1`. تمام درخواست‌ها server-to-server هستند:
  `Authorization: Bearer <apiKey>` و `X-Nora-Connection: <connectionId>`.
  کوکی مشتری، کوکی مدیر و `ADMIN_BRIDGE_SECRET` جایگزین کلید اتصال نیستند.
- `GET capabilities` هویت قرارداد، دسترسی‌های موثر و انقضا را برمی‌گرداند.
- `GET resources/{catalog|customers|requests|cases}?after=<cursor>` حداکثر ۵۰
  ردیف و نشانگر صفحه بعد می‌دهد. مبلغ کاتالوگ رشته دقیق همراه واحد اصلی
  (از جمله `IRT`=تومان) است؛ تبدیل واحد خودکار انجام نمی‌شود.
- مشتری: فقط شناسه/نام/موبایل؛ پرونده: فقط شناسه/کد/عنوان/وضعیت؛ درخواست:
  اطلاعات خلاصه و نسخه؛ کاتالوگ: اطلاعات خلاصه، مبلغ/واحد و نسخه.
  گذرنامه، رمزها، چک، رسید، فایل خصوصی، پیام خصوصی و جزئیات پرداخت صادر نمی‌شوند.
- مدیریت کامل خدمات/محتوا/پرونده از پنل فعلی سایت با نقش همان کارمند انجام
  می‌شود. در این نسخه API نوشتن کاتالوگ یا انتقال مالی/صدور خودکار به نورا نداریم.
- `POST admin-grants` بلیت ۶۰ثانیه‌ای می‌سازد. مرورگر آن را در فرم POST به
  `/admin/nora-sso` می‌فرستد؛ کلید API یا بلیت در query string قرار نمی‌گیرد.
  مبدأ نورا، اعتبار کارمند و اتصال هنگام مصرف دوباره بررسی می‌شوند؛ مصرف بلیت
  در دیتابیس اتمیک است. نشست یک‌ساعته، HttpOnly، CSRF و مجوزهای فعلی سایت دارد.
- هر اتصال حداکثر ۱۲۰ درخواست در دقیقه و ۱۰ بلیت ورود در دقیقه دارد؛ شمارنده
  دیتابیس میان workerها مشترک است. در reverse proxy هم محدودیت لبه مناسب بگذارید.
- غیرفعال‌کردن کارمند یا کم‌کردن نقش بلافاصله روی API اثر دارد. تاریخچه تولید،
  لغو، خواندن و ورود در audit فعلی سایت ثبت می‌شود.

## آزمون محلی مستقل

`python -m pytest services/admin/test_nora_connector.py -q`

برای smoke مرورگر/قرارداد Node، با `PYTHONPATH` برابر ریشه همین checkout:
`python tests/nora/server.py`. این fixture فقط روی `127.0.0.1:18048` و دیتابیس
موقت اجرا می‌شود؛ هیچ داده عملیاتی نمی‌خواند. بعد از آزمون متوقفش کنید.
در Nora، `GHESTIROO_SYNTHETIC_CONTRACT=1` فقط برای اجرای
`ghestiroo.contract.spec.ts` مقابل همین fixture است.

اعتبارسنجی این نسخه: ۹ تست روی PostgreSQL 17 موقت، شامل آزمون هم‌زمانی لغو
اتصال و مصرف بلیت ورود و حفظ داده در Migration افزایشی، موفق‌اند. فرم‌های هر دو
پنل در Chrome با داده آزمایشی در دسکتاپ و موبایل بررسی شدند و ورود واقعی
یک‌بارمصرف بین دو سرویس آزمایشی موفق بود. ۴۶ تست API/قرارداد و ۲۹ تست Web
یکپارچه‌سازی نورا، lint محدود و build تولیدی Web/API نورا نیز موفق‌اند.
آزمون‌ها هیچ داده یا حساب عملیاتی را مصرف نکرده‌اند.

## مجوز انتشار این نسخه — 2026-11-01

مالک صریحاً انتشار همین تغییرات سایت را فقط در مخزن Ghestiroo، ایجاد PR به develop و Merge بدون اجرای تست‌های CI مجاز کرده است. این استثنا فقط مربوط به سایت است؛ تغییرات نورا باید CI سبز داشته باشند. هیچ استقرار سروری در این درخواست نیست.
# Automatic renewal (2026-11-02)

`POST /admin/integration/nora/v1/renew` accepts only
`{"nextApiKey":"<new random 64-character base64url key>"}` through the existing
server-only bearer and connection ID headers. It locks and rechecks the active,
unexpired connection, stores only the new hash and extends expiry90 days. It
cannot change the bound staff, Nora origin, identity or configured scopes. Role
reductions remain effective. Browser-origin requests, revoked/expired credentials
and deactivated staff cannot renew. Existing rate limits and audit apply.

The old key is immediately invalid. A retry authenticated by the candidate key
and proposing the same candidate returns the existing expiry without extending
it. Nora encrypts that candidate before network I/O, so a lost response or restart
can be recovered without another manual bundle. Deploy this producer before the
Nora consumer; no schema migration or new bundle field is required.

# Live SSO navigation correction (2026-11-01)

Successful grant redemption returns a minimal no-store HTML landing document,
then a same-origin external script navigates to `/admin`. A direct cross-site
POST/303 chain withholds the Strict session cookie on the protected GET. Keep
SameSite=Strict, HttpOnly, Secure production cookies and all origin/replay checks;
the landing page contains no token and offers a normal link if JavaScript is off.


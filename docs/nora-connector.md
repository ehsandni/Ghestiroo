# اتصال قسطی‌رو به نورا

قرارداد: `ghestiroo.nora.v1`. تنظیمات اتصال و تمدید خودکار در دو مخزن مستقل نگهداری می‌شوند.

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
4. دسترسی‌های اتصال به‌صورت پیش‌فرض فعال‌اند. صادرکننده بسته مسئول اعتماد سرویس است؛
   مسئول هر عملیات انسانی، کاربر واردشدهٔ نوراست. نورا پس از بررسی مجوز بخش و شعبه،
   هویت کاربر را فقط از سرور می‌فرستد. سایت برای هر اتصال/شعبه/کاربر حساب جداگانه
   با دسترسی کامل پیش‌فرض و رمز غیرقابل استفاده می‌سازد؛ رمز جدیدی لازم نیست.
5. «تولید بسته اتصال» و سپس «کپی بسته اتصال» را بزنید. کلید فقط در همین پاسخ
   نمایش داده می‌شود؛ دیتابیس فقط SHA-256 آن را نگه می‌دارد. بسته را در نورا،
   یکپارچه‌سازی‌ها ← راه‌اندازی اتصال ← اتصال قسطی‌رو، وارد و ذخیره کنید و آزمون اتصال را اجرا کنید.
   مجوزهای فعلی نورا تعیین می‌کنند چه کسی به این بخش دسترسی دارد.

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
- مدیریت کاتالوگ و Excel از فضای قسطی‌رو در بخش یکپارچه‌سازی نورا هم انجام می‌شود؛
  منطق ثبت، قالب، اعتبارسنجی و ورود فایل همان سرویس‌های موجود سایت است. انتقال مالی خودکار ندارد.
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

## فضای مدیریت و حضور زنده — 2026-11-02

### اصلاح نقشهٔ صفحات اصلی

نقشه و تشخیص صفحه از یک منبع مشترک `services/admin/assets/nora-site-map.json`
خوانده می‌شوند.۱۷ خانوادهٔ صفحه در چهار دسته نمایش داده می‌شوند؛ جزئیات تور/هتل
در خانوادهٔ خود می‌مانند. قطار، اتوبوس، ویزا و مقصدها مستقل‌اند. ارتباط‌ها، لینک‌ها و
مسیرهای موجود سایت‌اند و گزارش عبور واقعی کاربران یا نرخ تبدیل نیستند. سبد خرید
ساختگی حذف شده؛ bucket قدیمی cart و bucket ناشناختهٔ باقی‌مانده در دادهٔ حضور، تا
انقضا در «سایر صفحات» شمرده می‌شوند تا مجموع کم نشود. JSON API مسیرها/شناسه‌ها را
منتشر نمی‌کند؛ tracker همچنان فقط شناسهٔ تصادفی و کد دسته را می‌فرستد.
ردیاب جدید mapVersion=2 می‌فرستد. دسته‌های مبهم ردیاب قدیمی (قطار/اتوبوسِ مشترک،
حساب و مراحل خریدِ مشترک) تا به‌روزرسانی همان مرورگر در «سایر صفحات» قرار می‌گیرند؛
به این ترتیب زبانهٔ قدیمی، آمار اتوبوس را به‌اشتباه به قطار اضافه نمی‌کند.

Metadata اختیاری `mapKind=SITE_NAVIGATION`، groups و node.group، نمایش دسته‌بندی‌شده
را در نورا فعال می‌کند؛ مصرف‌کنندهٔ قدیمی همچنان nodes/edges نسخه۱ را می‌خواند.
انتشار producer/ردیاب پیش از consumer؛ بدون migration، dependency یا تغییر مجوز.

Migration افزایشی `20261102_nora_workspace` را پس از پشتیبان‌گیری اجرا کنید؛
نشست‌ها/بلیت‌های قدیمی سازگار می‌مانند. حساب‌های مدیریت‌شدهٔ نورا رمز ورود محلی ندارند.
هویت در هدرهای سروری `X-Nora-Subject`، `X-Nora-Branch` و نام URI-encoded منتقل می‌شود.
ورود مستقیم قدیمی فقط در گذار انتشار دو سمت پشتیبانی می‌شود. نشست SSO یک ساعت معتبر است؛
مجوزهای نورا پیش از صدور بلیت و هر عملیات فضای مدیریت دوباره کنترل می‌شوند.

`POST workspace` با scope کاتالوگ، فهرست/مشخصات فرم/ثبت نسخه‌دار، قالب و خروجی Excel،
پیش‌نمایش و ثبت تأییدشده را از سرویس‌های اصلی سایت اجرا می‌کند. فایل حداکثر ۴ مگابایت است.
شناسه عملیات UUID از تکرار ثبت در retry جلوگیری می‌کند. پیش‌نمایش به همان کاربر/اتصال
محدود است، پس از یک ساعت یا تغییر نسخه کاتالوگ نیاز به دریافت مجدد دارد؛ اصلاح اتاق‌های
قیمت تور نیز با revision همان پیش‌نمایش اعتبارسنجی می‌شود. پیش‌نمایش کاتالوگ را تغییر نمی‌دهد.
قالب/خروجی پیشرفته هتل نیز با شیت‌های اصلی rates و room_offers در دسترس است.
مقادیر عددی فرم (از جمله نرخ‌های تو در تو) به‌صورت رشته ارسال می‌شوند تا عبور از
JSON در مرورگر، عددهای بزرگ را گرد نکند؛ نسخهٔ رکورد جداگانه برای CAS ارسال می‌شود.
خواندن بدنه و فرم غیرهم‌زمان است، اما کار ORM هم‌زمان در worker درخواست اجرا می‌شود؛
انتظار روی قفل اتصال، event loop مشترک Uvicorn را مسدود نمی‌کند. آزمون HTTP واقعی
در یک Uvicorn با درخواست هم‌زمان قالب، فرم، حضور و heartbeat این مرز را بررسی می‌کند.
حذف اتصال بلیت‌ها/نشست‌های آن را قطع، حساب‌های مدیریت‌شده را غیرفعال و داده‌های تجاری و
audit را حفظ می‌کند. نشست عادی صادرکنندهٔ بسته حذف نمی‌شود.

ردیاب نامرئی در سایت عمومی هر ۲۵ ثانیه و فقط در زبانهٔ قابل مشاهده heartbeat می‌فرستد.
دیتابیس تنها هش شناسه تصادفی مرورگر و آخرین بخش را نگه می‌دارد؛ نام، کوکی یا مسیر/پارامتر
صفحه ارسال نمی‌شود. حضور پس از ۹۰ ثانیه منقضی و ردیف قدیمی پس از پنج دقیقه پاک می‌شود.
این عدد مرورگر فعال است و شمارش انسان یکتا یا خرید نیست. پس از انتشار ردیاب Web،
`NORA_PRESENCE_ENABLED=true` را فقط برای admin-api فعال کنید؛ تا آن زمان وضعیت
NOT_CONFIGURED و عدد null گزارش می‌شود. API خواندن presence همان احراز هویت اتصال را دارد.

آزمون هدفمند: connector، renewal و workspace روی PostgreSQL موقت، شامل Migration
با حفظ داده، هویت مجزا، CSRF حذف، replay/CAS، پیش‌نمایش غیرنویسنده، مالکیت و انقضای
نسخه، فایل واقعی قیمت تور/اصلاح اتاق و انقضای شمارش حضور.

# Live SSO navigation correction (2026-11-01)

Successful grant redemption returns a minimal no-store HTML landing document,
then a same-origin external script navigates to `/admin`. A direct cross-site
POST/303 chain withholds the Strict session cookie on the protected GET. Keep
SameSite=Strict, HttpOnly, Secure production cookies and all origin/replay checks;
the landing page contains no token and offers a normal link if JavaScript is off.

## نمایش داده‌های منتشرشده در سایت

در قرارداد `ghestiroo.nora.v1`، نورا از مسیر `workspace` برای ثبت کشور، مقصد،
شرکت حمل‌ونقل، هتل، تور، بلیت و قطار استفاده می‌کند. نسخهٔ پیش‌نویس و یادداشت داخلی
در خروجی عمومی جایی ندارند. برای ویزا و مطالب تحریریه، سایت کاتالوگ عمومی مدیریت را
می‌خواند. افزودن امکان ثبت این دو از نورا به تغییر جداگانهٔ قرارداد نیاز دارد.

قالب هر بخش را نوع خدمت و اندازهٔ صفحه تعیین می‌کنند. برای اتصال منبع تازه، داده را
پیش از نمایش به مدل همان خدمت تبدیل کنید. شناسهٔ عمومی، مقصد، زمان محلی، واحد پول و
نوع نرخ باید در جست‌وجو، فهرست و جزئیات به یک پیشنهاد اشاره کنند.

| بخش | مسیر داده در سایت | نکتهٔ نمایش |
| --- | --- | --- |
| تور و هتل | `loadTours` و `loadHotels` | مقصد و شهر روی کارت‌ها و در فیلترها یکسان‌اند. هتلِ تور فقط با پروفایل عمومی مستقل به فهرست اضافه می‌شود. |
| پرواز | `loadFlightCatalog` | نرخ نقدی و جمع دورهٔ اقساط برچسب جدا دارند. پیشنهاد رفت‌وبرگشت تاریخ برگشت را در لینک حفظ می‌کند. |
| قطار و اتوبوس | `readTrains` و `readBuses` | بلیت عمومی با `transport` متناظر کنار سرویس‌های تخصصی قرار می‌گیرد. نرخ پایه به‌تنهایی امکان استعلام می‌دهد. |
| ویزا | `loadVisaCatalog` | فیلتر، کارت و صفحهٔ جزئیات از همان کشور و نوع ویزا استفاده می‌کنند. |
| مطالب | `readEditorial` و محتوای ویژهٔ هر خدمت | متن منتشرشده در جایگاه موجود راهنما، پرسش‌ها، دربارهٔ ما، مجله یا راهنمای خدمت نمایش داده می‌شود. |

آزمون `services/admin/test_nora_storefront.py` مسیر ثبت، انتشار و بازگرداندن به
پیش‌نویس را در پایگاه دادهٔ آزمایشی بررسی می‌کند. آزمون‌های
`tests/unit/catalog-presentation.test.ts` و `tests/unit/ground-catalog-presentation.test.ts`
خروجی اجزای موبایل و دسکتاپ، مسیر لینک‌ها و قطع‌شدن یکی از منابع را پوشش می‌دهند.

# First-page dashboard (2026-11-02)

`POST /admin/integration/nora/v1/dashboard` is a bounded, personal-actor,
server-to-server read contract. It uses the existing encrypted/renewable Nora
connection and intersects its source grants with both service-owner and personal
permissions. The consumer must bind the result to the selected registry site and
date range; it must not send this site through Niyayesh credentials.

Reporting dates are inclusive Tehran calendar dates with UTC, half-open query
boundaries and at most366 days. New users are actual website accounts, orders are
created purchase cases, and sales are the recorded amounts of activated cases
excluding cancelled cases, attributed to activation time. Finance case amounts
are IRT; catalogue display currencies never relabel them. Amounts stay exact
decimal strings. These amounts are not receipts or net sales after refunds.
Old confirmed cases without an activation time remain explicitly unattributable.

The four current queues (open unconverted requests, pending receipt review,
activation, issuance) cover all currently open records, independently of report
period. Counts are not added together. Each queue and KPI has bounded keyset
details using the same predicate as its count. Business operations remain in the
native source panel, with no synthetic ERP posting or copied business records.
Activity exposes the latest50 permitted source events without audit detail or
credentials, passenger documents, national IDs or payment references.

Migration `20261102_nora_analytics` adds only anonymous page-view events and a
tracking-start marker. A random navigation event ID deduplicates heartbeat
retries. The tracker sends no URL, query, account ID or private customer data.
History starts at activation, is never reconstructed from presence snapshots,
and is retained400 days for the supported reporting horizon. Deploy the producer
and migration before the consumer; old heartbeat payloads remain supported.


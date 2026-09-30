# قسطی روو

پلتفرم تور و سفر با مسیر پرداخت اقساطی شفاف؛ پیاده‌سازی‌شده با Next.js App Router، TypeScript و یک Worker پایتون برای پردازش فایل‌های کسب‌وکاری.

## فناوری‌ها

| لایه | پیاده‌سازی |
| --- | --- |
| رابط کاربری | HTML در JSX، CSS واکنش‌گرا، JavaScript/React 19.2 |
| اپلیکیشن | Next.js 16.3 + TypeScript 5 |
| احراز هویت | کوکی امضاشده، HttpOnly/SameSite، Argon2id و MFA اختیاری TOTP |
| ذخیرهٔ حساب | PostgreSQL 17، `pg`، repository مستقل و migrationهای SQL نسخه‌بندی‌شده |
| Excel | OpenPyXL |
| PDF فارسی | ReportLab + Arabic Reshaper + Python BiDi |
| تصویر | Pillow و خروجی WebP |
| اتصال HTTP | HTTPX، با endpoint صرفاً محیطی |
| مشاهده‌پذیری | Structlog و Sentry اختیاری |

## اجرای محلی

Node.js 22.13 یا جدیدتر و pnpm 11.19 مطابق `packageManager` لازم است؛ image از Node.js 22 استفاده می‌کند.

1. اگر `.env.local` ندارید، `.env.example` را به آن کپی کنید؛ فایل موجود را بازنویسی نکنید. مقادیر `PG*` برای اتصال میزبان به PostgreSQL و کلیدهای مناسب محیط را تنظیم کنید. برای توسعه، `MFA_ENABLED=false` کافی است. در اجرای محلی هم repository کاربران PostgreSQL است و نبود اتصال باعث بازگشت به JSON نمی‌شود.
2. وابستگی‌های JavaScript را نصب کنید:

   ```powershell
   pnpm install
   ```

3. وابستگی‌های Worker پایتون را به محیط مجزا یا مسیر محلی نصب کنید:

   ```powershell
   python -m pip install --target .python-packages -r services/requirements.txt
   ```

4. طبق بخش Compose دیتابیس را با `compose.dev.yaml` اجرا و migrationها را صریحاً اعمال کنید؛ سپس برنامه را اجرا کنید:

   ```powershell
   pnpm dev
   ```

سپس `http://localhost:3000` را باز کنید. برای استفاده از Worker در همین محیط، `PYTHON_BIN` باید به Python 3.11+ اشاره کند و مقدار `GHESTIROO_PYTHON_PACKAGES=.python-packages` را در `.env.local` نگه دارید.

## تست و CI

برای بررسی محلی، `pnpm check` (lint و build)، `pnpm test:unit`، `pnpm test:python` و `pnpm test:e2e` را اجرا کنید. تست‌های E2E به Python و وابستگی‌های `services/requirements.txt` و مرورگر Chromium نیاز دارند؛ نصب مرورگر با `pnpm exec playwright install chromium` انجام می‌شود. این تست‌ها کدهای پیامک آزمایشی را فقط از خروجی محلی سرور می‌خوانند و پیامکی ارسال نمی‌کنند. برای بررسی امنیت وابستگی‌های تولید نیز `pnpm audit --prod --audit-level high` و `python -m pip_audit -r services/requirements.txt` را اجرا کنید.

CI برای هر PR به `develop` این بررسی‌ها را جداگانه اجرا می‌کند و نتیجهٔ هرکدام را ثبت می‌کند. طبق سیاست فعلی پروژه، PRهای داخلی حتی در صورت شکست تست‌ها خودکار merge می‌شوند؛ بنابراین سبز بودن CI شرط merge نیست و شکست‌ها باید سریعاً بررسی و اصلاح شوند.

## مسیرهای مهم

- `/` — صفحهٔ اصلی و هدر کامل
- `/tours` و `/tours?featured=true` — تمام تورها و تورهای ویژه
- `/tours/[slug]` — جزئیات هر تور، با صفحهٔ ایستا برای هر پیشنهاد
- `/destinations` و `/installments` — مقصدها و توضیح تجربهٔ خرید اقساطی
- `/guide`، `/about`، `/faq`، `/contact` — محتوای راهنما و پشتیبانی
- `/terms` و `/privacy` — مسیرهای متنی حقوقی که باید با متن مصوب کسب‌وکار جایگزین شوند
- `/account` — نقطهٔ ورود حساب و سبد خرید؛ با `NEXT_PUBLIC_DASHBOARD_URL` به داشبورد آمادهٔ شما متصل می‌شود
- `/register`، `/login` و `/dashboard` — حساب کاربر
- `/dashboard/security` — تنظیم MFA (پس از `MFA_ENABLED=true`)
- `/api/health` — بررسی سلامت
- `/api/process/excel`، `/api/process/pdf` و `/api/process/image` — APIهای محافظت‌شدهٔ پردازش فایل
- `/api/integrations/supplier` — اتصال HTTPX به تأمین‌کننده، با `TRAVEL_SUPPLIER_URL`

## اجرای برنامه و PostgreSQL با Compose

برای ساخت فایل محیطی محلی با گذرواژه و کلیدهای تصادفی می‌توانید `pnpm compose:env` را اجرا کنید. این فرمان `.env.compose.local` را فقط در صورت نبود فایل می‌سازد، اسرار را چاپ نمی‌کند و `.env.local` را تغییر نمی‌دهد. نام پروژهٔ Compose `ghestiroo` است.

ساخت دستی فایل محیطی در ادامه، جایگزین فرمان بالا است؛ فایل موجود را بازنویسی نکنید.

Compose سرویس‌های `app` و `db` را اجرا می‌کند. Worker پایتون در کانتینر `app` باقی می‌ماند. PostgreSQL فقط به شبکهٔ داخلی `database` متصل است و در فایل اصلی هیچ پورت میزبان ندارد. برنامه روی `http://localhost:3003` قابل دسترسی است؛ پورت را با `APP_PORT` تغییر دهید.

برای اجرای نسخهٔ شاخهٔ `develop` در استک جداگانه با سرویس برنامهٔ `ghestiroo_dev`، سرویس دیتابیس `db` و وب روی پورت `3030`:

```powershell
docker compose --env-file .env.compose.local -f compose.develop.yaml -p ghestiroo_develop config --quiet
docker compose --env-file .env.compose.local -f compose.develop.yaml -p ghestiroo_develop build
docker compose --env-file .env.compose.local -f compose.develop.yaml -p ghestiroo_develop up -d --wait db
docker compose --env-file .env.compose.local -f compose.develop.yaml -p ghestiroo_develop --profile tools run --rm migrate
docker compose --env-file .env.compose.local -f compose.develop.yaml -p ghestiroo_develop up -d --wait ghestiroo_dev
```

Docker Compose نام پروژه را به حروف کوچک محدود می‌کند؛ نام این استک به‌شکل `ghestiroo_develop` ثبت می‌شود. گزینهٔ `-p` لازم است چون `COMPOSE_PROJECT_NAME` در فایل محیطی اجرای قبلی را به نام دیگری هدایت می‌کند. سرویس‌ها volume جداگانه دارند و به دیتابیس استک قبلی وصل نیستند. برای مشاهدهٔ برنامه به `http://localhost:3030` بروید. PostgreSQL فقط در شبکهٔ داخلی Compose است و volume با `docker compose down` باقی می‌ماند.

یک فایل جدید `.env.compose.local` از `.env.example` بسازید و مقادیر واقعی را فقط در همان فایل نادیده‌گرفته‌شدهٔ Git قرار دهید. `.env.local` موجود نیاز به بازنویسی ندارد. برای Compose حداقل `POSTGRES_PASSWORD` و `SESSION_SECRET` را تنظیم کنید؛ کلید نشست باید تصادفی و حداقل ۳۲ کاراکتر باشد. `NEXT_PUBLIC_APP_URL=http://localhost:3003` را برای همین پورت تنظیم کنید. هنگام `MFA_ENABLED=true`، `MFA_ENCRYPTION_KEY` باید کلید تصادفی ۳۲ بایتی با encoding Base64 باشد. کلید قبلی MFA را برای حساب‌های واردشده از JSON حفظ کنید؛ تغییر آن secretهای قبلی را ناخوانا می‌کند. اسرار را در خط فرمان، خروجی لاگ یا Git قرار ندهید.

```powershell
docker compose --env-file .env.compose.local config --quiet
docker compose --env-file .env.compose.local build app
docker compose --env-file .env.compose.local up -d --wait db
docker compose --env-file .env.compose.local --profile tools run --rm migrate
docker compose --env-file .env.compose.local up -d --wait app
```

`migrate` یک سرویس ابزار با profile مستقل است و همراه `up app` خودکار اجرا نمی‌شود. healthcheck دیتابیس پیش از اجرای app یا ابزارها بررسی می‌شود. فرمان شروع app فقط آماده‌بودن اتصال و نسخهٔ migrationها را می‌خواند؛ schema را تغییر نمی‌دهد و در صورت migration اعمال‌نشده از اجرای سرور خودداری می‌کند. پس از هر migration جدید، image تازه را بسازید، ابزار migration را صریحاً اجرا کنید و app را بازسازی کنید. در محیط عملیاتی migration را پس از بازبینی SQL و تهیهٔ backup اعمال کنید.

داده در named volume تنظیم‌شده با `POSTGRES_VOLUME_NAME` ذخیره می‌شود؛ مقدار پیش‌فرض `ghestiroo_postgres_data` است. volume خارج از کانتینر app می‌ماند و بازسازی app داده را حفظ می‌کند. برای اتصال یک volume موجود، نام آن را تنظیم و `POSTGRES_VOLUME_EXTERNAL=true` بگذارید؛ Compose volume خارجی را پاک یا دوباره مقداردهی اولیه نمی‌کند. این فرمان کانتینر app را بازسازی می‌کند و داده باقی می‌ماند:

```powershell
docker compose --env-file .env.compose.local up -d --force-recreate app
```

`docker compose down` نیز volume را حفظ می‌کند. **از `down -v`، حذف volume یا پاک‌کردن پوشهٔ PostgreSQL برای به‌روزرسانی استفاده نکنید؛ این عملیات داده‌ها را حذف می‌کند.** volume جای backup نیست. تغییر `POSTGRES_USER`، `POSTGRES_DB` یا `POSTGRES_PASSWORD` در فایل محیطی، کاربر/رمز یک volume از قبل مقداردهی‌شده را تغییر نمی‌دهد؛ تغییرهای بعدی باید صریحاً در خود PostgreSQL انجام شوند.

برای اجرای Next.js یا فرمان‌های دیتابیس روی میزبان، override توسعه تنها پورت loopback دیتابیس را منتشر می‌کند:

```powershell
docker compose --env-file .env.compose.local -f compose.yaml -f compose.dev.yaml up -d --wait db
```

در `.env.local` یا محیط shell، `PGHOST=127.0.0.1`، `PGPORT=5432` (یا `POSTGRES_PORT` انتخاب‌شده)، `PGDATABASE` و `PGUSER` مطابق Compose و `PGPASSWORD` مطابق `POSTGRES_PASSWORD` تنظیم شوند. این مقادیر برای اجرا در میزبان‌اند؛ Compose برای app و migrate، `PGHOST=db` و پورت داخلی ۵۴۳۲ را تعیین می‌کند. `DATABASE_URL` جایگزین اختیاری `PG*` برای اجرای میزبان است؛ هنگام استفاده از آن، گذرواژه را URL-encode کنید. ابزارها با `@next/env` تنظیم محیط Next.js را می‌خوانند؛ `.env.compose.local` را فقط Compose با `--env-file` می‌خواند.

| متغیر | کاربرد |
| --- | --- |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | مقداردهی اولیهٔ سرویس db و اتصال داخلی app/migrate |
| `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` یا `DATABASE_URL` | اتصال ابزارهای SQL و Next.js روی میزبان |
| `APP_PORT` / `POSTGRES_PORT` | پورت loopback برنامه / پورت اختیاری db در override توسعه |
| `SESSION_SECRET` | کلید امضای نشست؛ در production اجباری |
| `MFA_ENABLED`, `MFA_ENCRYPTION_KEY` | فعال‌سازی MFA و کلید رمزنگاری secret ذخیره‌شده |
| `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_DASHBOARD_URL` | مقادیر عمومی زمان build؛ پس از تغییر، image را دوباره بسازید |

فایل‌های محیطی واقعی وارد build context نمی‌شوند. image نهایی schema، migrationها، ابزارهای SQL و وابستگی‌های production آن‌ها را همراه خروجی standalone Next.js دارد. تنظیمات اتصال سرور هرگز نباید با `NEXT_PUBLIC_` نام‌گذاری شوند.

## migration و تغییرهای آیندهٔ schema

`db/schema.sql` مرجع schema فعلی و `db/migrations/*.sql` تاریخچهٔ تغییرهای قابل بازبینی است. موتور سبک SQL، migrationهای اعمال‌شده و checksum آن‌ها را ثبت می‌کند؛ اجرای مجدد migrationهای موجود امن است. migration اعمال‌شده را ویرایش نکنید. ابزار migration از schema sync یا تغییر خودکار هنگام شروع app استفاده نمی‌کند.

```powershell
pnpm db:status
pnpm db:generate -- add_user_timezone
pnpm db:migrate
```

`db:generate` فقط یک migration جدید با نام نسخه‌بندی‌شده می‌سازد؛ اختلاف schema را حدس نمی‌زند. SQL تغییر را در فایل تازه بنویسید و بازبینی کنید. برای وضعیت و اجرای migration با image نهایی نیز می‌توان از این فرمان‌ها استفاده کرد:

```powershell
docker compose --env-file .env.compose.local --profile tools run --rm migrate node scripts/db.mjs status
docker compose --env-file .env.compose.local --profile tools run --rm migrate
```

برای افزودن ستون: مرجع `db/schema.sql` را به‌روز کنید، با `db:generate` یک migration جدید بسازید، SQL آن را بازبینی و با `db:migrate` اعمال کنید، سپس type و mapping repository، validation و API مرتبط را به‌روز کنید و تست بیفزایید. اگر جدول داده دارد، ستون اجباری باید default مناسب یا backfill امن داشته باشد؛ معمولاً ابتدا nullable اضافه می‌شود، دادهٔ قبلی backfill می‌شود و سپس در migration جدا شرط `NOT NULL` افزوده می‌شود. پیش از اعمال روی دادهٔ اصلی، migration را روی نسخهٔ آزمایشی و backup بازیابی‌شده بررسی کنید. حذف ستون، داده یا rollback مخرب خودکار انجام نمی‌شود.

## کاربران قبلی و انتقال صریح JSON

فایل `data/users.json` در Git و image وارد نمی‌شود و توسط برنامه خوانده یا نوشته نمی‌شود. اگر فایل وجود دارد، آن را حفظ و backup کنید؛ هیچ انتقالی هنگام شروع برنامه یا اجرای migration رخ نمی‌دهد. برای انتقال حساب‌ها به PostgreSQL پس از اعمال migration، فرمان صریح زیر را روی میزبان اجرا کنید:

```powershell
pnpm db:import -- --file data/users.json --dry-run
pnpm db:import -- --file data/users.json --apply
```

پیش‌فرض import، dry-run است و عملیات آن rollback می‌شود. گزارش فقط نتیجه، شمار رکوردهای معتبر/منتقل‌شده/تکراری/ردشده و جایگاه/کد دلیل رد را ارائه می‌کند؛ hash، secret و رمز اتصال چاپ نمی‌شود. importer شناسه‌ها، hash موجود و ciphertext MFA را حفظ می‌کند، فایل مبدا را تغییر نمی‌دهد، تکرار امن را پشتیبانی می‌کند و حساب موجود را بازنویسی نمی‌کند. dry-run را بازبینی و تعارض‌های شناسه/ایمیل یا دادهٔ نامعتبر را پیش از اجرای واقعی حل کنید. کلید رمزنگاری MFA مبدا برای اعتبارسنجی AES-GCM secretهای منتقل‌شده لازم است. در حالت `--apply`، رکوردهای معتبر می‌توانند حتی با وجود رکورد ردشده commit شوند؛ وجود هر مورد ردشده با exit code برابر ۲ گزارش می‌شود، پس شمار رکوردها را بررسی کنید.

## مرز هویت موقت و LMS

فعلاً تنها جدول دامنهٔ `users` ساخته می‌شود. داشبورد فعلی فقط نام و وضعیت MFA کاربر جاری را مصرف می‌کند؛ درخواست سفر، سبد خرید و پرداخت placeholder هستند و جدول حدسی برای آن‌ها یا LMS ساخته نمی‌شود. `lib/user-repository.ts` قرارداد repository را نگه می‌دارد و احراز هویت از جزئیات PostgreSQL مستقل است. شناسهٔ محلی کاربر UUID است و دسترسی شخصی از شناسهٔ نشست معتبر محدود می‌شود؛ endpoint برای فهرست حساب‌ها یا دریافت حساب دلخواه اضافه نشده است. ایمیل نرمال‌شده یکتا، رمز فقط Argon2id و MFA با همان AES-256-GCM قبلی ذخیره می‌شود.

هنگام اتصال آیندهٔ LMS، پیاده‌سازی repository و مسیر اعتبارسنجی هویت تغییر می‌کند. email ورود، hash رمز و secret MFA محلی دادهٔ هویت موقت‌اند و انتقال آن‌ها تصمیم جداگانه‌ای می‌خواهد. `id` محلی را با یک نگاشت بازبینی‌شده به شناسهٔ پایدار LMS متصل کنید؛ تطبیق سادهٔ ایمیل به‌تنهایی اثبات مالکیت نیست. نام نمایش و داده‌های شخصی داشبوردی که در آینده ایجاد می‌شوند باید به همان نگاشت ارجاع دهند تا با تعویض منبع هویت از بین نروند. اکنون دادهٔ واقعی رزرو/پرداخت برای انتقال وجود ندارد و LMS پیاده‌سازی یا فراخوانی نمی‌شود.

## بررسی‌ها

```powershell
pnpm check
pnpm test:compose
docker compose --env-file .env.compose.local config --quiet
```

`test:compose` پس از `pnpm install` به Docker در حال اجرا نیاز دارد. این تست پروژه، image و volume مجزا می‌سازد، پورت دیتابیس آزمایشی را فقط روی loopback منتشر می‌کند، تست‌های SQL و HTTP ثبت‌نام/ورود/MFA/جداسازی کاربران را اجرا می‌کند و حفظ حساب پس از بازسازی app و db روی همان volume را می‌آزماید. در پایان فقط منابع اختصاصی همان اجرای تست را پاک می‌کند و به volume اجرای اصلی دست نمی‌زند.

تست SQL را می‌توان جدا اجرا کرد؛ ابتدا `TEST_DATABASE_URL` را در محیط shell برای یک دیتابیس **آزمایشی و قابل حذف** PostgreSQL 17 تنظیم کنید. این تست از `.env.local` یا اتصال production استفاده نمی‌کند و فقط schema تصادفی اختصاصی خودش را می‌سازد و پاک می‌کند:

```powershell
pnpm test:db
```

تست SQL ساخت schema خالی، migration تکرارپذیر، ثبت‌نام/ورود، ایمیل یکتا و جداسازی دادهٔ کاربران را بررسی می‌کند. CI گیت‌هاب در این تغییر دست‌کاری نشده است.

## اتصال داشبورد آماده

این مرحله رابط عمومی را مستقل نگه می‌دارد. وقتی آدرس HTTPS داشبورد آماده شد، آن را در `.env.local` قرار دهید:

```env
NEXT_PUBLIC_DASHBOARD_URL=https://dashboard.example.com
```

دکمهٔ «حساب و سبد خرید» و صفحهٔ `/account` بدون تغییر در صفحه‌های عمومی، کاربر را به آن پنل هدایت می‌کنند. جایگزین کردن فهرست نمونهٔ تورها با API داشبورد فقط به تغییر منبع `lib/tour-catalog.ts` نیاز دارد.

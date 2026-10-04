# قسطی روو

پلتفرم تور و سفر با مسیر پرداخت اقساطی شفاف؛ پیاده‌سازی‌شده با Next.js App Router، TypeScript و یک Worker پایتون برای پردازش فایل‌های کسب‌وکاری.

## فناوری‌ها

| لایه | پیاده‌سازی |
| --- | --- |
| رابط کاربری | HTML در JSX، CSS واکنش‌گرا، JavaScript/React 19.2 |
| اپلیکیشن | Next.js 16.3 + TypeScript 5 |
| احراز هویت | کوکی امضاشده، HttpOnly/SameSite، Argon2id و MFA اختیاری TOTP |
| Excel | OpenPyXL |
| PDF فارسی | ReportLab + Arabic Reshaper + Python BiDi |
| تصویر | Pillow و خروجی WebP |
| اتصال HTTP | HTTPX، با endpoint صرفاً محیطی |
| مشاهده‌پذیری | Structlog و Sentry اختیاری |

## اجرای محلی

1. فایل `.env.example` را به `.env.local` کپی و کلیدهای مناسب محیط را تنظیم کنید. برای توسعه، `MFA_ENABLED=false` کافی است.
2. وابستگی‌های JavaScript را نصب کنید:

   ```powershell
   pnpm install
   ```

3. وابستگی‌های Worker پایتون را به محیط مجزا یا مسیر محلی نصب کنید:

   ```powershell
   python -m pip install --target .python-packages -r services/requirements.txt
   ```

4. برنامه را اجرا کنید:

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

## ملاحظهٔ استقرار

`lib/user-repository.ts` برای اجرای کامل نسخهٔ توسعه، کاربران را در `data/users.json` نگه می‌دارد. این لایه یک interface جدا دارد و باید پیش از استقرار تولید با یک repository تراکنشیِ پایدار (مثلاً PostgreSQL) جایگزین شود. فایل کاربران در Git ثبت نمی‌شود. کلیدهای `SESSION_SECRET` و `MFA_ENCRYPTION_KEY` در تولید الزامی هستند.

## اتصال داشبورد آماده

این مرحله رابط عمومی را مستقل نگه می‌دارد. وقتی آدرس HTTPS داشبورد آماده شد، آن را در `.env.local` قرار دهید:

```env
NEXT_PUBLIC_DASHBOARD_URL=https://dashboard.example.com
```

دکمهٔ «حساب و سبد خرید» و صفحهٔ `/account` بدون تغییر در صفحه‌های عمومی، کاربر را به آن پنل هدایت می‌کنند. جایگزین کردن فهرست نمونهٔ تورها با API داشبورد فقط به تغییر منبع `lib/tour-catalog.ts` نیاز دارد.
# اجرای محلی Docker روی پورت 3030

```powershell
docker compose --env-file .env.compose.local -f compose.develop.yaml -p ghestiroo_develop up -d --build --wait
```

در صورت تنظیم `PGHOST` یا `DATABASE_URL`، همهٔ مسیرهای حساب از PostgreSQL استفاده می‌کنند؛
Compose پورت 3030 همین حالت را فعال می‌کند. دیتابیس موجود و کاربرانش حفظ می‌شوند.
JSON کاربران فقط برای اجرای مستقل بدون تنظیم دیتابیس است و خودکار به PostgreSQL منتقل نمی‌شود.
چالش‌های تأیید همچنان در `/app/data` و volume با نام `ghestiroo_develop_app_data` حفظ می‌شوند.

برای بررسی مبدأ درخواست، `AUTH_ALLOWED_ORIGINS` در Compose فقط
`http://127.0.0.1:3030` و `http://localhost:3030` را مجاز می‌کند. آدرس داخلی کانتینر
با آدرس مرورگر متفاوت است؛ هدرهای forwarded مبنای اعتماد نیستند.
برای محیط دیگری این فهرست را با مبدأهای دقیق همان محیط تنظیم کنید.

ارسال پیامک واقعی با `SMS_DRIVER=smsir` و کلید و قالب‌های SMS.ir در فایل محلی `.env`
فعال می‌شود. `SMS_DRIVER=console` همراه `SMS_TEST_MODE=true` فقط برای تست جداگانه است.

# مدیر اصلی هنگام استقرار

برای نصب HTTPS با پیامک، راهنمای [استقرار سرور و SMS](server-deployment.md) و فایل خصوصی `.env.server` را استفاده کنید.

نام و رمز مدیر را در فایل خصوصی `.env` قرار دهید:

```dotenv
ADMIN_BOOTSTRAP_USER=Admin
ADMIN_BOOTSTRAP_PASSWORD='YOUR_PRIVATE_PASSWORD_AT_LEAST_14_CHARACTERS'
```

فایل `.env` وارد Git یا تصویر Docker نمی‌شود. `.env.example` فقط نام متغیرها را نگه می‌دارد. نام کاربری در دیتابیس با حروف کوچک ذخیره می‌شود؛ ورود با `Admin` و `admin` هر دو پذیرفته است. رمز در دیتابیس فقط به‌صورت هش Argon2 ذخیره می‌شود.

در سرور جدید، فایل `.env.compose.example` را به `.env` کپی و تمام تنظیمات دیتابیس، secretها و آدرس‌ها را تکمیل کنید. با `docker compose --env-file .env -f compose.yaml up -d --build --wait` مدیر اولیه فقط وقتی ساخته می‌شود که دیتابیس هیچ مدیر دیگری نداشته باشد. برای دیتابیس موجود، پیش از استقرار از فرمان بکاپ‌دار موجود استفاده کنید: `./scripts/deploy-compose.ps1 -EnvFile .env -Build` در PowerShell.

برای ساخت مدیر در دیتابیس موجود، فایل خصوصی `.env.owner.local` را فقط با دو متغیر بالا بسازید و آن را به‌صورت موقت به کانتینر API منتقل کنید. این فایل هم در Git و هم هنگام ساخت Docker نادیده گرفته می‌شود:

```sh
docker compose --env-file .env -f compose.yaml cp .env.owner.local admin-api:/tmp/owner.env
docker compose --env-file .env -f compose.yaml exec -T admin-api python -m services.admin.manage_owner --env-file /tmp/owner.env
docker compose --env-file .env -f compose.yaml exec -T --user root admin-api python -c "from pathlib import Path; Path('/tmp/owner.env').unlink()"
```

برای جایگزینی حساب `edni`، به فرمان مدیریتی `--remove-user edni` اضافه کنید. ابتدا مدیر جدید ساخته می‌شود؛ حذف حساب قدیمی و نشست‌های آن در همان تراکنش انجام می‌شود. گزارش اقدامات قدیمی حفظ می‌شود. اگر حساب قدیمی به پرونده یا بررسی مالی متصل باشد، عملیات متوقف می‌شود تا سابقهٔ بررسی‌کننده تغییر نکند؛ آن حساب را از پنل غیرفعال کنید.

تغییر رمز در `.env` رمز حساب موجود را خودکار عوض نمی‌کند. برای تغییر عمدی رمز، فرمان مدیریتی را با `--reset-password` اجرا کنید؛ نشست‌های قبلی آن مدیر لغو می‌شوند. رمز واقعی را در آرگومان خط فرمان، مستندات یا فایل example قرار ندهید.

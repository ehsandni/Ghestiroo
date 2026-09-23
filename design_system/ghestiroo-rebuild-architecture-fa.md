# معماری بازطراحی قسطی روو — نسخهٔ صفر برای تأیید

> وضعیت: تحلیل پیش از پیاده‌سازی. این سند هیچ تغییر محصولی یا کدنویسی جدید را تأیید نمی‌کند؛ مبنای چت‌های بعدی برای هر بخش است.

## تصمیم‌های قطعی این نسخه

- قسطی روو یک **بازارگاه سفر با گزینهٔ پرداخت اقساطی در دل هر محصول** است، نه وب‌سایت وام یا دسته‌ای مجزا از «تور اقساطی».
- مسیر اصلی کاربر: کشف سفر → جست‌وجو/فیلتر → مقایسه → جزئیات پکیج → انتخاب طرح پرداخت → مسافر و مدارک → پرداخت/صدور → مدیریت سفر و پرداخت‌ها.
- زبان، ترتیب و رفتار رابط از ابتدا RTL و فارسی است؛ کد فرودگاه، نام ایرلاین، نام هتل و شناسهٔ رزرو در بلوک‌های LTR موضعی نمایش داده می‌شوند.
- ساختار محتوایی «تور، پرواز، مقصد، خدمات، پیشنهاد ویژه و پشتیبانی» حفظ می‌شود؛ ظاهر و مسیر تبدیل به استاندارد مدرن سفر ارتقا می‌یابد.
- در این مرحله هیچ `git push` یا تغییر در صفحه‌های محصول انجام نشده است.

## فرض‌های کاری

- اولویت MVP با تورهای خارجی است؛ پرواز مستقل یک مسیر قابل‌گسترش خواهد بود، نه مانع ساخت مسیر تور.
- قیمت/ظرفیت واقعی از تأمین‌کننده یا پنل کسب‌وکار خواهد آمد. دادهٔ فعلی صرفاً fixture رابط است.
- هر مبلغ در تجربهٔ عمومی با واحد ثابت «تومان» نمایش داده می‌شود و snapshot مالی هنگام ثبت سفارش قفل می‌شود.
- فرمول و سیاست حقوقی اقساط باید قبل از فعال‌شدن پرداخت واقعی توسط کسب‌وکار/حقوقی تأیید شود.

## ۱. معماری فعلی پروژه

### فناوری و مرزهای فعلی

| لایه | وضعیت فعلی | برداشت معماری |
| --- | --- | --- |
| وب | Next.js 16.3، App Router، React 19 و TypeScript strict | پایهٔ مناسب برای SSR/SEO صفحات مقصد و تور |
| ظاهر | CSS سراسری در `app/globals.css` | سریع برای MVP، اما برای مقیاس کامپوننتی نیازمند لایه‌بندی است |
| تورها | `lib/tour-catalog.ts` با ۳ fixture | دادهٔ واقعی، جست‌وجو، قیمت‌گذاری و موجودی ندارد |
| هویت | کوکی امضاشده، Argon2id و MFA اختیاری TOTP | موجود است؛ repository فعلی فایل‌محور و مناسب تولید نیست |
| پردازش فایل | Worker پایتون برای Excel، PDF، تصویر و اتصال تأمین‌کننده | قابل استفاده برای عملیات داخلی، مستقل از هستهٔ تجربهٔ رزرو |
| استقرار | `output: standalone` و Dockerfile | نقطهٔ شروع مناسبی برای استقرار کانتینری |

```text
مرورگر RTL
    │
    ▼
Next.js App Router
    ├── صفحات عمومی، حساب و داشبورد
    ├── Route Handlers احراز هویت و پردازش فایل
    ├── lib/tour-catalog.ts  ← دادهٔ نمونهٔ تور
    └── CSS سراسری + توکن‌های طراحی
             │
             ▼
     Worker پایتون / اتصال تأمین‌کننده (اختیاری)

هدف بازطراحی:
مرورگر → UI/Domain Components → Catalog Adapter → تأمین‌کننده/پنل
                                      └→ Pricing & Installment Snapshot → Order/Payment
```

### مسیرهای موجود

| گروه | مسیر موجود | وضعیت نسبت به محصول هدف |
| --- | --- | --- |
| کشف | `/`، `/tours`، `/tours/[slug]`، `/destinations` | وجود دارد؛ نیازمند بازطراحی ساختار، داده و تجربهٔ جست‌وجو |
| محتوا | `/guide`، `/faq`، `/about`، `/contact`، `/terms`، `/privacy` | وجود دارد؛ محتوای راهنما و اعتماد را پوشش می‌دهد |
| اقساط | `/installments` | وجود دارد؛ ماشین‌حساب واقعی و اتصال به محصول ندارد |
| حساب | `/account`، `/login`، `/register`، `/dashboard`، `/dashboard/security` | وجود دارد؛ هنوز مدیریت سفر/پرداخت هدف را پوشش نمی‌دهد |
| API | `/api/auth/*`، `/api/health`، `/api/process/*`، `/api/integrations/supplier` | API رزرو، کاتالوگ، قیمت، موجودی و پرداخت ندارد |

### اجزای موجود و وضعیت استفادهٔ مجدد

| جزء | مسیر | تصمیم |
| --- | --- | --- |
| Root layout و RTL | `app/layout.tsx` | حفظ شود؛ محل درست برای typography، metadata و shell مشترک است |
| Header / Footer | `components/site-header.tsx` و `components/site-footer.tsx` | بازطراحی شود؛ دادهٔ ناوبری باید جدا از JSX شود |
| Tour fixture | `lib/tour-catalog.ts` | تا اتصال واقعی حفظ شود، اما پشت `CatalogRepository`/adapter قرار گیرد |
| Tour list/detail | `app/tours/page.tsx` و `app/tours/[slug]/page.tsx` | بازنویسی مرحله‌ای بر پایهٔ Tour Card و Product Detail جدید |
| Installment planner | `components/installment-planner.tsx` | از نمایش توضیحی به محاسبه‌گر snapshot-محور تبدیل شود |
| Auth / MFA | `lib/auth.ts`، `lib/session.ts`، `lib/user-repository.ts` | در MVP عمومی دست‌نخورده بماند؛ repository تولیدی در فاز حساب جایگزین شود |
| Tokens | `design_system/ghestiroo-tokens.css` و JSON | منبع حقیقت رنگ/فاصله/شعاع برای بازطراحی هستند |

### شکاف‌های مهم فعلی

1. هیچ مدل یا API واقعی برای پکیج سفر، تاریخ خروج، اتاق، ظرفیت، قیمت و موجودی وجود ندارد.
2. صفحهٔ خانه Search Widget ندارد و `/tours` فقط یک فهرست ساده است.
3. کارت تور قیمت کل، قیمت ماهانه، هتل، ایرلاین، ستاره، امتیاز و خدمات را یک‌جا نشان نمی‌دهد.
4. صفحهٔ جزئیات گالری، itinerary، تاریخ خروج، باکس رزرو sticky، اطلاعات هتل/پرواز و review ندارد.
5. تجربهٔ اقساط فعلی مبلغ واقعی، پیش‌پرداخت، باقیمانده، کارمزد، برنامهٔ اقساط و snapshot نهایی ندارد.
6. مسیرهای `/flights`، `/deals`، `/support` و رزرو/checkout وجود ندارند.
7. تست خودکار رابط و CI مشاهده نشد؛ قبل از اتصال مالی/رزرو باید اضافه شود.

## ۲. الگوهای مرجع که فقط برای UX استفاده می‌شوند

| مرجع | الگوی قابل اقتباس | کاربرد در قسطی روو |
| --- | --- | --- |
| [جهان باستان](https://jahanbastan.ir/) | خدمات سفر آشنا، پیشنهاد منتخب، مقصد/کشور، هتل، ویزا، پشتیبانی | حفظ زبان و سلسله‌مراتب مورد انتظار کاربر فارسی‌زبان |
| [TourRadar](https://www.tourradar.com/o/explore/tours) | جست‌وجوی مقصد/تاریخ/مسافر، کارت قابل‌اسکن، فیلتر و مقایسه | کشف و مقایسهٔ پکیج‌های تور |
| [Exoticca](https://www.exoticca.com/us/landing/vacation-packages) | روایت یک پکیج کامل شامل پرواز، هتل، ترانسفر و گشت | نمایش سفر به‌عنوان یک محصول واحد |
| [loveholidays](https://www.loveholidays.com/holidays/) | سرچ‌سامری، فیلترهای پیش‌رونده و تصمیم‌گیری قیمت‌محور | فیلتر مقصد، مدت، اتاق، مسافر، بودجه و مبلغ ماهانه |

هیچ رنگ، برند، متن تبلیغاتی یا ظاهر این سایت‌ها نباید کپی شود.

## ۳. معماری اطلاعات پیشنهادی

```text
خانه /
├── تورهای خارجی /tours
│   ├── نتیجهٔ جست‌وجو /tours?destination=&date=&duration=&budget=
│   ├── مقصد /destinations/[country-or-city]
│   └── جزئیات پکیج /tours/[slug]
│       ├── انتخاب تاریخ و مسافر
│       ├── انتخاب طرح اقساط
│       └── رزرو /checkout/[quoteId]
├── پرواز /flights
│   ├── جست‌وجو و نتایج
│   └── جزئیات گزینهٔ پرواز
├── مقاصد /destinations
├── پیشنهادهای ویژه /deals
├── خرید اقساطی /installments
├── راهنما /guide
├── تماس و پشتیبانی /contact و /support
└── حساب کاربری /account
    ├── سفرها و رزروها
    ├── پرداخت‌ها و برنامهٔ اقساط
    ├── مدارک و وضعیت بررسی
    └── پروفایل و امنیت
```

### ناوبری عمومی نهایی

`خانه | تورهای خارجی | پرواز | مقاصد | پیشنهادهای ویژه | خرید اقساطی | راهنما | تماس با ما | حساب کاربری`

در هدر یک نوار عملیاتی جدا برای «مدیریت رزرو»، «پشتیبانی» و «ورود» نگه داشته می‌شود. در موبایل، همین اطلاعات به navigation drawer منتقل می‌شود؛ نه به منوی چندلایهٔ شلوغ.

## ۴. صفحه‌های موردنیاز و اولویت ساخت

| اولویت | صفحه/مسیر | هدف کاربر | وابستگی |
| --- | --- | --- | --- |
| P0 | Home `/` | شروع سفر و کشف سریع | Search Widget، Destination/Package Card |
| P0 | Tours `/tours` | فیلتر، مرتب‌سازی، مقایسه | Search state، Filter Panel، Tour Card |
| P0 | Tour detail `/tours/[slug]` | فهم پکیج کامل و قیمت‌گذاری | Product/Departure/Quote model |
| P0 | Checkout `/checkout/[quoteId]` | نهایی‌کردن سفر و اقساط | quote، payment plan، مسافر، مدارک |
| P1 | Deals `/deals` | کشف فرصت و تبدیل سریع | offer/promotion model |
| P1 | Destinations `/destinations/[slug]` | الهام و SEO | editorial + product listing |
| P1 | Installments `/installments` | فهم شفاف روش و برآورد | calculator با هشدارهای حقوقی |
| P1 | Account `/account/*` | پیگیری رزرو، اقساط و مدارک | order/payment/review API |
| P2 | Flights `/flights` | پرواز مستقل | flight supplier + price/availability |
| P2 | Support `/support` | پیگیری و کمک‌گرفتن | ticket/contact integration |

## ۵. سیستم طراحی پیشنهادی

### مبنا و تضاد نیازمند تأیید

توکن‌های موجود سرمه‌ای، صورتی و mint را تعریف می‌کنند، اما brief جدید «سرمه‌ای + سبز» را می‌خواهد. برای جلوگیری از تغییر سلیقه‌ای:

- **پیشنهاد:** سرمه‌ای برای اعتماد/ساختار، سبز mint برای وضعیت موفق و affordanceهای مالی، سفید و neutral برای ۷۰٪ سطح؛ صورتی فعلی تا تأیید برند فقط accent محدود بماند.
- **نیازمند تأیید شما در چت UI:** آیا صورتی لوگو/CTA باقی بماند یا primary action کاملاً سبز شود؟

### نسبت و قواعد بصری

| لایه | سهم تقریبی | نقش |
| --- | ---: | --- |
| سفید/neutral | ۷۰٪ | canvas، کارت، محتوای قابل‌اسکن |
| سرمه‌ای | ۲۰٪ | header، عنوان، اطلاعات قابل‌اعتماد و CTA ثانویه |
| سبز mint | ۱۰٪ | وضعیت موفق، eligibility، مبلغ ماهانه و تأیید |

- فونت پایه: Vazirmatn/IRANSansX با fallback فعلی؛ متن اصلی حداقل ۱۶px و label حداقل ۱۴px.
- شبکهٔ فاصله: پایهٔ ۴px؛ شعاع‌های فعلی ۱۰/۱۶/۲۴px حفظ می‌شوند.
- کنتراست و focus tokenهای موجود باید در همهٔ کنترل‌های جدید اعمال شوند.
- از gradient سنگین، glassmorphism، بنرهای متعدد و animation تزئینی پرهیز شود.

### قرارداد نمایش قیمت

هر Tour Card، Flight Card و Booking Summary باید این ترتیب ثابت را داشته باشد:

```text
قیمت کل: ۸۹٬۰۰۰٬۰۰۰ تومان
پیش‌پرداخت: از ۱۴٬۰۰۰٬۰۰۰ تومان
اقساط: از ۷٬۹۰۰٬۰۰۰ تومان / ماه
کل تعهد: فقط پس از انتخاب طرح، شفاف و قابل مشاهده
```

«از مبلغ ماهانه» فقط با نشانهٔ واضح، تعداد ماه و شرایط نمونه نمایش داده می‌شود؛ هیچ ادعای قطعی مالی بدون quote معتبر نشان داده نمی‌شود.

## ۶. ساختار کامپوننت‌ها

```text
components/
├── ui/                         # primitives، قابل‌استفاده در همه‌جا
│   ├── Button, Input, Select, Checkbox, Radio, Badge, Tabs, Accordion
│   ├── Price, InstallmentPrice, Currency, LtrInline
│   └── Modal, Drawer, Skeleton, EmptyState, ErrorState
├── layout/
│   ├── SiteHeader, UtilityBar, MobileNavigation, SiteFooter
│   └── PageContainer, SectionHeading, Breadcrumbs
├── travel/
│   ├── SearchWidget, SearchSummary, DestinationCard
│   ├── TourCard, FlightCard, PackageInclusions, TourFacts
│   ├── TourFilters, SortControl, ComparisonDrawer
│   ├── Gallery, Itinerary, DeparturePicker, TravelerPicker
│   └── ReviewCard
├── finance/
│   ├── InstallmentPrice, InstallmentCalculator, PlanSelector
│   ├── PaymentSummary, PaymentSchedule, EligibilityNotice
│   └── DocumentStatus
├── booking/
│   ├── BookingSummary, BookingStepper, TravelerForm
│   ├── DocumentUploader, OrderStatus, ManageBooking
│   └── StickyBookingBox / MobileBookingCTA
└── account/
    ├── AccountNavigation, TripList, PaymentList, ProfileForm
    └── SecuritySettings
```

قانون مرزبندی: کامپوننت‌های `ui` نباید منطق تور یا اقساط داشته باشند. منطق قیمت و اقساط در domain (`finance`) نگهداری می‌شود، نه داخل Tour Card یا صفحه.

## ۷. مدل‌های دادهٔ هدف

### وضعیت موجود

- کاتالوگ فعلی: `Tour` با slug، مقصد، مدت، payment و included services.
- EER موجود، مدل مفهومی گسترده‌تری برای `TRAVEL_PRODUCT`، `TOUR_PRODUCT`، `PAYMENT_PLAN`، `ORDER_ITEM`، `PAYABLE_OBLIGATION`، `CHEQUE_GUARANTEE` و `REVIEW_CASE` تعریف می‌کند.
- قوانین مالی فعلی سند EER: `B = P − D`، `F = B × ۰.۰۶ × N`، و snapshot مالی پس از ثبت غیرقابل‌تغییر است. فعال‌سازی این فرمول منوط به تأیید کسب‌وکار است.

### مدل‌های لازم برای رابط و API جدید

| مدل | فیلدهای حداقلی | کاربرد |
| --- | --- | --- |
| `Destination` | id, slug, nameFa, nameEn, country, heroImage, intro | صفحه مقصد و جست‌وجو |
| `TourPackage` | id, slug, destinationIds, title, durationNights, itinerary, inclusions, exclusions | تعریف سفر کامل |
| `HotelStay` | hotelName, stars, boardBasis, city, roomOptions, images | خوانایی اقامت در پکیج |
| `FlightSegment` | airline, flightNo, origin, destination, departAt, arriveAt, baggage | نمایش دقیق پرواز و RTL/LTR |
| `Departure` | id, packageId, dates, capacity, availabilityStatus | انتخاب تاریخ و ظرفیت |
| `Offer` | externalOfferId, supplierId, departureId, price, currency, expiresAt | قیمت و موجودی قابل تغییر |
| `Quote` | id, offerId, travelers, priceBreakdown, expiresAt, financialSnapshot | تصمیم مالی معتبر پیش از checkout |
| `InstallmentPlan` | downPayment, termMonths, financedAmount, fee, monthlyAmount, totalPayable | انتخاب و نمایش اقساط |
| `Order` | id, userId, quoteId, status, travelers, planSnapshot | نقطهٔ اتصال رزرو، مدارک و پرداخت |
| `PaymentSchedule` | orderId, installmentNo, dueDate, amount, status | مدیریت اقساط در حساب کاربری |
| `ReviewCase` | orderId, documents, status, decision, reason | مدارک/چک و شفافیت بررسی |
| `Review` | packageId, rating, author, source, body, publishedAt | اعتماد و social proof |

### الگوی اتصال داده

```text
Page / Component
  → CatalogService (interface)
      → MockCatalogAdapter        # توسعهٔ رابط بدون API واقعی
      → SupplierCatalogAdapter    # مرحلهٔ اتصال تأمین‌کننده

Checkout
  → QuoteService
  → InstallmentCalculator (pure + نسخه‌دار)
  → OrderService
  → Payment / Review integrations
```

این لایهٔ adapter اجازه می‌دهد در چت‌های UI ابتدا صفحات را با دادهٔ کنترل‌شده بسازیم، بدون آن‌که قرارداد API واقعی را از پیش حدس بزنیم.

## ۸. جریان تجربهٔ نهایی

```text
Hero/Search
  → Tour listing + فیلتر سفر و بودجهٔ ماهانه
  → Compare (حداکثر ۳ گزینه)
  → Tour detail + تاریخ/مسافر
  → Quote موقت + قیمت کل و امکان اقساط
  → انتخاب پیش‌پرداخت/مدت
  → اطلاعات مسافر و مدارک
  → تأیید پرداخت/بررسی
  → صدور و مدیریت سفر/اقساط
```

نقاط حقیقت که هر صفحه باید نشان دهد:

| گام | کاربر باید بداند |
| --- | --- |
| لیست | مقصد، مدت، هتل، خدمات، قیمت کل و «از مبلغ ماهانه» |
| جزئیات | چه چیزی در پکیج هست و چه چیزی نیست؛ تاریخ/ظرفیت و شرایط لغو |
| طرح اقساط | پیش‌پرداخت، مبلغ تأمین‌شده، تعداد قسط، مبلغ ماهانه، کارمزد و کل تعهد |
| checkout | چه چیزی با ثبت سفارش قفل می‌شود و اقدام بعدی چیست |
| حساب | وضعیت رزرو، وضعیت مدارک، سررسید و رسید پرداخت |

## ۹. نقشهٔ اجرا، فقط پس از تأیید معماری

| فاز | خروجی | معیار پایان |
| --- | --- | --- |
| ۰. تأیید | این سند، تصمیم رنگ و سیاست اولیهٔ مالی | شما معماری و اولویت صفحهٔ اول را تأیید کنید |
| ۱. Foundation | App shell، tokens، primitiveها، navigation و mock catalog adapter | RTL، responsive و WCAG پایه بررسی شده باشد |
| ۲. Discovery | Home، Search Widget، `/tours`، filter/sort و Tour Card | کاربر بتواند یک تور را با بودجهٔ ماهانه پیدا کند |
| ۳. Product | Tour detail، gallery، itinerary، sticky booking و quote preview | کاربر پکیج کامل و مبلغ‌ها را درست بازگو کند |
| ۴. Finance/Checkout | Plan selector، payment summary، traveler/docs و order state | snapshot مالی قابل‌فهم و immutable باشد |
| ۵. Account | رزروها، اقساط، مدارک، اعلان‌ها و پشتیبانی | بعد از خرید، سفر و پرداخت قابل پیگیری باشد |
| ۶. Integrations | supplier، پرداخت، دیتابیس production و observability | idempotency، خطا و ظرفیت واقعی کنترل شده باشد |
| ۷. QA | تست unit/integration/e2e، accessibility و تست با ۵–۸ کاربر | مسیر اصلی با نرخ تکمیل هدف ≥۸۵٪ اعتبارسنجی شود |

## ۱۰. تصمیم‌های باز برای چت‌های بعدی

1. رنگ primary نهایی: سبز mint یا صورتی موجود؟
2. بازار اولیه: فقط تور خارجی یا پرواز مستقل نیز در MVP؟
3. تأمین‌کنندهٔ تور/پرواز و قرارداد دادهٔ قیمت و ظرفیت چیست؟
4. نرخ و سیاست واقعی اقساط، شرایط eligibility و نوع تضمین چیست؟
5. آیا کاربران می‌توانند بدون ورود quote بگیرند و ورود فقط در checkout لازم باشد؟
6. آیا داشبورد فعلی همان محصول هدف حساب کاربری است یا سرویس جداگانه‌ای خواهد بود؟
7. اولویت نخست برای چت بعدی چیست: Home/Search، Tour Listing، Tour Detail یا Installment Checkout؟

## قرارداد کار برای ادامه

- هر چت جدید فقط یک بخش از این نقشه را تغییر می‌دهد و scope آن قبل از کدنویسی مشخص می‌شود.
- هیچ push به GitHub انجام نمی‌شود مگر با دستور صریح شما.
- دادهٔ واقعی، سیاست مالی و متن حقوقی را حدس نمی‌زنیم؛ با adapter، feature flag و stateهای «در انتظار تأیید» پیش می‌رویم.
- پیش از merge هر بخش: TypeScript، responsive RTL، keyboard/focus، empty/loading/error states و سازگاری با tokenها بررسی می‌شود.

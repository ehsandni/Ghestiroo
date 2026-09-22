# قیود مدل EER قسطی روو

این فایل همراه نمودار `EER_قسطی_روو.svg` است و قیود معنایی‌ای را ثبت می‌کند که صرفاً با کلید خارجی قابل بیان نیستند.

## تخصص‌سازی‌ها

- `ACTOR → USER_ACCOUNT | SYSTEM_ACTOR`: کامل و مجزا (`total, disjoint`).
- `USER_ACCOUNT → CUSTOMER_PROFILE | STAFF_PROFILE`: کامل و هم‌پوشان (`total, overlapping`). یک کارمند می‌تواند مشتری نیز باشد.
- `TRAVEL_PRODUCT → TRANSPORT_PRODUCT | HOTEL_PRODUCT | TOUR_PRODUCT`: کامل و مجزا در دامنه MVP.
- `TRANSPORT_PRODUCT → FLIGHT_PRODUCT | TRAIN_PRODUCT | BUS_PRODUCT`: کامل و مجزا.
- `PAYMENT_PLAN → CASH_PAYMENT_PLAN | INSTALLMENT_PLAN`: کامل و مجزا.
- `INSTALLMENT_PLAN → FULL_INSTALLMENT_PLAN | HYBRID_INSTALLMENT_PLAN`: کامل و مجزا.
- `PAYABLE_OBLIGATION → CASH_BALANCE | DOWN_PAYMENT | INSTALLMENT`: کامل و مجزا.

## قواعد مالی

- `P`: مبلغ نهایی سفارش، `D`: پیش‌پرداخت، `B = P - D`: مبلغ تأمین‌شده و `N`: تعداد ماه.
- کارمزد ساده و غیرمرکب: `F = B × 0.06 × N`.
- مجموع اقساط: `A = B + F` و کل تعهد مشتری: `T = D + A = P + F`.
- در `FULL_INSTALLMENT_PLAN` مقدار `D = 0` است و هیچ رکورد `DOWN_PAYMENT` ساخته نمی‌شود.
- در `HYBRID_INSTALLMENT_PLAN` باید `0 < D < P` باشد و دقیقاً یک `DOWN_PAYMENT` وجود داشته باشد.
- تعداد `INSTALLMENT`ها دقیقاً برابر `term_months` و مجموع آن‌ها برابر `A` است؛ اختلاف گردکردن فقط روی قسط آخر می‌نشیند.
- ترکیب `(payment_plan_id, installment_no)` برای اقساط یکتا است.
- طرح و `financial_snapshot` پس از ثبت نهایی تغییرناپذیرند؛ اصلاح مالی نیازمند نسخه یا طرح جدید است.

## پرداخت و صدور

- هر `PAYABLE_OBLIGATION` می‌تواند چند `PAYMENT_INTENT` داشته باشد؛ هر intent می‌تواند چند تلاش `PAYMENT_TRANSACTION` داشته باشد.
- برای هر تعهد، حداکثر یک تسویه موفق معتبر است؛ idempotency و محدودیت یکتا باید پرداخت تکراری را مسدود کنند.
- صدور نقدی نیازمند تسویه کامل است.
- صدور تمام‌اقساطی نیازمند تصمیم نهایی تأیید است.
- صدور ترکیبی علاوه بر تأیید، نیازمند تسویه موفق `DOWN_PAYMENT` است.
- برای هر سفارش حداکثر یک `ISSUANCE_AUTHORIZATION` مؤثر وجود دارد.

## بررسی چک

- پس از ارسال طرح اقساط، حداقل یک `CHEQUE_GUARANTEE` لازم است؛ تعداد و پوشش چک‌ها تابع سیاست است و هنوز تصمیم باز PRD محسوب می‌شود.
- `CHEQUE_DOCUMENT` نسخه‌ای و تغییرناپذیر است؛ `REVIEW_CASE_DOCUMENT` دقیقاً نسخه‌هایی را ثبت می‌کند که در آن دور بررسی دیده شده‌اند.
- در هر لحظه فقط یک `REVIEW_CASE` باز برای یک طرح مجاز است.
- هر پرونده بسته دقیقاً یک `REVIEW_DECISION` نهایی دارد؛ رد یا درخواست اصلاح باید دلیل قابل‌نمایش داشته باشد.
- ترکیب `(payment_plan_id, round_no)` در `REVIEW_DECISION` یکتا است.

## موجودیت‌های ضعیف و واسط

- ضعیف: `ORDER_ITEM`, `ORDER_TRAVELER`, `ISSUED_DOCUMENT`, `POLICY_TERM`, `CHEQUE_GUARANTEE`, `CHEQUE_DOCUMENT`, `REVIEW_CASE`, `PAYMENT_TRANSACTION`.
- واسط: `USER_ROLE`, `PRODUCT_OFFER`, `ORDER_ITEM_TRAVELER`, `REVIEW_CASE_DOCUMENT`.
- وضعیت‌های گذرا و نقش‌های قابل‌تغییر به subtype تبدیل نشده‌اند.
- شناسه‌های بیرونی پیشنهاد و رزرو به‌ترتیب با تامین‌کننده یکتا می‌شوند: `(supplier_id, external_offer_id)` و `(supplier_id, external_booking_id)`.

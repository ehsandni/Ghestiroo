"""Bus-only editorial schema. Stable Catalog IDs are shared by dated services."""

def field(key, label, kind="text", *, required=False, options=None, help="", group="اطلاعات اصلی", default=""):
    return dict(key=key, label=label, type=kind, required=required, options=options or [], help=help, group=group, default=default)

YES_NO = [("yes", "بله"), ("no", "خیر")]
AVAILABILITY = [("available", "قابل درخواست"), ("on_request", "نیازمند استعلام"), ("sold_out", "تکمیل ظرفیت"), ("closed", "بسته")]
SCHEMA = {
    "cities": ("شهرها", [field("province", "استان؛ برای شهرهای ایران"), field("country", "کد دوحرفی کشور", required=True, help="مانند IR؛ نام شهر را در عنوان وارد کنید."), field("timezone", "منطقه زمانی", required=True, help="مانند Asia/Tehran یا Europe/Istanbul")]),
    "terminals": ("پایانه‌ها", [field("city", "شهر", "cities", required=True), field("address", "نشانی پایانه", "textarea", required=True)]),
    "points": ("محل سوارشدن و پیاده‌شدن", [field("terminal", "پایانه مرتبط", "terminals", required=True), field("address", "نشانی دقیق", "textarea", required=True)]),
    "companies": ("شرکت‌ها و تعاونی‌ها", [field("description", "توضیحات", "textarea"), field("image", "لوگوی شرکت", "file", help="یک بار آپلود کنید؛ در تمام سرویس‌های این شرکت نمایش داده می‌شود.")]),
    "types": ("نوع اتوبوس", [field("model", "مدل وسیله"), field("grade", "رده خدمات", help="مانند VIP؛ امکانات هر سرویس جداگانه ثبت می‌شود.")]),
    "layouts": ("الگوهای صندلی", [
        field("columns", "تعداد ستون با احتساب راهرو", "number", required=True, default=5),
        field("driver_column", "ستون راننده از چپ (از ۱)", "number", required=True, default=1),
        field("seats", "چیدمان واقعی", "repeat", required=True, options=[("number", "شماره صندلی", "text"), ("row", "ردیف از جلو", "number"), ("column", "ستون از چپ", "number")], help="فقط جای صندلی‌ها را ثبت کنید؛ خانه خالی راهرو است. الگوی ۱+۲ و ۲+۲ با محل واقعی صندلی‌ها مشخص می‌شود."),
    ]),
    "policies": ("قواعد مسافر و تعرفه", [
        field("source", "منبع تأییدشده قواعد", "url", required=True), field("valid_until", "اعتبار قواعد تا", "date", required=True),
        field("terms", "شرایط همراهی و کودک", "textarea", required=True),
        field("adult_age", "سن همراه واجد شرایط", "number", required=True, help="از منبع همین شرکت وارد کنید؛ مقدار پیش‌فرض قانونی وجود ندارد."),
        field("max_dependents", "حداکثر مسافر نیازمند همراه به ازای هر همراه", "number", help="خالی: محدودیت عددی تأیید نشده. صفر: پذیرش این گروه ممکن نیست."),
        field("bands", "گروه‌های سنی و تعرفه", "repeat", required=True, options=[("key", "شناسه ثابت", "text"), ("label", "عنوان گروه", "text"), ("min_age", "از سن کامل", "number"), ("max_age", "تا سن کامل", "number"), ("seat", "صندلی مستقل yes/no", "text"), ("fare_bps", "نرخ از ۱۰۰۰۰", "number"), ("companion", "نیاز به همراه yes/no", "text")], help="سن در تاریخ حرکت محاسبه می‌شود. ۱۰۰۰۰ برابر نرخ کامل، ۵۰۰۰ نصف؛ صفر فقط با تأیید منبع. گروه‌ها هم‌پوشانی نداشته باشند."),
        field("seat_restrictions", "قواعد تخصیص صندلی", "select", required=True, options=[("none", "بدون محدودیت اضافه طبق منبع"), ("review", "نیاز به تأیید کارشناس شرکت")], default="review"),
    ]),
    "services": ("سرویس‌های تاریخ‌دار", [
        field("discovery_image", "تصویر کارت منتخب", "file", help="اختیاری؛ عکس کارت این سرویس در پیشنهادهای منتخب صفحه اتوبوس. لوگوی شرکت تغییر نمی‌کند."),
        field("scope", "محدوده", "select", required=True, options=[("domestic", "داخلی"), ("international", "خارجی")], default="domestic"),
        field("company", "شرکت یا تعاونی", "companies", required=True, help="نام و لوگو از صفحهٔ مشترک شرکت‌های حمل‌ونقل انتخاب می‌شود."), field("vehicle", "نوع اتوبوس", "types"),
        field("featured", "نمایش در پیشنهادهای منتخب", "select", options=YES_NO, default="no"), field("origin", "پایانه مبدأ", "terminals", required=True), field("destination", "پایانه مقصد", "terminals", required=True),
        field("boarding", "محل سوارشدن متفاوت", "points", help="فقط محل تعریف‌شده متعلق به پایانه مبدأ."), field("alighting", "محل پیاده‌شدن متفاوت", "points"),
        field("departure", "زمان حرکت از محل سوارشدن", required=True, help="ISO با اختلاف ساعت: 2030-01-10T23:00:00+03:30", group="زمان سفر"),
        field("arrival", "زمان رسیدن (اختیاری)", help="ISO با اختلاف ساعت مقصد؛ روز بعد را صریح وارد کنید.", group="زمان سفر"),
        field("arrival_approximate", "زمان رسیدن تقریبی است", "select", options=YES_NO, default="yes", group="زمان سفر"),
        field("duration_minutes", "مدت تقریبی سفر به دقیقه", "number", group="زمان سفر"),
        field("border_note", "توضیح تأخیر مرزی", "textarea", group="زمان سفر"),
        field("stops", "توقف‌های مسیر", "repeat", options=[("place", "محل توقف", "text"), ("note", "توضیح", "text")], help="توقف به‌تنهایی مجوز سوارشدن نیست.", group="زمان سفر"),
        field("availability", "وضعیت عرضه", "select", required=True, options=AVAILABILITY, default="on_request", group="عرضه و صندلی"),
        field("max_passengers", "سقف مسافر هر درخواست (۱ تا ۲۰)", "number", required=True, default=20, group="عرضه و صندلی"),
        field("deadline", "مهلت ثبت درخواست", help="ISO همراه منطقه زمانی؛ خالی یعنی تا زمان حرکت.", group="عرضه و صندلی"),
        field("inventory", "منبع موجودی", "select", required=True, options=[("manual", "دستی؛ تخصیص با استعلام"), ("snapshot", "نقشه و موجودی تأییدشده با مهلت اعتبار")], default="manual", group="عرضه و صندلی"),
        field("inventory_source", "مرجع خصوصی موجودی", group="عرضه و صندلی"),
        field("inventory_updated", "آخرین به‌روزرسانی موجودی", help="ISO همراه منطقه زمانی", group="عرضه و صندلی"),
        field("inventory_until", "اعتبار موجودی تا", help="ISO همراه منطقه زمانی؛ پس از انقضا فقط استعلام", group="عرضه و صندلی"),
        field("capacity", "تعداد صندلی قابل درخواست", "number", help="خالی یعنی نامعلوم؛ صفر یعنی هیچ صندلی. فقط با منبع و اعتبار معتبر نمایش داده می‌شود.", group="عرضه و صندلی"),
        field("layout", "الگوی صندلی", "layouts", group="عرضه و صندلی"),
        field("seat_states", "وضعیت تمام صندلی‌ها", "repeat", options=[("number", "شماره صندلی", "text"), ("status", "free / reserved / blocked", "text")], help="برای نقشه معتبر وضعیت تک‌تک صندلی‌ها لازم است. نام یا مشخصات مسافران وارد نشود.", group="عرضه و صندلی"),
        field("policy", "قواعد مسافر", "policies", group="قیمت و اقساط"),
        field("currency", "واحد پول", "select", required=True, options=[("IRT", "تومان"), ("USD", "دلار"), ("EUR", "یورو")], default="IRT", group="قیمت و اقساط"),
        field("cash_price", "نرخ نقدی پایه هر صندلی", "number", group="قیمت و اقساط"),
        field("price_source", "مرجع خصوصی قیمت", group="قیمت و اقساط"),
        field("price_until", "اعتبار قیمت تا", help="ISO همراه منطقه زمانی", group="قیمت و اقساط"),
        field("deposit_bps", "درصد پیش‌پرداخت از ۱۰۰۰۰ · حداقل ۳۰٪", "number", default=3000, help="۳۰۰۰ یعنی ۳۰ درصد؛ کمتر از ۳۰۰۰ پذیرفته نمی‌شود. برای تغییر مبلغ پایه ابتدا این درصد را تنظیم کنید.", group="قیمت و اقساط"),
        field("interest_bps", "سود ساده ماهانه از ۱۰۰۰۰", "number", default=600, help="۶۰۰ یعنی ۶ درصد روی مانده پس از پیش‌پرداخت؛ دوره‌های ۳، ۴، ۶ و ۹ ماهه، با پیش‌فرض ۶ ماه. نرخ از همین فیلد قابل تغییر است.", group="قیمت و اقساط"),
        field("extras", "خدمات جانبی اختیاری برای کل گروه", "repeat", options=[("key", "شناسه", "text"), ("label", "عنوان", "text"), ("amount", "مبلغ گروه", "number"), ("financed", "مشمول اقساط yes/no", "text")], group="قیمت و اقساط"),
        field("final_quotes", "مبالغ نهایی مصوب برای گروه و دوره مشخص (اختیاری)", "repeat", options=[("months", "تعداد ماه ۳/۴/۶/۹", "number"), ("cash", "مبلغ نقدی واجد اقساط گروه", "number"), ("travelers", "تعداد نفر", "number"), ("seats", "تعداد صندلی", "number"), ("down", "پیش‌پرداخت مصوب", "number"), ("monthly", "هر قسط مصوب", "number")], help="تطبیق دقیق دوره، مبلغ نقدی، تعداد نفر و صندلی لازم است؛ پیش‌پرداخت حداقل ۳۰ درصد. ردیف‌های قدیمی ۱۲ماهه حفظ می‌شوند ولی در طرح‌های جدید اعمال نمی‌شوند. خالی یعنی فرمول پنل.", group="قیمت و اقساط"),
        field("amenities", "امکانات واقعی (هر خط یک مورد)", "textarea", group="جزئیات و مقررات"),
        *[field(key, label, "textarea", group="جزئیات و مقررات") for key, label in [("baggage", "بار و اضافه‌بار"), ("prohibited", "اقلام ممنوع"), ("attendance", "زمان حضور و مدارک لازم"), ("refund", "استرداد بلیط"), ("change", "تغییر سفر"), ("no_show", "عدم حضور"), ("cancellation", "لغو توسط شرکت"), ("international_terms", "شرایط سفر خارجی"), ("description", "توضیحات تکمیلی")]],
    ]),
    "page-content": ("محتوا و مقصدهای پیشنهادی", [field("scope", "محدوده نمایش", "select", options=[("all", "مشترک داخلی و خارجی"), ("domestic", "داخلی"), ("international", "خارجی")], default="all", help="معرفی اختصاصی هر محدوده بر معرفی مشترک اولویت دارد."), field("section", "جایگاه", "select", required=True, options=[("intro", "معرفی صفحه"), ("destination", "مقصد پیشنهادی"), ("guide", "راهنما"), ("faq", "پرسش و پاسخ")], default="intro"), field("body", "متن", "textarea"), field("city", "شهر مقصد پیشنهادی", "cities"), field("image", "تصویر", "file"), field("alt", "توضیح تصویر")]),
}

"""Rail CMS definitions; Catalog IDs are stable station/vehicle/rule identities."""
from copy import deepcopy
def configure(catalog, f, common, media, content):
    def section(name, fields):
        fields[0]["section"] = name
        return fields
    def item(title, fields):
        return dict(title=title, singular=title, group="سفر با قطار", icon="ticket", fields=deepcopy(fields))
    catalog["train-stations"] = item("ایستگاه‌های قطار", [*common,
        f("city", "شهر", publish_required=True), f("province", "استان ایستگاه"), f("code", "کد رسمی ایستگاه"),
        f("aliases", "نام‌های دیگر برای جست‌وجو"), *media])
    catalog["train-vehicles"] = item("قطارها و واگن‌ها", [*common,
        f("carrier", "شرکت ریلی", "relation", target="airlines", publish_required=True, help="نام و لوگو از شرکت انتخاب‌شده خوانده می‌شود؛ نیازی به بارگذاری لوگو برای هر قطار نیست."),
        f("number", "شماره قطار", publish_required=True),
        f("wagon", "نوع واگن", "select", options=[("compartment", "کوپه‌ای"), ("saloon", "سالنی")]),
        f("beds", "ظرفیت هر کوپه", "number", when={"wagon": ["compartment"]}, publish_required=True),
        f("grade", "درجه یا کلاس خدمات"), f("amenities", "امکانات؛ هر مورد در یک خط", "textarea"), *media])
    catalog["train-policies"] = item("قواعد و طرح مالی قطار", [*common,
        *section("منبع و اعتبار", [f("source", "نشانی منبع رسمی", publish_required=True),
        f("reviewed_on", "تاریخ بررسی", "date", publish_required=True), f("valid_from", "شروع اعتبار برای سفر", "date", publish_required=True),
        f("valid_until", "پایان اعتبار برای سفر", "date", publish_required=True), f("confirmed", "قواعد تأیید شده‌اند", "checkbox", publish_required=True)]),
        *section("مسافران و ظرفیت", [f("infant_months", "مرز پایان نوزادی، ماه (کمتر از این سن)", "number", publish_required=True),
        f("child_months", "مرز پایان کودکی، ماه (کمتر از این سن)", "number", publish_required=True),
        f("companion_years", "حداقل سن همراه کودک و نوزاد، سال", "number", publish_required=True),
        f("max_people", "سقف نفرات سرویس (حداکثر فنی ۲۰)", "number", publish_required=True),
        f("infants_per_companion", "نوزاد بدون جایگاه به ازای همراه؛ صفر یعنی محدودیت تأییدشده‌ای ثبت نشده", "number"),
        f("infant_seat", "نوزاد با جایگاه پشتیبانی می‌شود", "checkbox"),
        f("private_infant_seat", "در کوپه دربست برای نوزاد هم جایگاه لازم است", "checkbox"),
        f("women", "سهمیه بانوان پشتیبانی می‌شود", "checkbox"), f("men", "سهمیه آقایان پشتیبانی می‌شود", "checkbox"),
        f("quota_exception_months", "استثنای جنسیت کودکان زیر این سن، ماه؛ صفر یعنی بدون استثنا", "number"),
        f("body", "شرح قوانین سن، همراهی و سهمیه", "textarea", publish_required=True)]),
        *section("اقساط ۳، ۴، ۶، ۹ و ۱۲ماهه", [f("deposit_bps", "پیش‌پرداخت؛ ۳۰۰۰ یعنی ۳۰ درصد", "number", publish_required=True, default=3000, help="دوره مبنای نمایش در تنظیمات اقساط قطار تعیین می‌شود؛ پیش‌فرض ۶ ماه است."),
        f("interest_bps", "سود ساده ماهانه؛ ۶۰۰ یعنی ۶ درصد", "number", default=600), f("finance_terms", "شرایط مالی", "textarea"),
        f("car_transport_requested", "درخواست آماده‌سازی حمل خودرو", "checkbox", help="تا اتصال موجودی و فرایند مستقل خودرو، گزینه در سایت فعال نمی‌شود.")])])
    catalog["trains"] = item("برنامه حرکت و بلیط قطار", [*common,
        *section("مسیر و زمان", [f("vehicle", "قطار و واگن", "relation", target="train-vehicles", publish_required=True),
        f("origin_station", "ایستگاه مبدأ", "relation", target="train-stations", publish_required=True),
        f("destination_station", "ایستگاه مقصد", "relation", target="train-stations", publish_required=True),
        f("departure", "تاریخ حرکت", "date", publish_required=True), f("time", "ساعت حرکت به وقت ایران", "time", publish_required=True),
        f("arrival_date", "تاریخ رسیدن", "date", publish_required=True), f("arrival", "ساعت رسیدن به وقت ایران", "time", publish_required=True),
        f("stops", "توقف‌ها", "repeat", options=[("station", "ایستگاه", "text"), ("time", "ساعت", "time"), ("description", "توضیح", "text")])]),
        *section("عرضه و ظرفیت", [f("availability", "وضعیت عرضه", "select", options=[("on_request", "نیازمند استعلام"), ("available", "قابل درخواست"), ("sold_out", "تکمیل ظرفیت"), ("closed", "بسته")]),
        f("capacity_known", "ظرفیت جایگاه تأیید شده", "checkbox"), f("capacity", "تعداد جایگاه قابل درخواست", "number"),
        f("quota", "سهمیه", "select", options=[("general", "عمومی"), ("women", "بانوان"), ("men", "آقایان")]),
        f("private_compartment", "امکان درخواست کوپه دربست", "checkbox"), f("whole_compartments", "تعداد کوپه کامل موجود", "number"),
        f("booking_deadline", "آخرین روز درخواست", "date")]),
        *section("تعرفه و اقساط", [f("policy", "نسخه قواعد و طرح مالی", "relation", target="train-policies"),
        f("tariff_confirmed", "تعرفه‌های واردشده تأیید شده‌اند", "checkbox", help="تعرفه کودک و نوزاد فقط هنگام انتخاب همان مسافر لازم است؛ نبود آن‌ها مانع درخواست فقط بزرگسال نیست."), f("price_source", "مرجع خصوصی تعرفه"),
        f("price_valid_until", "پایان اعتبار قیمت", "date"), f("adult_fare", "نقدی بزرگسال، تومان", "number"),
        f("child_fare", "نقدی کودک، تومان", "number"), f("infant_fare", "نوزاد بدون جایگاه، تومان", "number"),
        f("infant_free_confirmed", "رایگان بودن نوزاد بدون جایگاه تأیید شده است", "checkbox", help="فقط برای تعرفه صفرِ تأییدشده فعال کنید؛ صفر یا خالی بدون این تأیید نیازمند استعلام است."),
        f("infant_seat_fare", "نوزاد با جایگاه، تومان", "number"), f("empty_fare_confirmed", "تعرفه جایگاه خالی تأیید شده", "checkbox"),
        f("empty_fare", "نقدی هر جایگاه خالی، تومان", "number"),
        f("extras", "خدمات جانبی اختیاری؛ مبلغ برای کل درخواست در این مسیر", "repeat", options=[("code", "شناسه پایدار", "text"), ("title", "عنوان", "text"), ("amount", "تومان", "number"), ("payment", "installments یا upfront", "text"), ("conditions", "شرایط", "text")])]),
        *section("جزئیات", [f("catering", "پذیرایی", "textarea"), f("luggage", "بار مجاز", "textarea"), f("documents", "مدارک ایرانیان و اتباع داخلی", "textarea"),
        f("station_rules", "حضور در ایستگاه", "textarea"), f("refund_rules", "استرداد", "textarea"), f("change_rules", "تغییر سفر", "textarea"),
        f("body", "توضیحات", "textarea"), f("featured", "نمایش در پیشنهادهای منتخب", "checkbox"), *media, f("sort_order", "ترتیب نمایش", "number")])])
    catalog["train-content"] = item("متن و بخش‌های صفحه قطار", [f("placement", "بخش", "select", options=[("intro", "عنوان آغازین"), ("guide", "راهنما"), ("faq", "پرسش و پاسخ"), ("destinations", "عنوان مسیرها"), ("results", "عنوان نتایج")]), *content])
    for kind in ("train-stations", "train-vehicles", "train-policies", "trains"):
        for field in catalog[kind]["fields"]:
            field["rail_core"] = True
    for field in catalog["trains"]["fields"]:
        if field["key"] in {"whole_compartments", "empty_fare", "empty_fare_confirmed"}:
            field["when"] = {"private_compartment": ["on", "True", "true"]}

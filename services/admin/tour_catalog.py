"""Configurable tour fields: dated, per-person complete-stay/round-trip prices."""
from copy import deepcopy


def configure(catalog, f):
    # Base identity/media fields are shared with other catalogue kinds.
    catalog["tours"]["fields"] = deepcopy(catalog["tours"]["fields"])
    catalog["tours"]["fields"] += [
        f("show_card_summary", "نمایش خلاصه در کارت فهرست تورها", "checkbox", inline_help=True,
          help="متن خلاصه پایین همین گزینه است. با خاموش‌بودن، فقط در کارت نتایج پنهان می‌شود؛ توضیحات تور و کارت منتخب حفظ می‌شوند."),
        f("tour_rating", "امتیاز تور", "select", options=[("", "بدون امتیاز"), *[(str(n), "★"*n+f" · {n} ستاره") for n in range(1,6)]],
          help="امتیاز خود تور است و با درجه هتل تفاوت دارد."),
        f("flight_currency", "ارز هزینه جداگانه پرواز", "select", options=[("IRT", "تومان"), ("EUR", "یورو"), ("USD", "دلار")],
          when={"transport":["flight", "mixed"]}, inline_help=True,
          help="برای تور داخلی و خارجی قابل انتخاب است. ارز پروازهای فایل Excel از همان مبلغ داخل فایل خوانده می‌شود."),
    ]
    for field in catalog["tours"]["fields"]:
        if field["key"] == "summary":
            field.update(label="خلاصه تور و متن کارت منتخب", type="textarea", inline_help=True,
                         help="متن کارت منتخب و معرفی کوتاه تور. نمایش همین متن در کارت فهرست تورها با گزینه بالا کنترل می‌شود.")
        if field["key"] == "title":
            field.update(label="عنوان تور؛ تیتر کارت‌ها", inline_help=True,
                         help="عنوان کارت منتخب و تیتر کارت فهرست از همین فیلد خوانده می‌شود.")
    for field in catalog["tours"]["fields"]:
        if field["key"] == "itinerary":
            field["row_relations"] = {"stay_destination": "destinations"}
            field["options"] += [("stay_destination", "مقصد اقامت ترکیبی", "select"), ("nights", "تعداد شب اقامت در این مقصد", "number")]
            field["help"] = "برای تور ترکیبی، مقصد و شب هر اقامت را به ترتیب هتل‌های فایل مشخص کنید. برای رویدادها و مسیرهای بدون اقامت، این دو فیلد خالی بماند."
        if field["key"] == "departures":
            field["row_relations"] = {"carrier_id": "airlines", "return_carrier_id": "airlines"}
            field["options"] += [("carrier_id", "شرکت رفت این نوبت؛ خالی یعنی شرکت اصلی تور", "select"),
                                 ("return_carrier_id", "شرکت برگشت؛ خالی یعنی شرکت رفت", "select"),
                                 ("travel_class", "کلاس سفر", "text"), ("luggage", "بار مجاز (کیلوگرم)", "number")]
            for key in ("carrier_id", "return_carrier_id", "travel_class", "luggage"):
                field.setdefault("column_rules", {})[key] = {"price_mode": ["dated"]}
    active = {"price_mode": ["configurable"]}
    for field in catalog["tours"]["fields"]:
        if field["key"] == "price_mode":
            field["options"].append(("configurable", "انتخاب تاریخ، رفت‌وبرگشت و هتل با اقساط انتخابی"))
            field["options"].append(("dated", "قیمت‌گذاری هتل و پرواز از Excel؛ فروش نقدی و اقساطی"))
            field["help"] = "طرح دستی قبلی ۱۲ماهه حفظ می‌شود. در حالت انتخابی، نرخ کامل اقامت و رفت‌وبرگشت هر نفر را برای هر تاریخ ثبت کنید."
        if field["key"] in {"price_basis", "price_valid_until", "price_source"}:
            field["when"] = {"price_mode": ["installments", "configurable"]}
        if field["key"] == "price":
            field["label"] = "جمع کل پیشنهاد پایه"
            field["help"] = "طرح دستی: جمع ۱۲ماهه. طرح انتخابی: کمترین پیشنهاد معتبر ۱۲ماهه از تاریخ، حمل‌ونقل و هتل قابل انتخاب محاسبه می‌شود."
    catalog["tours"]["fields"] += [
        f("deposit_percent", "درصد پیش‌پرداخت تور", "number", default=30, when=active,
          help="بین ۱ تا ۹۹؛ درصد از جمع نقدی پکیج انتخاب‌شده."),
        f("monthly_interest_percent", "درصد سود ساده ماهانه تور", "number", default=6, when=active,
          help="صفر تا ۱۰۰؛ مانند پرواز، سود بر مانده اولیه پس از پیش‌پرداخت محاسبه می‌شود."),
        f("default_months", "دوره پیش‌فرض تور", "select", options=[("12", "۱۲ ماه"), ("3", "۳ ماه"), ("4", "۴ ماه"), ("6", "۶ ماه"), ("9", "۹ ماه")], when=active),
        f("service_amount", "سایر خدمات پکیج برای هر نفر", "number", when=active,
          help="همان ارز تور؛ جدا از هزینه کامل هتل، رفت‌وبرگشت و ویزا. صفر یعنی هزینه جدا ندارد."),
        f("visa_mode", "وضعیت هزینه ویزا", "select", options=[("inquiry", "نیازمند استعلام؛ بدون جمع قیمت"), ("not_required", "بدون نیاز به ویزا"), ("included", "در خدمات پکیج لحاظ شده"), ("separate", "هزینه جدا در جمع پکیج")], when={**active, "scope": ["international"]}),
        f("visa_amount", "هزینه ویزای هر نفر", "number", when={**active, "scope": ["international"]},
          help="فقط در حالت هزینه جدا؛ همان دلار یا یوروی تور. در سایر حالت‌ها صفر باشد."),
        f("transport_options", "گزینه‌های رفت‌وبرگشت هر نوبت", "repeat", when=active,
          help="هر ردیف یک رفت‌وبرگشت کامل برای یک تاریخ است. شناسه یکتا، نوبت، شرکت، نوع وسیله و مبلغ هر نفر لازم است. ظرفیت صفر یعنی نامعلوم و نیازمند استعلام.",
          row_relations={"carrier_id": "airlines", "return_carrier_id": "airlines"},
          options=[("external_id", "شناسه یکتای گزینه", "text"), ("departure_id", "نوبت حرکت", "tour-departure"),
                   ("transport", "نوع رفت‌وبرگشت", "transport"), ("title", "عنوان گزینه", "text"),
                   ("carrier_id", "شرکت رفت", "select"), ("return_carrier_id", "شرکت برگشت؛ خالی یعنی شرکت رفت", "select"),
                   ("outbound_number", "شماره پرواز / سرویس رفت", "text"), ("outbound_time", "ساعت حرکت رفت", "time"),
                   ("outbound_arrival_time", "ساعت رسیدن رفت", "time"), ("return_number", "شماره پرواز / سرویس برگشت", "text"),
                   ("return_time", "ساعت حرکت برگشت", "time"), ("return_arrival_time", "ساعت رسیدن برگشت", "time"),
                   ("amount", "مبلغ کامل رفت‌وبرگشت هر نفر", "number"), ("availability", "وضعیت عرضه", "availability"), ("capacity", "ظرفیت مسافر", "number")]),
        f("hotel_options", "نرخ اقامت در هر نوبت", "repeat", when=active,
          help="هتل را ابتدا در هتل‌های قابل انتخاب تور تیک بزنید. مبلغ، کل اقامت هر نفر است نه نرخ یک شب. گزینه حمل‌ونقل خالی یعنی همه گزینه‌های همان نوبت؛ برای ترکیب خاص آن را انتخاب کنید.",
          row_relations={"hotel_id": "hotels"},
          options=[("external_id", "شناسه یکتای نرخ", "text"), ("departure_id", "نوبت حرکت", "tour-departure"),
                   ("transport_id", "محدود به گزینه رفت‌وبرگشت", "tour-transport"), ("hotel_id", "هتل", "select"),
                   ("room", "نوع اتاق / مبنای نرخ", "text"), ("board", "خدمات؛ BB / HB / ALL", "text"),
                   ("nights", "تعداد شب", "number"), ("amount", "مبلغ کل اقامت هر نفر", "number"),
                   ("availability", "وضعیت عرضه", "availability"), ("capacity", "ظرفیت مسافر", "number")]),
    ]
    for field in catalog["tours"]["fields"]:
        if field["key"] in {"deposit_percent", "monthly_interest_percent", "default_months"}:
            field["when"] = {"price_mode": ["configurable", "dated"]}
    catalog["tours"]["fields"].append(f("dated_rates", "قیمت تاریخ‌دار هر نفر برای تمام شب‌های تور", "repeat",
        when={"price_mode": ["dated"]}, row_relations={"hotel_id": "hotels"},
        help="خالی یعنی نرخ اعلام نشده؛ صفر یعنی رایگان. بدون علامت: تومان؛ نمونه: €850 یا 32000000 IRT. پرواز به دبل، سینگل و کودک با تخت اضافه می‌شود؛ EXTRA و کودک بدون تخت فقط اگر ارزی باشند پرواز می‌گیرند. نوزاد قیمت نهایی است.",
        options=[("external_id", "شناسه یکتا", "text"), ("departure_id", "نوبت حرکت", "tour-departure"),
                 ("hotel_id", "هتل", "select"), ("location", "منطقه", "text"), ("room", "نوع اتاق", "text"),
                 ("board", "خدمات؛ RO / BB / HB / FB / ALL / UALL", "text"),
                 ("double", "دوتخته؛ هر نفر", "money"), ("single", "یک‌تخته؛ هر نفر", "money"),
                 ("child_bed", "کودک با تخت", "money"), ("child_no_bed", "کودک بدون تخت؛ تومان نهایی", "money"),
                 ("infant", "نوزاد؛ نهایی", "money"), ("extra", "تخت اضافه؛ تومان نهایی", "money"),
                 ("flight_adult", "پرواز بزرگسال", "money"), ("flight_child", "پرواز کودک؛ خالی یعنی پرواز بزرگسال", "money"),
                 ("flight_extra", "پرواز تخت اضافه؛ خالی یعنی پرواز بزرگسال", "money")]))

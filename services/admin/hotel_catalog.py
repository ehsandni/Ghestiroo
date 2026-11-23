"""Hotel-only form additions; legacy tour rates retain their original meaning."""
from copy import deepcopy

def configure(catalog, f):
    # Common field dictionaries are shared with other catalogs.
    catalog["hotels"]["fields"] = deepcopy(catalog["hotels"]["fields"])
    # The hotel identity contract is shared by manual entry and Excel.
    for field in catalog["hotels"]["fields"]:
        field["required"] = field["key"] in {"external_id", "title", "status"}
        field["publish_required"] = False
        if field["key"] == "external_id":
            field.update(label="شناسه هتل", help="شناسه یکتا برای همگام‌سازی؛ ترجیحاً انگلیسی و بدون فاصله. اتصال قیمت تور با نام هتل انجام می‌شود.")
        elif field["key"] == "title": field["label"] = "نام هتل"
        elif field["key"] in {"destination", "city"}:
            field["help"] = "پیشنهادی؛ ثبت هتل بدون این مقدار نیز مجاز است."
        elif field["key"] == "service":
            field["help"] = "اختیاری؛ RO / BB / HB / FB / ALL / UALL"
    catalog["hotels"]["fields"] += [
        f("chain_name", "زنجیره هتل"),
        f("website", "وب‌سایت هتل"),
        f("avina_room_types", "انواع اتاق در آوینا"),
        f("avina_meal_services", "خدمات پذیرایی در آوینا"),
        f("summary", "معرفی کوتاه هتل"),
        f("service_grade", "درجه خدمات؛ اقتصادی، استاندارد، لوکس یا متن دلخواه"),
        f("deposit_percent", "درصد پیش‌پرداخت اقامت", "number", default=30,
          help="بین ۱ تا ۹۹؛ پیش‌فرض ۳۰ درصد قیمت نقدی اقامت."),
        f("monthly_interest_percent", "درصد سود ساده ماهانه اقامت", "number", default=6,
          help="بین صفر تا ۱۰۰؛ مانند پرواز، روی مانده اولیه. پیش‌فرض ۶ درصد."),
        f("price_source", "مرجع قیمت اتاق‌ها (خصوصی)", help="برای انتشار اتاق قیمت‌دار الزامی است؛ در سایت نمایش داده نمی‌شود."),
        f("room_offers", "اتاق‌های قابل رزرو در صفحه هتل", "repeat", help="هر ردیف یک نوع اتاق و شرایط مستقل است. مبلغ برای کل اتاق در هر شب و تمام مهمانان تا ظرفیت اتاق است. نرخ‌های قدیمی تور مستقل می‌مانند. پایان بازه، آخرین روز خروج است.", options=[
            ("external_id", "شناسه یکتای اتاق / طرح", "text"),
            ("room", "نام اتاق", "text"), ("board", "وعده‌ها و خدمات", "text"),
            ("occupancy", "حداکثر مهمان در هر اتاق", "number"),
            ("rooms_available", "تعداد اتاق قابل درخواست", "number"),
            ("starts", "اولین روز ورود", "date"), ("ends", "آخرین روز خروج", "date"),
            ("nightly_price", "قیمت نقدی هر اتاق / شب", "number"),
            ("currency", "واحد پول", "currency"),
            ("valid_until", "اعتبار قیمت تا", "date"),
            ("availability", "وضعیت عرضه", "availability"),
            ("bed", "چیدمان تخت", "text"), ("area", "مساحت (متر مربع)", "number"),
            ("amenities", "امکانات اتاق", "text"), ("conditions", "شرایط اقامت", "text"),
            ("refund_rules", "شرایط لغو این اتاق", "text"),
        ]),
        f("sort_order", "ترتیب نمایش هتل", "number"),
    ]
    catalog["hotel-content"]["fields"] = [
        f("placement", "بخش صفحه", "select", options=[("intro", "عنوان و معرفی"), ("guide", "راهنمای اقامت"), ("faq", "پرسش و پاسخ")]),
        f("scope", "نمایش برای", "select", options=[("", "داخلی و خارجی"), ("domestic", "داخلی"), ("international", "خارجی")]),
        *catalog["hotel-content"]["fields"],
    ]

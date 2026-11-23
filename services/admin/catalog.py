"""Form definitions are also the validation and spreadsheet contract."""
def f(key, label, kind="text", required=False, options=None, target=None, **rules):
    return dict(key=key, label=label, type=kind, required=required, options=options, target=target, **rules)

STATUS = [("draft", "پیش‌نویس"), ("published", "انتشار"), ("archived", "بایگانی")]
CURRENCIES = [("IRT", "تومان"), ("USD", "دلار آمریکا"), ("EUR", "یورو"), ("TRY", "لیر ترکیه")]
common = [f("title", "عنوان", required=True), f("external_id", "شناسهٔ همگام‌سازی"), f("status", "وضعیت", "select", options=STATUS)]
price = [f("price", "قیمت پایه", "number"), f("currency", "واحد پول", "select", options=CURRENCIES)]
media = [f("image", "تصویر اصلی", "file"), f("alt", "متن جایگزین تصویر"), f("gallery", "گالری تصاویر", "files")]
content = [f("title", "تیتر یا عنوان بخش", required=True), f("summary", "توضیح کوتاه زیر عنوان"), f("body", "متن کامل بخش", "textarea"), *media, f("sort_order", "ترتیب نمایش", "number"), f("status", "وضعیت", "select", options=STATUS)]
CATALOG = {
 "countries": dict(title="کشورها و پرچم‌ها", singular="کشور", group="اطلاعات سفر", icon="globe", fields=[f("title","نام کشور",required=True),f("flag","کد دوحرفی کشور؛ مانند TR"),*media,f("sort_order","ترتیب نمایش","number"),common[-1]]),
 "travel-regions": dict(title="استان‌ها و کشورهای صفحات سفر", singular="محدوده سفر", group="اطلاعات سفر", icon="globe", fields=[*common,f("scope","نوع محدوده","select",options=[("domestic","استان ایران"),("international","کشور خارجی")],publish_required=True),f("cities","شهرهای این محدوده؛ هر شهر در یک خط","textarea",publish_required=True),f("summary","معرفی کوتاه روی کارت"),f("body","راهنمای مقصد در صفحه نتایج","textarea"),*media,f("sort_order","ترتیب نمایش","number")]),
 "airlines": dict(title="شرکت‌های حمل‌ونقل", singular="شرکت حمل‌ونقل", group="اطلاعات سفر", icon="plane", fields=[*common, f("transport","نوع شرکت","select",options=[("flight","هواپیما"),("train","قطار"),("bus","اتوبوس")]), f("image","لوگوی شرکت","file",help="یک بار بارگذاری کنید؛ نام و لوگوی این شرکت در تمام بلیط‌های مرتبط نمایش داده می‌شود."), *media[1:]]),
 "destinations": dict(title="مقصدها",singular="مقصد",group="اطلاعات سفر",icon="pin",fields=[*common,f("country","کشور","relation",target="countries"),f("province","استان؛ برای شهرهای ایران"),f("airport","کد فرودگاه مقصد"),f("summary","خلاصه"),f("body","توضیحات کامل مقصد","textarea"),f("featured","نمایش در شهرهای محبوب","checkbox"),f("sort_order","ترتیب نمایش","number"),*media]),
 "hotels": dict(title="هتل‌ها",singular="هتل",group="خدمات سفر",icon="hotel",fields=[*common,f("destination","مقصد","relation",target="destinations"),f("city","شهر"),f("district","منطقه"),f("address","آدرس کامل"),f("stars","تعداد ستاره","number"),f("latitude","عرض جغرافیایی"),f("longitude","طول جغرافیایی"),f("service","خدمات پیش‌فرض؛ BB / ALL / UALL"),f("room","نوع اتاق پیش‌فرض"),*price,f("child_bed","قیمت کودک با تخت","number"),f("child_no_bed","قیمت کودک بدون تخت","number"),f("infant","قیمت نوزاد","number"),f("rates","بازه‌های زمانی قیمت","repeat",options=[("starts","شروع بازه","date"),("ends","پایان بازه","date"),("amount","مبلغ","number"),("currency","ارز؛ IRT / USD / EUR","text")]),f("body","توضیحات هتل","textarea"),f("rules","قوانین عمومی هتل","textarea"),f("refund_rules","قوانین لغو و استرداد","textarea"),f("amenities","امکانات؛ هر مورد یک خط","textarea"),f("internal_note","یادداشت داخلی مدیر","textarea"),*media,f("featured","نمایش در پرفروش‌ترین هتل‌ها","checkbox")]),
 "tours": dict(title="تورها",singular="تور",group="خدمات سفر",icon="plane",fields=[*common,f("summary","خلاصه تور"),f("body","معرفی و توضیحات کلی","textarea"),f("documents","مدارک لازم","textarea"),f("services","خدمات تور","textarea"),f("installment_terms","شرایط اقساط","textarea"),f("refund_rules","قوانین استرداد","textarea"),f("destination","مقصد","relation",target="destinations"),f("origin","مبدأ"),f("origin_airport","کد فرودگاه مبدأ"),f("duration","مدت سفر به روز","number"),f("scope","محدوده","select",options=[("international","خارجی"),("domestic","داخلی")]),f("airline","ایرلاین","relation",target="airlines"),f("flight_included","بلیط در پکیج محاسبه شده","checkbox"),f("transfer","ترانسفر فرودگاهی دارد","checkbox"),*price,f("flight_price","هزینه جداگانه پرواز","number"),f("departures","نوبت‌های برگزاری تور","repeat",options=[("external_id","شناسه نوبت","text"),("departure","تاریخ رفت","date"),("return_date","تاریخ برگشت","date"),("capacity","ظرفیت","number"),("flight_number","شماره پرواز","text"),("departure_time","ساعت حرکت","time")]),f("itinerary","برنامه سفر و رویدادها","repeat",options=[("title","عنوان مرحله","text"),("city","شهر / محل","text"),("days","مدت اقامت","number"),("time","ساعت","time"),("body","توضیحات","text")]),f("hotels","هتل‌های قابل انتخاب","multirelation",target="hotels"),f("packages","پکیج‌های ترکیبی هتل","repeat",options=[("title","نام پکیج","text"),("hotels","شناسه هتل‌ها با کاما","text"),("nights","تعداد شب","number"),("price","مبلغ پکیج","number")]),f("internal_note","یادداشت داخلی مدیر","textarea"),*media,f("featured","نمایش در پیشنهادهای ویژه","checkbox")]),
 "tickets": dict(title="بلیط هواپیما، قطار و اتوبوس",singular="بلیط",group="خدمات سفر",icon="ticket",fields=[*common,f("transport","نوع بلیط","select",options=[("flight","هواپیما"),("train","قطار"),("bus","اتوبوس")]),f("airline","شرکت حمل‌ونقل","relation",target="airlines"),f("origin","مبدأ",required=True),f("destination_text","مقصد",required=True),f("origin_airport","کد فرودگاه / پایانه مبدأ"),f("destination_airport","کد فرودگاه / پایانه مقصد"),f("departure","تاریخ حرکت","date"),f("time","ساعت حرکت","time"),f("arrival","ساعت رسیدن","time"),f("vehicle","مدل هواپیما / نوع قطار یا اتوبوس"),f("class","کلاس سفر"),f("luggage","بار مجاز به کیلوگرم","number"),f("capacity","ظرفیت","number"),*price,f("refund_rules","قوانین استرداد","textarea"),f("featured","نمایش در پرفروش‌ها","checkbox")]),
 "visas": dict(title="ویزا", singular="اطلاعات ویزا", group="خدمات سفر", icon="document", fields=[
     *common, f("code", "کد ویزا"), f("english_name", "عنوان انگلیسی"),
     f("country", "کشور", "relation", target="countries"),
     f("visa_type", "دسته‌بندی ویزا", "select", options=[("tourist", "توریستی"), ("business", "تجاری"), ("other", "سایر")]),
     f("visa_type_label", "عنوان نوع ویزا"),
     f("reference_validity_mode", "مبنای اعتبار مرجع", "select", options=[("DAYS", "تعداد روز"), ("PASSPORT_EXPIRY", "تاریخ انقضای گذرنامه")]),
     f("reference_validity_days", "مدت اعتبار مرجع (روز)", "number"),
     f("processing", "زمان تقریبی پردازش"), *price, f("sort_order", "ترتیب نمایش", "number"),
     f("body", "توضیحات و شرایط ویزا", "textarea"), f("documents", "مدارک لازم؛ هر مورد در یک خط", "textarea"), *media,
 ]),
 "banners": dict(title="بنر صفحه اصلی",singular="بنر",group="مدیریت محتوا",icon="image",fields=[*common,f("summary","متن کوتاه روی بنر"),f("placement","محل نمایش","select",options=[("hero","بنر اصلی"),("offers","پیشنهاد ویژه"),("smart","پیشنهاد هوشمند")]),f("destination","شهر مقصد","relation",target="destinations"),f("tour","تور مقصد","relation",target="tours"),f("link","لینک دلخواه"),f("sort_order","ترتیب نمایش","number"),*media]),
 "suppliers": dict(title="تأمین‌کنندگان",singular="تأمین‌کننده",group="اطلاعات سفر",icon="users",fields=[*common,f("contact","نام مسئول"),f("phone","شماره تماس"),f("email","ایمیل","email"),f("body","شرایط همکاری و تسویه","textarea"),f("link","نشانی وب‌سایت")]),
 "links": dict(title="منوها و لینک‌های سایت",singular="لینک",group="مدیریت محتوا",icon="link",fields=[*common,f("link","نشانی مقصد",required=True),f("placement","جایگاه","select",options=[("header","هدر"),("footer","فوتر"),("service","صفحه خدمت")]),f("sort_order","ترتیب نمایش","number")]),
}
for key, title in [("tour-content","متن صفحه تورها"),("flight-content","متن صفحه هواپیما"),("train-content","متن صفحه قطار"),("bus-content","متن صفحه اتوبوس"),("hotel-content","متن صفحه هتل"),("about","درباره ما"),("articles","مجله گردشگری"),("guide","راهنمای سفر"),("faq","پرسش‌های متداول"),("terms","قوانین و حریم خصوصی")]:
    CATALOG[key] = dict(title=title,singular="بخش محتوایی",group="مدیریت محتوا",icon="document",fields=content)

AVAILABILITY = [("available","قابل درخواست"),("on_request","نیازمند استعلام"),("sold_out","تکمیل ظرفیت"),("closed","بسته")]
# The same columns drive forms and Excel import/export.
for field in CATALOG["hotels"]["fields"]:
    if field["key"]=="rates":
        field["options"]=[("external_id","شناسه نرخ","text"),("starts","شروع بازه","date"),("ends","پایان بازه","date"),("room","نوع اتاق","text"),("board","خدمات؛ BB / ALL / UALL","text"),("amount","مبلغ بزرگسال / دوتخته","number"),("single","یک‌تخته","number"),("extra","تخت اضافه","number"),("child_bed","کودک با تخت","number"),("child_no_bed","کودک بدون تخت","number"),("infant","نوزاد","number"),("currency","واحد پول","currency"),("availability","وضعیت ظرفیت","availability")]
for field in CATALOG["tours"]["fields"]:
    if field["key"]=="departures":
        field["options"] += [("availability","وضعیت ظرفیت","availability"),("booking_deadline","آخرین مهلت درخواست","date"),("price_set_id","شناسه مجموعه قیمت","text"),("arrival_time","ساعت رسیدن رفت","time"),("return_flight_number","شماره پرواز برگشت","text"),("return_departure_time","ساعت حرکت برگشت","time"),("return_arrival_time","ساعت رسیدن برگشت","time")]
    if field["key"]=="itinerary":
        field["options"] += [("duration_minutes","مدت مسیر به دقیقه","number"),("transport_class","کلاس حمل‌ونقل","text"),("luggage","بار مجاز به کیلوگرم","number")]

# Conditional fields share one contract between HTML, validation and spreadsheets.
SCOPED_KINDS = {"tours", "hotels", "tickets"}
SCOPES = {"domestic": "داخلی", "international": "خارجی"}
TRANSPORTS = [("flight", "هواپیما"), ("train", "قطار"), ("bus", "اتوبوس")]
DOMESTIC = {"scope": ["domestic"]}
INTERNATIONAL = {"scope": ["international"]}
FLIGHT = {"transport": ["flight"]}
TRAIN = {"transport": ["train"]}
BUS = {"transport": ["bus"]}

def matches(conditions, values):
    return all(str(values.get(key, "")) in choices for key, choices in (conditions or {}).items())

def field_active(field, values):
    return matches(field.get("when"), values)

def field_required(field, values):
    return field_active(field, values) and (field["required"] or bool(field.get("publish_required") and values.get("status")=="published") or bool(field.get("required_when") and matches(field["required_when"], values)))

def defaults(kind, values=None):
    # No inferred scope for old records: the operator must classify them explicitly.
    return {**{field["key"]:field["default"] for field in CATALOG[kind]["fields"] if "default" in field}, **{field["key"]:field["options"][0][0] for field in CATALOG[kind]["fields"] if field["type"]=="select"}, **(values or {})}

def scope_label(value):
    return SCOPES.get(value, "محدوده تعیین نشده")

def classification_fields():
    return [f("scope", "محدوده خدمت", "select", options=[("", "داخلی یا خارجی را انتخاب کنید…"), *SCOPES.items()], publish_required=True)]

def international_fields():
    return [
        f("latin_title", "نام لاتین خدمت", when=INTERNATIONAL),
        f("passport_notes", "شرایط گذرنامه و مدارک مسافر", "textarea", when=INTERNATIONAL,
          help="شرایط تأمین‌کننده و مقصد، از جمله اعتبار لازم گذرنامه را ثبت کنید."),
        f("entry_requirements", "شرایط ویزا، ورود و ترانزیت", "textarea", when=INTERNATIONAL,
          help="شرایط را متناسب با ملیت مسافر و مسیر ثبت کنید؛ ویزا برای همه مقصدها یکسان نیست."),
    ]

# Keep existing rate/room data for both scopes; domestic hotels also have child rates.
hotel_fields=CATALOG["hotels"]["fields"]
CATALOG["hotels"]["fields"]=[*classification_fields(), *hotel_fields[:3],
    f("country", "کشور هتل", "relation", target="countries", when=INTERNATIONAL, publish_required=True),
    f("province", "استان", when=DOMESTIC), *hotel_fields[3:],
    f("check_in", "ساعت تحویل اتاق", "time"), f("check_out", "ساعت تخلیه اتاق", "time"),
    f("reception_documents", "مدارک مورد نیاز پذیرش", "textarea", when=DOMESTIC),
    *international_fields(), f("local_charges", "مالیات و هزینه‌های محلی خارج از قیمت", "textarea", when=INTERNATIONAL)]
for field in CATALOG["hotels"]["fields"]:
    if field["key"] in {"city", "address"}: field["publish_required"]=True

tour_fields=[field for field in CATALOG["tours"]["fields"] if field["key"]!="scope"]
CATALOG["tours"]["fields"]=[*classification_fields(),
    f("transport", "شیوه سفر تور", "select", options=[*TRANSPORTS, ("own", "بدون حمل‌ونقل / وسیله شخصی"), ("mixed", "ترکیبی")]),
    *tour_fields[:3], f("country", "کشور اصلی مقصد", "relation", target="countries", when=INTERNATIONAL, publish_required=True),
    f("province", "استان مقصد", when=DOMESTIC), *tour_fields[3:], *international_fields()]
for field in CATALOG["tours"]["fields"]:
    if field["key"] in {"origin", "destination", "duration"}: field["publish_required"]=True
    if field["key"] in {"origin_airport", "flight_included", "flight_price", "transfer"}:
        field["when"]={"transport":["flight", "mixed"]}
    if field["key"]=="airline":
        field["label"]="شرکت حمل‌ونقل اصلی"; field["when"]={"transport":["flight", "train", "bus", "mixed"]}
    if field["key"]=="departures":
        field["column_rules"]={key:{"transport":["flight", "mixed"]} for key in ["flight_number", "return_flight_number"]}
        field["options"] += [("service_number", "شماره قطار / سرویس اتوبوس", "text")]
        field["column_rules"]["service_number"]={"transport":["train", "bus", "mixed"]}

CATALOG["tickets"]["fields"]=[*classification_fields(),
    f("transport", "نوع بلیط", "select", options=TRANSPORTS), *common,
    f("airline", "شرکت حمل‌ونقل", "relation", target="airlines"),
    f("origin", "شهر مبدأ", required=True), f("destination_text", "شهر مقصد", required=True),
    f("origin_country", "کشور مبدأ", "relation", target="countries", when=INTERNATIONAL, publish_required=True),
    f("destination_country", "کشور مقصد", "relation", target="countries", when=INTERNATIONAL, publish_required=True),
    f("destination_province", "استان مقصد پرواز", when={"scope": ["domestic"], "transport": ["flight"]}),
    f("departure", "تاریخ حرکت", "date", publish_required=True), f("time", "ساعت حرکت (محلی مبدأ)", "time", publish_required=True),
    f("arrival_date", "تاریخ رسیدن", "date"), f("arrival", "ساعت رسیدن (محلی مقصد)", "time"),
    f("origin_timezone", "منطقه زمانی مبدأ؛ مانند Asia/Tehran", when=INTERNATIONAL),
    f("destination_timezone", "منطقه زمانی مقصد؛ مانند Europe/Istanbul", when=INTERNATIONAL),
    f("origin_airport", "کد فرودگاه مبدأ (سه حرف)", when=FLIGHT, publish_required=True),
    f("destination_airport", "کد فرودگاه مقصد (سه حرف)", when=FLIGHT, publish_required=True),
    f("flight_number", "شماره پرواز", when=FLIGHT),
    f("vehicle", "مدل هواپیما", when=FLIGHT), f("class", "کلاس پرواز", when=FLIGHT),
    f("origin_station", "ایستگاه مبدأ", when=TRAIN, publish_required=True),
    f("destination_station", "ایستگاه مقصد", when=TRAIN, publish_required=True),
    f("train_number", "شماره قطار", when=TRAIN), f("train_type", "نوع قطار", when=TRAIN),
    f("compartment", "نوع واگن / کوپه", "select", options=[("", "انتخاب کنید…"), ("seat", "سالنی / صندلی"), ("4", "کوپه چهار نفره"), ("6", "کوپه شش نفره"), ("sleeper", "خواب‌دار / سایر")], when=TRAIN),
    f("private_compartment", "امکان رزرو کوپه دربست", "checkbox", when=TRAIN),
    f("origin_terminal", "پایانه مبدأ", when=BUS, publish_required=True),
    f("destination_terminal", "پایانه مقصد", when=BUS, publish_required=True),
    f("bus_type", "نوع اتوبوس؛ معمولی / VIP", when=BUS), f("bus_seats", "تعداد صندلی اتوبوس", "number", when=BUS),
    f("service_number", "شماره سرویس اتوبوس", when=BUS),
    f("border_crossing", "مرز عبوری", when={"scope":["international"], "transport":["train", "bus"]}),
    f("luggage", "بار مجاز به کیلوگرم", "number"), f("capacity", "ظرفیت قابل فروش", "number", help="برای پرواز: تعداد صندلی بزرگسال و کودک؛ نوزادِ بدون صندلی از این ظرفیت کم نمی‌کند."),
    *price, f("refund_rules", "قوانین استرداد", "textarea"), *international_fields(),
    f("featured", "نمایش در پرفروش‌ها", "checkbox")]

# Tour listing and its editorial sections use the existing versioned CMS records.
TOUR_PAYMENT = {"price_mode": ["installments"]}
CATALOG["tours"]["fields"] += [
    f("nights", "تعداد شب اقامت تور", "number", max=90, required_when={"price_mode":["dated"],"status":["published"]}, inline_help=True,
      help="مبنای تاریخ برگشت نوبت‌های جدید Excel."),
    f("hotel_stars", "درجه هتل در پیشنهاد پایه", "select", options=[("", "تعیین نشده"), *[(str(n), f"{n} ستاره") for n in range(1, 6)]]),
    f("board", "خدمات هتل در پیشنهاد پایه", "select", options=[("", "تعیین نشده"), ("RO", "بدون وعده غذایی"), ("BB", "صبحانه"), ("HB", "صبحانه و یک وعده"), ("FB", "سه وعده"), ("ALL", "ALL"), ("UALL", "UALL")]),
    f("direct_flight", "پرواز مستقیم", "checkbox", when={"transport": ["flight", "mixed"]}),
    f("price_mode", "نمایش قیمت تور", "select", options=[("inquiry", "استعلام قیمت"), ("installments", "پیش‌پرداخت + ۱۲ قسط مشخص")],
      help="مبالغ برای هر نفر در پیشنهاد پایه هستند. مبلغ کل، جمع پیش‌پرداخت و ۱۲ قسط است؛ تبدیل ارز انجام نمی‌شود."),
    f("down_payment", "پیش‌پرداخت هر نفر", "number", when=TOUR_PAYMENT, publish_required=True),
    f("monthly_payment", "مبلغ هر یک از ۱۲ قسط", "number", when=TOUR_PAYMENT, publish_required=True),
    f("price_basis", "مبنای قیمت؛ مانند هر نفر در اتاق دوتخته", when=TOUR_PAYMENT, publish_required=True),
    f("price_valid_until", "اعتبار قیمت تا", "date", when=TOUR_PAYMENT, publish_required=True),
    f("price_source", "مرجع قیمت / کد پیشنهاد تأمین‌کننده (داخلی)", when=TOUR_PAYMENT, publish_required=True),
    f("sort_order", "ترتیب نمایش در فهرست تورها", "number"),
]
for field in CATALOG["tours"]["fields"]:
    if field["key"] == "price":
        field.update(label="جمع کل پیشنهاد ۱۲ماهه", help="در حالت اقساط، هنگام ذخیره از پیش‌پرداخت + ۱۲ × قسط محاسبه می‌شود.")
    if field["key"] == "currency":
        field.update(options=[("IRT", "تومان؛ تور داخلی"), ("USD", "دلار آمریکا؛ تور خارجی"), ("EUR", "یورو؛ تور خارجی")],
                     help="تور داخلی: تومان. پیشنهاد اقساطی تور خارجی: دلار یا یورو.")
    if field["key"] == "featured": field["label"] = "نمایش در پیشنهادهای منتخب"

CATALOG["tour-content"]["fields"] = [
    f("scope", "نمایش در", "select", options=[("all", "هر دو محدوده"), *SCOPES.items()]),
    f("section", "نوع بخش", "select", options=[("article", "متن راهنما"), ("hero", "عنوان و تصویر آغاز صفحه"), ("benefits", "نکته‌ها و مزیت‌ها"), ("faq", "پرسش‌های متداول"), ("cta", "دعوت به مشاوره")]),
    *content,
    f("eyebrow", "عنوان کوچک بالای تیتر"),
    f("entries", "نکته‌ها یا پرسش و پاسخ‌ها", "repeat", options=[("title", "عنوان / پرسش", "text"), ("body", "توضیح / پاسخ", "text")], when={"section": ["benefits", "faq"]}),
    f("link", "لینک دکمه", when={"section": ["cta"]}, help="نشانی داخلی سایت؛ مانند /contact"),
    f("link_label", "متن دکمه", when={"section": ["cta"]}),
    f("search_title", "عنوان جست‌وجو", when={"section": ["hero"]}),
    f("results_title", "عنوان فهرست تورها", when={"section": ["hero"]}),
    f("empty_title", "عنوان نتیجه خالی", when={"section": ["hero"]}),
    f("empty_body", "توضیح نتیجه خالی", "textarea", when={"section": ["hero"]}),
]
# Formula-based flight offers use 3/4/6/9 months; legacy manual quotes remain intact.
# These fields also become columns in the existing Excel import/export contract.
ROUND_TRIP = {"transport": ["flight"], "trip_type": ["round-trip"]}
CATALOG["tickets"]["fields"] += [
    f("trip_type", "نوع مسیر پرواز", "select", options=[("one-way", "یک‌طرفه"), ("round-trip", "رفت‌وبرگشت")], when=FLIGHT, publish_required=True),
    f("cash_price", "قیمت نقدی هر نفر برای اقساط انتخابی", "number", when=FLIGHT,
      help="با ثبت قیمت نقدی، دوره‌های ۳، ۴، ۶ و ۹ماهه فعال می‌شوند؛ مبنای محاسبه ۶ ماه است. خالی یا صفر: حفظ طرح دستی قدیمی ۱۲ماهه."),
    f("deposit_percent", "درصد پیش‌پرداخت پرواز", "number", when=FLIGHT, default=30,
      help="عدد صحیح بین ۱ تا ۹۹؛ پیش‌فرض ۳۰ درصد."),
    f("monthly_interest_percent", "درصد سود ساده ماهانه پرواز", "number", when=FLIGHT, default=6,
      help="عدد صحیح بین صفر تا ۱۰۰؛ سود روی مانده اولیه محاسبه می‌شود؛ پیش‌فرض ۶ درصد."),
    f("down_payment", "پیش‌پرداخت پرواز", "number", when=FLIGHT,
      help="با قیمت نقدی، خودکار محاسبه می‌شود؛ بدون قیمت نقدی، مبلغ طرح قدیمی است."),
    f("monthly_installment", "مبلغ قسط پایه پرواز", "number", when=FLIGHT,
      help="با قیمت نقدی: مبلغ هر یک از ۶ قسط؛ بدون قیمت نقدی: مبلغ هر یک از ۱۲ قسط قدیمی."),
    f("availability", "وضعیت عرضه پرواز", "select", options=AVAILABILITY, when=FLIGHT, publish_required=True),
    f("booking_deadline", "آخرین روز درخواست پرواز", "date", when=FLIGHT),
    f("price_valid_until", "اعتبار قیمت تا", "date", when=FLIGHT),
    f("duration_minutes", "مدت پرواز رفت به دقیقه", "number", when=FLIGHT),
    f("stops", "تعداد توقف رفت", "number", when=FLIGHT),
    f("stop_description", "فرودگاه و مدت توقف رفت", when=FLIGHT),
    f("cabin_baggage", "بار دستی به کیلوگرم", "number", when=FLIGHT),
    f("return_date", "تاریخ حرکت برگشت", "date", when=ROUND_TRIP, publish_required=True),
    f("return_time", "ساعت حرکت برگشت (محلی)", "time", when=ROUND_TRIP, publish_required=True),
    f("return_arrival_date", "تاریخ رسیدن برگشت", "date", when=ROUND_TRIP),
    f("return_arrival", "ساعت رسیدن برگشت (محلی)", "time", when=ROUND_TRIP),
    f("return_flight_number", "شماره پرواز برگشت", when=ROUND_TRIP),
    f("return_airline", "ایرلاین برگشت", "relation", target="airlines", when=ROUND_TRIP),
    f("return_duration_minutes", "مدت پرواز برگشت به دقیقه", "number", when=ROUND_TRIP),
    f("return_stops", "تعداد توقف برگشت", "number", when=ROUND_TRIP),
    f("return_stop_description", "فرودگاه و مدت توقف برگشت", when=ROUND_TRIP),
    f("return_luggage", "بار مجاز برگشت به کیلوگرم", "number", when=ROUND_TRIP),
    f("return_class", "کلاس پرواز برگشت", when=ROUND_TRIP),
    f("change_rules", "قوانین تغییر تاریخ پرواز", "textarea", when=FLIGHT),
    f("installment_terms", "شرایط اقساط پرواز", "textarea", when=FLIGHT),
    f("body", "اطلاعات تکمیلی پرواز", "textarea", when=FLIGHT),
    f("image", "تصویر مقصد پرواز", "file", when=FLIGHT),
    f("alt", "شرح تصویر مقصد", when=FLIGHT),
    f("sort_order", "ترتیب نمایش پرواز", "number", when=FLIGHT),
]
CATALOG["flight-content"] = dict(title="محتوا و بخش‌های صفحه پرواز", singular="بخش صفحه پرواز", group="مدیریت محتوا", icon="document", fields=[
    f("placement", "بخش صفحه", "select", options=[("intro", "عنوان و معرفی صفحه"), ("destinations", "عنوان مقصدهای موجود"), ("results", "عنوان نتایج"), ("guide", "راهنمای انتخاب پرواز"), ("faq", "پرسش و پاسخ")]),
    f("scope", "نمایش برای", "select", options=[("", "داخلی و خارجی"), *SCOPES.items()]),
    *content,
])

from .train_catalog import configure as configure_trains
configure_trains(CATALOG, f, common, media, content)
from .tour_catalog import configure as configure_tours
configure_tours(CATALOG, f)
from .hotel_catalog import configure as configure_hotels
configure_hotels(CATALOG, f)
from .discovery_catalog import configure as configure_discovery
configure_discovery(CATALOG, f)
from .catalog_form_rules import configure as configure_forms
configure_forms(CATALOG, f)
from .geo_catalog import configure as configure_geo
configure_geo(CATALOG, f)

ROLES = {"owner":"مدیر کل", "finance":"مدیر مالی", "reviewer":"کارشناس مالی", "sales":"کارشناس فروش", "operations":"عملیات سفر", "content":"مدیر محتوا", "support":"پشتیبانی", "auditor":"ناظر"}
PERMISSIONS = {
 "owner": {"users","catalog","finance","approve","sales","operations","support","reports","staff","settings"},
 "finance": {"users","finance","approve","reports","sales"},
 "reviewer": {"users","finance","reports"},
 "sales": {"users","sales","support"},
 "operations": {"users","operations","catalog","support"},
 "content": {"catalog"}, "support": {"users","support"}, "auditor": {"users","reports"}
}
STATES = {"awaiting_payment":"در انتظار پرداخت کامل", "cash_review":"بررسی خرید نقدی", "awaiting_deposit":"در انتظار پیش‌پرداخت","deposit_review":"بررسی پیش‌پرداخت","awaiting_guarantee":"در انتظار چک ضمانت","guarantee_review":"بررسی چک ضمانت","correction":"نیازمند اصلاح چک","guarantee_rejected":"ضمانت رد شده","ready":"آماده تأیید نهایی","approved":"تأیید مالی؛ منتظر مشتری","contracted":"قرارداد پذیرفته شده","active":"رزرو صادر شده","settled":"تسویه شده","cancelled":"لغوشده"}

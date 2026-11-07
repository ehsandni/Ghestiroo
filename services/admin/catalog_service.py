import json
import re
from uuid import uuid4
from datetime import date, datetime, time
from zoneinfo import ZoneInfo
from urllib.parse import urlsplit
from sqlalchemy import select, delete
from fastapi import HTTPException
from .catalog import CATALOG, CURRENCIES, AVAILABILITY, SCOPED_KINDS, SCOPES, defaults, field_active, field_required, matches
from .models import Catalog, CatalogLink, Departure, Rate
from .storage import save_upload
from .finance import audit, fail
from .catalog_fields import catalog_config
from .flight_rules import validate_flight
from .catalog_form_rules import field_location, field_fail

def digits(value): return str(value).translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩","01234567890123456789")).replace(",","").replace("٬","").strip()
def integer(value,default=0):
    try:
        value=digits(value)
        n=int(value) if value else default
        if n<0 or n>9_000_000_000_000: raise ValueError()
        return n
    except (ValueError,TypeError): fail("مبلغ یا تعداد باید عدد صحیح و نامنفی باشد.")

def safe_link(value):
    if not value: return ""
    if value.startswith("/") and not value.startswith("//") and "\\" not in value: return value
    parts=urlsplit(value)
    if parts.scheme not in {"https","http"} or not parts.hostname or parts.username or parts.password: fail("لینک باید داخلی یا یک نشانی معتبر https باشد.")
    return value

async def save_record(db,user,kind,data,item=None):
    if kind in {"countries", "destinations"}:
        from .geo_catalog import lock_editor
        lock_editor(db, item)
    config=catalog_config(db,kind); details=dict(item.details) if item else {}; links=[]
    if data.get("copy_from"):
        if kind != "tours": fail("کپی فقط برای تور قابل استفاده است.")
        from .tour_copy import copied_details
        details = copied_details(db, data)
    context=defaults(kind,dict(data))
    if kind == "tours" and context.get("nights") and not context.get("duration"):
        context["duration"] = str(integer(context["nights"])+1)
        from starlette.datastructures import FormData
        data = FormData([*data.multi_items(), ("duration", context["duration"])])
    if kind == "hotels" and context.get("destination"):
        destination=db.get(Catalog,context["destination"])
        if destination and destination.kind=="destinations":
            country=db.get(Catalog,destination.details.get("country")) if destination.details.get("country") else None
            if country and country.kind=="countries":
                domestic=str(country.details.get("flag","")).upper()=="IR" or country.title.strip()=="ایران"
                if not context.get("scope"): context["scope"]="domestic" if domestic else "international"
                if context["scope"]=="international" and not context.get("country"): context["country"]=country.id
            elif destination.details.get("province") and not context.get("scope"): context["scope"]="domestic"
            if context.get("scope")=="domestic" and not context.get("province"):
                context["province"]=destination.details.get("province","")
    if item and integer(data.get("version")) != item.version: raise HTTPException(409,"این محتوا هم‌زمان تغییر کرده؛ صفحه را تازه کنید.")
    values={}
    for field in config["fields"]:
        key=field["key"]; typ=field["type"]; raw=data.get(key,"")
        with field_location(key):
            if not field_active(field,context):
                details.pop(key,None)
                continue
            if key in {"scope","transport","trip_type","availability","placement"}: raw=context.get(key,"")
            if kind=="tours" and key=="flight_currency" and not raw:
                raw=details.get("flight_currency") or context.get("currency") or "IRT"
            if kind=="tours" and key=="tour_rating" and key not in data:
                raw=details.get("tour_rating", "")
            if kind=="hotels" and key in {"country","province"}: raw=context.get(key,"")
            if kind=="hotels" and typ=="select" and not field["required"] and not raw:
                raw=context.get(key,"")
            if kind in {"tours", "tour-content"} and key in {"price_mode", "section", "scope", "hotel_stars", "board"}:
                raw=context.get(key, "")
            if typ in {"file","files"}:
                if typ=="file":
                    uploaded=await save_upload(db,raw,False)
                    if uploaded: details[key]=uploaded
                    elif kind in {"countries","destinations"} and data.get("remove_"+key)=="on": details.pop(key,None)
                else:
                    uploaded=[]
                    for file in data.getlist(key):
                        value=await save_upload(db,file,False)
                        if value: uploaded.append(value)
                    if uploaded: details[key]=uploaded
                continue
            if typ in {"relation","multirelation"}:
                selected=data.getlist(key) if typ=="multirelation" else ([raw] if raw else [])
                for target_id in set(selected):
                    target=db.get(Catalog,target_id)
                    if not target or target.kind!=field["target"]: fail("رکورد مرتبط معتبر نیست.")
                    if field["target"] == "airlines":
                        mode = "train" if kind == "train-vehicles" else "flight" if key == "return_airline" else context.get("transport")
                        if mode in {"flight","train","bus"} and target.details.get("transport", "flight") != mode: fail("نوع شرکت با نوع بلیط یکسان نیست.")
                        if target.status == "archived" or context.get("status") == "published" and target.status != "published": fail("برای انتشار، یک شرکت فعال انتخاب کنید.")
                    links.append((key,target_id))
                value=selected if typ=="multirelation" else (selected[0] if selected else "")
            elif typ=="repeat":
                try: value=json.loads(raw or "[]")
                except (ValueError,TypeError): fail("اطلاعات ردیف‌ها معتبر نیست.")
                limit = 1000 if kind == "tours" and key == "dated_rates" else 200
                if not isinstance(value,list) or len(value)>limit or any(not isinstance(r,dict) for r in value): fail(f"حداکثر {limit} ردیف مجاز است.")
                allowed={r[0]:r[2] for r in field["options"]}
                for row_index, row in enumerate(value):
                    extra = {"stays"} if kind == "tours" and key == "dated_rates" else set()
                    if set(row)-set(allowed)-extra: fail("ستون ناشناخته در ردیف‌ها وجود دارد.")
                    for column,field_type in allowed.items():
                        # The optional airfare override must not rewrite legacy
                        # tariff rows just because they were copied or saved.
                        if kind == "tours" and key == "dated_rates" and column == "flight_extra" and column not in row:
                            continue
                        with field_location(key, row_index, column):
                            if not matches(field.get("column_rules",{}).get(column),context):
                                row.pop(column,None)
                                continue
                            if field_type=="number": row[column]=integer(row.get(column,0))
                            elif field_type in {"availability","currency"}:
                                choices=AVAILABILITY if field_type=="availability" else CURRENCIES
                                row[column]=row.get(column) or choices[0][0]
                                if row[column] not in {c[0] for c in choices}: fail("گزینه ردیف معتبر نیست.")
                            else:
                                row[column]=str(row.get(column) or "").strip()
                                if len(row[column])>2000: fail("متن ردیف بیش از اندازه طولانی است.")
                            if field_type=="date" and row.get(column):
                                try: date.fromisoformat(row[column])
                                except (ValueError,TypeError): fail("تاریخ ردیف باید معتبر و با قالب YYYY-MM-DD باشد.")
                            if field_type=="time" and row.get(column):
                                try: time.fromisoformat(row[column])
                                except ValueError: fail("ساعت ردیف معتبر نیست.")
                    if key=="rates" and (not row.get("starts") or not row.get("ends") or row["starts"]>row["ends"]):
                        with field_location(key,row_index,"ends"): fail("بازه زمانی قیمت معتبر نیست.")
                    if key=="departures":
                        if row.get("return_date") and row["return_date"]<row.get("departure",""):
                            with field_location(key,row_index,"return_date"): fail("تاریخ برگشت پیش از رفت است.")
                        if row.get("booking_deadline") and row["booking_deadline"]>row.get("departure",""):
                            with field_location(key,row_index,"booking_deadline"): fail("مهلت درخواست نباید پس از حرکت باشد.")
                if key=="departures" and (any(not r.get("external_id") or not r.get("departure") for r in value) or len({r["external_id"] for r in value})!=len(value)):
                    fail("هر نوبت باید شناسه یکتا و تاریخ رفت داشته باشد.")
            elif typ=="checkbox": value=raw=="on"
            elif typ=="number": value=integer(raw, field.get("default", 0) if kind in {"hotels", "tours"} or kind=="tickets" and context.get("transport")=="flight" else 0)
            else:
                value=str(raw).strip()
                if len(value)>30000: fail("متن بیش از اندازه طولانی است.")
                if typ=="select" and value not in {o[0] for o in field["options"]}: fail("گزینه انتخاب‌شده معتبر نیست.")
                if typ=="email" and value and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+",value): fail("ایمیل معتبر وارد کنید.")
                if key=="link": value=safe_link(value)
                if typ=="date" and value:
                    try: date.fromisoformat(value)
                    except ValueError: fail("تاریخ معتبر انتخاب کنید.")
                if typ=="time" and value:
                    try: time.fromisoformat(value)
                    except ValueError: fail("ساعت معتبر انتخاب کنید.")
            if field_required(field,context) and not value: fail(field["label"]+" برای انتشار الزامی است." if field.get("publish_required") and not field["required"] else field["label"]+" الزامی است.")
            if kind=="tours" and key=="nights" and value>90: fail("تعداد شب اقامت تور حداکثر ۹۰ شب است.")
            if kind=="destinations" and key=="airport":
                if not value.isascii(): field_fail("airport","کد فرودگاه باید فقط سه حرف انگلیسی باشد.")
                value=value.upper()
                if value and not re.fullmatch(r"[A-Z]{3}",value): field_fail("airport","کد فرودگاه باید سه حرف انگلیسی باشد.")
            if kind=="countries" and key=="flag":
                if not value.isascii(): field_fail("flag","کد کشور باید فقط حروف انگلیسی باشد.")
                value=value.upper()
            if key=="stars" and value>5: fail("تعداد ستاره هتل بین صفر و پنج است.")
            if kind=="hotels" and key=="service":
                value=value.upper()
                if value and value not in {"RO","BB","HB","FB","ALL","UALL"}:
                    fail("نوع خدمات هتل باید RO / BB / HB / FB / ALL / UALL باشد.")
            if key in {"title","external_id","status","price","currency","sort_order"}: values[key]=value
            else: details[key]=value
    values["external_id"]=str(data.get("external_id",values.get("external_id") or (item.external_id if item else "") or "")).strip() or None
    if kind == "tours" and not values["external_id"]:
        values["external_id"] = (item.external_id if item else None) or "tour-"+uuid4().hex
    if kind == "airports":
        code=str(details.get("code", "")).strip().upper()
        if not re.fullmatch("[A-Z]{3}", code): field_fail("code", "کد فرودگاه باید دقیقاً سه حرف انگلیسی باشد.")
        city=db.get(Catalog, details.get("city"))
        if not city or city.kind != "destinations" or city.details.get("country") != details.get("country"):
            field_fail("city", "شهر باید متعلق به کشور انتخاب‌شده باشد.")
        for existing in db.scalars(select(Catalog).where(Catalog.kind=="airports")):
            if existing.id != (item.id if item else None) and existing.details.get("code")==code:
                field_fail("code", "این کد فرودگاه قبلاً ثبت شده است.")
        details["code"]=code
        values["external_id"]=code
        values["title"]=values.get("title") or city.title+" · "+code
    if not values.get("title") or len(values["title"])>240: field_fail("title","عنوان باید بین ۱ تا ۲۴۰ نویسه باشد.")
    if values["external_id"] and len(values["external_id"])>120: field_fail("external_id","شناسه خارجی بیش از ۱۲۰ نویسه است.")
    if kind == "airlines" and item and details.get("transport", "flight") != item.details.get("transport", "flight"):
        fail("نوع شرکت قابل تغییر نیست؛ شرکت نوع دیگر را جداگانه تعریف کنید.")
    with field_location("scope"):
        validate_travel_record(db,kind,details,values,item)
    if kind == "hotels":
        from .hotel_rules import validate_hotel
        with field_location("room_offers"):
            validate_hotel(details, values)
    from .train_rules import validate_train_record
    validate_train_record(db,kind,details,values)
    if kind == "tours":
        with field_location("price"):
            validate_tour_price(details, values)
        from .tour_rules import validate_configuration
        with field_location("dated_rates" if details.get("price_mode")=="dated" else "hotel_options" if details.get("price_mode")=="configurable" else "price"):
            validate_configuration(db, details, values.get("currency"), values.get("status") == "published")
        if details.get("price_mode") in {"configurable", "dated"}:
            if details.get("price_mode") == "configurable" and values.get("status") == "published" and details.get("price_valid_until", "") < datetime.now(ZoneInfo("Asia/Tehran")).date().isoformat():
                fail("تاریخ اعتبار قیمت تور انتخابی نگذشته باشد.")
            details["installment_months"] = 12
            values["price"] = 0
    if kind == "tour-content":
        if details.get("section") == "hero" and values.get("status") == "published":
            duplicate = db.scalar(select(Catalog).where(Catalog.kind == kind, Catalog.status == "published",
                Catalog.details["section"].as_string() == "hero", Catalog.details["scope"].as_string() == details.get("scope"),
                Catalog.id != (item.id if item else "")))
            if duplicate: fail("برای این محدوده یک عنوان آغازین منتشر شده است؛ همان رکورد را ویرایش یا بایگانی کنید.")
        if details.get("section") in {"benefits", "faq"} and any(not row.get("title") or not row.get("body") for row in details.get("entries", [])):
            fail("عنوان و توضیح هر ردیف را کامل کنید.")
        if details.get("section") == "cta":
            link = details.get("link", "")
            if link and (not link.startswith("/") or link.startswith("//") or re.search(r"[\\\s\x00-\x1f]", link)):
                fail("لینک بخش مشاوره باید داخلی باشد؛ مانند /contact.")
            if values.get("status") == "published" and bool(link) != bool(details.get("link_label")):
                fail("لینک دکمه و متن آن را با هم وارد کنید.")
    if kind == "tickets":
        if "title_mode" in data:
            if data.get("title_mode") not in {"auto", "manual"}:
                fail("حالت عنوان معتبر نیست.")
            details["title_mode"] = data.get("title_mode")
        if item and item.details.get("cash_price") and details.get("transport") == "flight" and not details.get("cash_price"):
            field_fail("cash_price","برای حفظ شرایط اقساط، قیمت نقدی این پرواز را حذف نکنید؛ مبلغ معتبر جدید وارد کنید.")
        validate_flight(details, values)
        return_carrier = db.get(Catalog, details["return_airline"]) if details.get("return_airline") else None
        if return_carrier and return_carrier.details.get("transport", "flight") != "flight":
            field_fail("return_airline","شرکت برگشت باید از نوع هواپیمایی باشد.")
    if kind=="tours":
        package_hotels={identifier.strip() for package in details.get("packages",[]) for identifier in package.get("hotels","").split(",") if identifier.strip()}
        links.extend(("packages",identifier) for identifier in package_hotels)
        option_carriers = {row.get(key) for row in details.get("transport_options", []) for key in ("carrier_id", "return_carrier_id") if row.get(key)}
        links.extend(("transport_options", identifier) for identifier in option_carriers)
    if kind in {"countries", "destinations"}:
        from .geo_catalog import validate, assign_priority
        validate(db, kind, details, values, item)
        assign_priority(db, kind, details, values, data, item)
    if item is None:
        item=Catalog(kind=kind); db.add(item)
    for key,value in values.items(): setattr(item,key,value)
    item.details=details
    db.flush()
    db.execute(delete(CatalogLink).where(CatalogLink.source_id==item.id))
    for key,target in links: db.add(CatalogLink(source_id=item.id,field=key,target_id=target))
    if kind=="tours":
        db.execute(delete(Departure).where(Departure.tour_id==item.id))
        for row in details.get("departures",[]):
            db.add(Departure(tour_id=item.id,external_id=row["external_id"],departure=row["departure"],return_date=row.get("return_date",""),capacity=integer(row.get("capacity",0)),details=row))
    if kind=="hotels":
        db.execute(delete(Rate).where(Rate.record_id==item.id))
        for row in details.get("rates",[]):
            if row.get("currency","IRT") not in {c[0] for c in CURRENCIES}: fail("واحد پول بازه معتبر نیست.")
            db.add(Rate(record_id=item.id,starts=row["starts"],ends=row["ends"],amount=integer(row.get("amount")),currency=row.get("currency","IRT"),details=row))
    audit(db,user.username,"catalog.saved",item.id,kind+": "+item.title)
    return item

def validate_tour_price(details, values):
    """Display offer only: never updates finance policies or existing contracts."""
    if details.get("price_mode") != "installments": return
    scope = details.get("scope")
    if scope not in SCOPES: fail("پیش از ثبت مبلغ اقساط، محدوده تور را تعیین کنید.")
    currencies = {"IRT"} if scope == "domestic" else {"USD", "EUR"}
    if values.get("currency") not in currencies:
        fail("قیمت تور داخلی باید تومانی و قیمت تور خارجی باید دلاری یا یورویی باشد.")
    down, monthly = integer(details.get("down_payment")), integer(details.get("monthly_payment"))
    total = integer(down + 12 * monthly)
    if values.get("status") == "published":
        if not down or not monthly: fail("پیش‌پرداخت و مبلغ هر قسط باید بزرگ‌تر از صفر باشند.")
        if details.get("price_valid_until", "") < datetime.now(ZoneInfo("Asia/Tehran")).date().isoformat(): fail("تاریخ اعتبار قیمت نگذشته باشد.")
    # No implicit interest rate, currency conversion, or rounding drift.
    values["price"] = total
    details["installment_months"] = 12

def validate_travel_record(db,kind,details,values,item):
    if kind not in SCOPED_KINDS: return
    scope=details.get("scope")
    if kind!="hotels" and values.get("status")=="published" and scope not in SCOPES: fail("پیش از انتشار، محدوده داخلی یا خارجی را تعیین کنید.")
    for key in ("origin_airport","destination_airport"):
        raw_code=details.get(key,"")
        code=raw_code.upper()
        if code and (not raw_code.isascii() or not re.fullmatch(r"[A-Z]{3}",code)):
            with field_location(key): fail("کد فرودگاه باید سه حرف انگلیسی باشد.")
        if key in details: details[key]=code
    def country_code(identifier):
        country=db.get(Catalog,identifier) if identifier else None
        return str(country.details.get("flag","")).upper() if country else ""
    country=country_code(details.get("country"))
    if scope=="international" and country=="IR": field_fail("country","برای خدمت خارجی، کشور مقصد یا هتل باید خارج از ایران باشد.")
    destination=db.get(Catalog,details["destination"]) if details.get("destination") else None
    if destination:
        linked_country=destination.details.get("country")
        code=country_code(linked_country)
        if scope=="domestic" and code and code!="IR": field_fail("destination","مقصد خدمت داخلی باید داخل ایران باشد.")
        if scope=="international" and details.get("country") and linked_country and linked_country!=details["country"]:
            field_fail("country","کشور انتخاب‌شده با کشور مقصد ثبت‌شده یکسان نیست.")
    if kind=="tickets" and scope=="international" and country_code(details.get("origin_country"))==country_code(details.get("destination_country"))=="IR":
        field_fail("scope","مسیر بین دو شهر ایران باید داخلی ثبت شود.")
    carrier=db.get(Catalog,details["airline"]) if details.get("airline") else None
    if carrier and details.get("transport") in {"flight","train","bus"} and carrier.details.get("transport","flight")!=details["transport"]:
        field_fail("airline","نوع شرکت حمل‌ونقل با نوع سفر یکسان نیست.")
    if kind=="tickets" and scope=="domestic" and details.get("departure") and details.get("arrival_date"):
        if details["arrival_date"]<details["departure"] or (details["arrival_date"]==details["departure"] and details.get("arrival") and details.get("time") and time.fromisoformat(details["arrival"])<time.fromisoformat(details["time"])):
            field_fail("arrival_date","تاریخ و ساعت رسیدن نباید قبل از حرکت باشد؛ برای سفر شبانه تاریخ روز بعد را وارد کنید.")
    if kind=="tours":
        hotel_ids=set(details.get("hotels",[]))
        for package in details.get("packages",[]):
            hotel_ids.update(identifier.strip() for identifier in package.get("hotels","").split(",") if identifier.strip())
        for hotel_id in hotel_ids:
            hotel=db.get(Catalog,hotel_id)
            if not hotel or hotel.kind!="hotels": field_fail("hotels","هتل پکیج معتبر نیست.")
            if scope and hotel.details.get("scope")!=scope: field_fail("hotels","هتل‌های تور باید محدوده داخلی / خارجی یکسان با تور داشته باشند.")
    if kind=="hotels" and item and scope!=item.details.get("scope"):
        parents=db.scalars(select(Catalog).join(CatalogLink,CatalogLink.source_id==Catalog.id).where(CatalogLink.target_id==item.id,Catalog.kind=="tours",Catalog.status!="archived"))
        if any(tour.details.get("scope") and tour.details["scope"]!=scope for tour in parents):
            fail("این هتل در تور با محدوده متفاوت استفاده شده است؛ ابتدا ارتباط هتل با آن تور را اصلاح کنید.")

"""Presentation-only catalog sections. Storage, publication and finance rules stay authoritative."""
from collections import OrderedDict
from decimal import Decimal
from fastapi import HTTPException


def tour_rate_label(value):
    from .occupancy_pricing import money
    try:
        parsed = money(value)
    except HTTPException:
        return "نیازمند بررسی"
    if parsed is None: return "اعلام نشده"
    amount = format(Decimal(parsed["amount"]), ",f").translate(str.maketrans("0123456789,", "۰۱۲۳۴۵۶۷۸۹٬"))
    return amount+" "+{"IRT":"تومان", "USD":"دلار", "EUR":"یورو", "TRY":"لیر"}[parsed["currency"]]

EDITOR_KINDS = {"tours", "hotels", "destinations", "tickets", "trains"}

def section(key, title, hint, keys):
    return dict(key=key, title=title, hint=hint, keys=keys.split())

IDENTITY = section("identity", "معرفی و نوع خدمت", "نام و محدوده خدمت را مشخص کنید؛ فیلدهای بعدی متناسب با انتخاب شما نمایش داده می‌شوند.", "scope transport title latin_title summary trip_type")
MEDIA = section("media", "تصویر و گالری", "تصویر اصلی و متن جایگزین را ثبت کنید. لوگوی بلیط از شرکت انتخاب‌شده می‌آید؛ تصویر مقصد جای لوگوی شرکت نیست.", "image discovery_image alt gallery")
PUBLISH = section("publish", "انتشار و تنظیمات داخلی", "پیش‌نویس در سایت دیده نمی‌شود. انتشار با تأیید موجودی و امکان درخواست تفاوت دارد. یادداشت و مرجع داخلی برای مشتری نمایش داده نمی‌شوند.", "status featured sort_order external_id internal_note price_source inventory_source")
RULES = section("rules", "مدارک، خدمات و قوانین", "این اطلاعات در جزئیات خدمت استفاده می‌شوند. شرایط خارجی را بر اساس مسیر واقعی بنویسید.", "body services documents reception_documents passport_notes entry_requirements rules refund_rules change_rules installment_terms local_charges catering luggage station_rules amenities")
SECTIONS = {
    "destinations": [IDENTITY,
        section("location", "کشور و موقعیت مقصد", "کشور را یک بار ثبت کنید و این مقصد را در تورها و هتل‌ها انتخاب کنید.", "country airport"),
        section("details", "معرفی مقصد", "توضیحات مقصد را از مشخصات یک تور یا هتل جدا نگه دارید.", "body"), MEDIA, PUBLISH],
    "hotels": [IDENTITY,
        section("location", "موقعیت و درجه هتل", "مقصد، شهر و نشانی مربوط به خود هتل هستند؛ در اقامت خارجی کشور را هم مشخص کنید.", "country province destination city district address stars latitude longitude"),
        section("rooms", "اتاق و خدمات اقامت", "اتاق و خدمات پیش‌فرض را تعیین کنید؛ نرخ‌های تاریخ‌دار می‌توانند اتاق و خدمات متفاوت داشته باشند.", "room service check_in check_out amenities"),
        section("pricing", "نرخ پایه و بازه‌های قیمت", "هر ردیف نرخ، بازه تاریخ، نوع اتاق، خدمات، گروه سنی و ارز مستقل دارد. قیمت پایه را با قیمت یک پکیج تور اشتباه نگیرید.", "price currency child_bed child_no_bed infant rates"), RULES, MEDIA, PUBLISH],
    "tours": [{**IDENTITY, "keys": [key for key in IDENTITY["keys"] if key != "summary"]},
        section("card", "متن و نمایش کارت تور", "", "show_card_summary summary"),
        section("location", "مسیر و حمل‌ونقل", "مبدأ و مقصد تور، شرکت اصلی و خدمات حمل‌ونقل پکیج را مشخص کنید.", "country province origin destination origin_airport destination_airport airline flight_price flight_currency direct_flight flight_included transfer"),
        section("schedule", "نوبت‌ها و برنامه سفر", "برای هر تاریخ یک نوبت جدا ثبت کنید. ظرفیت و مهلت درخواست متعلق به همان نوبت است؛ مراحل سفر به ترتیب ردیف‌ها هستند.", "nights duration departures itinerary"),
        section("pricing", "قیمت و طرح پرداخت تور", "در حالت انتخابی، قیمت از جمع کامل هتل، رفت‌وبرگشت، خدمات و ویزا به دست می‌آید. در قیمت تاریخ‌دار، هر نرخ ارز خودش را دارد؛ مبالغ برای هر نفر و کل اقامت هستند.", "price_mode currency deposit_percent monthly_interest_percent default_months service_amount visa_mode visa_amount down_payment monthly_payment price price_basis price_source price_valid_until"),
        section("transport-options", "گزینه‌های رفت‌وبرگشت", "برای هر نوبت یک یا چند رفت‌وبرگشت ثبت کنید؛ شناسه‌ها را پس از انتشار ثابت نگه دارید.", "transport_options"),
        section("rooms", "هتل و اقامت پکیج", "هتل را از فهرست مشترک انتخاب کنید؛ نرخ کامل اقامت هر نفر را برای هر نوبت مشخص کنید.", "hotel_stars board hotels hotel_options dated_rates packages"), RULES, MEDIA, PUBLISH],
    "tickets": [IDENTITY,
        section("route", "مسیر و زمان رفت", "ساعت‌ها محلی هستند؛ اگر رسیدن روز بعد است، تاریخ رسیدن را جدا وارد کنید. برای خارجی، منطقه زمانی مبدأ و مقصد اهمیت دارد.", "origin origin_country origin_airport origin_station origin_terminal destination_text destination_country destination_airport destination_station destination_terminal departure time arrival_date arrival origin_timezone destination_timezone duration_minutes stops stop_description border_crossing"),
        section("carrier", "شرکت و مشخصات بلیط", "شرکت را از فهرست انتخاب کنید تا نام و لوگوی ثبت‌شده‌اش روی بلیط نمایش داده شود.", "airline flight_number vehicle class luggage cabin_baggage train_number train_type compartment private_compartment bus_type bus_seats service_number"),
        section("return", "مسیر برگشت", "فقط برای پرواز رفت‌وبرگشت؛ شرکت، بار، کلاس و زمان برگشت می‌توانند با رفت متفاوت باشند.", "return_airline return_date return_time return_arrival_date return_arrival return_flight_number return_duration_minutes return_stops return_stop_description return_luggage return_class"),
        section("pricing", "قیمت و ظرفیت", "طرح‌های قیمت‌گذاری فعلی حفظ شده‌اند؛ پیش‌نمایش به معنی تأیید قیمت یا موجودی نیست.", "currency cash_price deposit_percent monthly_interest_percent down_payment monthly_installment price price_valid_until availability capacity booking_deadline"), RULES, MEDIA, PUBLISH],
    "trains": [IDENTITY,
        section("route", "قطار، مسیر و زمان", "این فرم برنامه داخلی قطار است. شرکت و لوگو از قطار/واگن انتخاب‌شده خوانده می‌شوند؛ برگشت یک برنامه مستقل دارد.", "vehicle origin_station destination_station departure time arrival_date arrival stops"),
        section("capacity", "عرضه، سهمیه و ظرفیت", "ظرفیت نامعلوم با صفر فرق دارد. کوپه دربست فقط برای قطار کوپه‌ای و با اطلاعات ظرفیت مربوط فعال است.", "availability capacity_known capacity quota private_compartment whole_compartments booking_deadline"),
        section("pricing", "تعرفه‌های مسافر", "نسخه قواعد معتبر را انتخاب کنید. تعرفه بزرگسال، کودک، نوزاد و جایگاه خالی مستقل هستند؛ فرمول اقساط از همان قواعد فعلی استفاده می‌کند.", "policy tariff_confirmed price_source price_valid_until adult_fare child_fare infant_fare infant_free_confirmed infant_seat_fare empty_fare_confirmed empty_fare extras"), RULES, MEDIA, PUBLISH],
}

def editor_sections(kind, fields):
    """Every enabled field appears exactly once; future/custom fields are never lost."""
    if kind not in EDITOR_KINDS:
        return []
    remaining = {f["key"]: f for f in fields}
    if kind == "tours":
        specs = [{**spec, "keys": [*spec["keys"], "tour_rating"]} if spec["key"] == "identity" else spec for spec in SECTIONS[kind]]
    else:
        specs = SECTIONS[kind]
    # Older shared field dictionaries carry tour-specific captions into tickets.
    # Override presentation only; never mutate the schema or pricing contract.
    if kind == "tickets":
        if "currency" in remaining:
            field = remaining["currency"]
            remaining["currency"] = {**field, "help":"انتخاب ارز، مبلغ را تبدیل نمی‌کند؛ مبلغ و واحد پول را با هم بررسی کنید.",
                "options":[(key, {"IRT":"تومان", "USD":"دلار آمریکا", "EUR":"یورو", "TRY":"لیر ترکیه"}.get(key, title)) for key, title in field["options"]]}
        if "price" in remaining:
            remaining["price"] = {**remaining["price"], "label":"جمع کل پیشنهاد",
                "help":"برای پرواز، از پیش‌پرداخت و تعداد اقساط همان طرح محاسبه می‌شود."}
    result = []
    for spec in specs:
        selected = [remaining.pop(key) for key in spec["keys"] if key in remaining]
        if selected:
            result.append({**spec, "fields": selected})
    if remaining:
        result.insert(max(0, len(result)-1), dict(key="extra", title="مشخصات تکمیلی", hint="فیلدهای افزوده‌شده به ساختار این خدمت؛ نمایش عمومی تابع تنظیمات هر فیلد است.", fields=list(remaining.values())))
    return result

def bus_sections(fields):
    groups = OrderedDict()
    for field in fields:
        groups.setdefault(field["group"], []).append(field)
    return list(groups.items())

# Only presentation data needed for a preview goes into the document, never whole records.
RELATION_KEYS = {"image", "city", "country", "airport", "timezone", "carrier", "number", "grade", "wagon", "beds", "model", "transport"}
def editor_relations(rows):
    return {r.id: dict(title=r.title, status=r.status, kind=r.kind,
                       **{k:v for k,v in r.details.items() if k in RELATION_KEYS}) for r in rows}

def register_editor(app):
    """Use the public offer builders for preview prices; never persist the draft."""
    import json
    from fastapi import Depends, HTTPException, Request
    from fastapi.responses import JSONResponse
    from .db import session
    from .models import Catalog
    from .security import form_data
    from .catalog import CATALOG, defaults, field_active
    from .catalog_service import digits
    from . import train_rules, bus_rules
    from .bus_schema import SCHEMA

    @app.post("/admin/editor/preview/{kind}")
    async def preview(request: Request, kind: str, db=Depends(session, scope="function")):
        _, data = await form_data(request, db, "catalog")
        if kind not in {"trains", "buses", "tours"}: raise HTTPException(404)
        fields = CATALOG[kind]["fields"] if kind in {"trains", "tours"} else SCHEMA["services"][1]
        try:
            dated_rates = []
            preview_message = ""
            details = {}
            context = defaults(kind, dict(data)) if kind == "tours" else {}
            for field in fields:
                key, typ = field["key"], field["type"]
                if kind == "tours" and not field_active(field, context): continue
                raw = str(data.get(key, "")).strip()
                if len(raw) > (2_000_000 if kind == "tours" and key == "dated_rates" else 64000): raise ValueError()
                if typ in {"file", "files"}: continue
                if typ == "number": value = int(digits(raw)) if raw else (field.get("default", 0) if kind == "tours" else 0 if kind == "trains" else None)
                elif typ == "checkbox": value = raw == "on"
                elif typ == "multirelation": value = data.getlist(key)
                elif typ == "repeat":
                    value = json.loads(raw or "[]")
                    if not isinstance(value, list) or len(value) > (1000 if kind == "tours" and key == "dated_rates" else 200) or any(not isinstance(r, dict) for r in value): raise ValueError()
                    for row in value:
                        for col, _, coltype in field["options"]:
                            entry = str(row.get(col, "")).strip()
                            row[col] = int(digits(entry)) if coltype == "number" and entry else 0 if coltype == "number" and kind == "tours" else entry
                else: value = raw
                details[key] = value
            row = Catalog(id="editor-preview", kind=kind if kind in {"trains", "tours"} else "bus-services", status="published", title=str(data.get("title", "")), currency=str(data.get("currency", "IRT")), details=details, version=1)
            if kind == "tours":
                if details.get("price_mode") == "dated":
                    from .dated_tours import configuration, quote as dated_quote
                    config = configuration(db, row)
                    dated_rates = [{"id":h["id"], "label":h["title"]+" · "+h["room"]+" · "+h["board"]+" · "+next(d["date"] for d in config["departures"] if d["id"]==h["departure_id"])} for h in config["hotels"]]
                    selected = next((h for h in config["hotels"] if h["id"]==data.get("preview_rate_id")), None)
                    if not selected:
                        return JSONResponse(dict(ready=False,quote=None,dated_rates=dated_rates,
                            message="برای پیش‌نمایش، یک نرخ را انتخاب کنید." if dated_rates else "تور را به‌صورت پیش‌نویس ذخیره کنید؛ هتل‌ها، نوبت‌ها و قیمت‌ها بعداً از Excel وارد می‌شوند."),headers={"Cache-Control":"no-store"})
                    calculated = dated_quote(db, row, {"departure_id":selected["departure_id"], "hotel_option_id":selected["id"],
                        "installment_months":int(data.get("preview_months") or details.get("default_months",12)), "travelers":1}, settle=True)
                    quote = calculated["settlement"]
                    if calculated["missing_rates"]:
                        preview_message = "برای محاسبه اقساط، نرخ تبدیل "+ "، ".join(calculated["missing_rates"]) +" را در تنظیمات مالی پنل ثبت کنید."
                    offer = dict(availability=calculated["availability"])
                else:
                    from .tour_rules import starting_plan
                    plan = starting_plan(db, row)
                    offer = dict(availability="on_request") if plan else None
                    quote = dict(total=plan["price"], down_payment=plan["down_payment"], monthly_installment=plan["monthly_installment"], months=12) if plan else None
            elif kind == "trains":
                train_rules.validate_train_record(db, "trains", details, {"status":"published"})
                offer = train_rules.public_offer(db, row)
                quote = offer.get("adult_quote") if offer else None
            else:
                rows = bus_rules.records(db)
                bus_rules.validate("services", details, "published", rows)
                offer = bus_rules.public_offer(row, rows)
                months = int(data.get("preview_months", bus_rules.DEFAULT_MONTHS))
                bus_rules.installment_months(months)
                quote = offer.get("installment_quotes", {}).get(str(months)) if offer else None
            result = dict(ready=bool(offer), quote=quote, dated_rates=dated_rates, availability=offer.get("availability") if offer else None,
                          capacity=offer.get("capacity") if offer else None,
                          duration_minutes=offer.get("duration_minutes") if offer else None,
                          message=preview_message or (("" if quote else "برای نمایش اقساط، اعتبار قواعد و قیمت و وضعیت عرضه باید تأیید شده باشند.") if offer else "مسیر و تاریخ معتبر را کامل کنید؛ پیشنهاد هنوز قابل نمایش نیست."))
        except (HTTPException, ValueError, TypeError, KeyError) as exc:
            result = dict(ready=False, quote=None, message=exc.detail if isinstance(exc, HTTPException) else "اطلاعات فرم هنوز کامل و معتبر نیست.")
        return JSONResponse(result, headers={"Cache-Control":"no-store"})

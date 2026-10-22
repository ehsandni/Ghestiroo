"""Authoritative rail pricing and publication rules. No unverified default tariff."""
from datetime import date, datetime, timedelta, timezone
from urllib.parse import urlsplit
from fastapi import HTTPException
from sqlalchemy import select
from .models import Catalog, Setting
from .finance import fail, simple_installment_quote, INSTALLMENT_MONTHS

TEHRAN = timezone(timedelta(hours=3, minutes=30))
COUNT_KEYS = ("adults", "children", "infants", "infant_seats")
FARE_KEYS = dict(zip(COUNT_KEYS, ("adult_fare", "child_fare", "infant_fare", "infant_seat_fare")))
RAIL_KINDS = {"trains", "train-stations", "train-vehicles", "train-policies", "train-content"}

def today(): return datetime.now(TEHRAN).date().isoformat()

def default_installment_months(db):
    setting = db.get(Setting, "train_finance")
    value = setting.value.get("default_months", 6) if setting else 6
    return value if type(value) is int and value in INSTALLMENT_MONTHS else 6

def fare_availability(details):
    # Blank numeric CMS fields are stored as zero. Free lap infants need explicit confirmation.
    return {key: bool((details.get(fare) or 0) > 0 or (
        key == "infants" and details.get(fare) == 0 and details.get("infant_free_confirmed")
    )) for key, fare in FARE_KEYS.items()}

def calendar(value):
    try:
        parsed = date.fromisoformat(value)
        if parsed.isoformat() != value: raise ValueError()
        return parsed
    except (ValueError, TypeError): fail("تاریخ معتبر با قالب YYYY-MM-DD لازم است.")

def moment(details, arriving=False):
    try:
        day, clock = (details["arrival_date"], details["arrival"]) if arriving else (details["departure"], details["time"])
        calendar(day)
        return datetime.fromisoformat(day + "T" + clock).replace(tzinfo=TEHRAN)
    except (KeyError, ValueError, TypeError): fail("تاریخ و ساعت مسیر کامل نیست.")

def related(db, identifier, kind, published=True):
    row = db.get(Catalog, identifier) if isinstance(identifier, str) and identifier else None
    if not row or row.kind != kind or (published and row.status != "published"):
        fail("اطلاعات وابسته قطار منتشر نشده یا معتبر نیست.")
    return row

def policy_valid(policy, departure):
    if not policy or policy.status != "published": return False
    p = policy.details
    return bool(p.get("confirmed") and p.get("source") and p.get("valid_from", "9999") <= departure <= p.get("valid_until", "")
                and 0 < p.get("infant_months", 0) < p.get("child_months", 0)
                and 1 <= p.get("max_people", 0) <= 20 and 0 < p.get("companion_years", 0) <= 100)

def dependencies(db, details):
    origin = related(db, details.get("origin_station"), "train-stations")
    destination = related(db, details.get("destination_station"), "train-stations")
    vehicle = related(db, details.get("vehicle"), "train-vehicles")
    carrier = related(db, vehicle.details.get("carrier"), "airlines")
    if origin.id == destination.id or carrier.details.get("transport") != "train": fail("مسیر یا شرکت ریلی معتبر نیست.")
    return origin, destination, vehicle, carrier

def validate_train_record(db, kind, d, values):
    if kind not in RAIL_KINDS: return
    published = values.get("status") == "published"
    if kind == "train-policies":
        if d.get("source") and (urlsplit(d["source"]).scheme != "https" or not urlsplit(d["source"]).hostname): fail("منبع باید نشانی معتبر https باشد.")
        if published:
            if not d.get("confirmed") or not 0 < d.get("infant_months", 0) < d.get("child_months", 0) <= 1200: fail("مرز گروه‌های سنی را تأیید کنید.")
            if not 1 <= d.get("max_people", 0) <= 20 or not 1 <= d.get("companion_years", 0) <= 100: fail("سقف نفرات و سن همراه معتبر نیست.")
            if calendar(d["valid_until"]) < calendar(d["valid_from"]) or d["reviewed_on"] > today(): fail("بازه اعتبار یا تاریخ بررسی معتبر نیست.")
            simple_installment_quote(1_000_000, d.get("deposit_bps"), d.get("interest_bps"))
            if d.get("private_infant_seat") and not d.get("infant_seat"): fail("برای جایگاه نوزاد در دربست، پشتیبانی نوزاد با جایگاه را فعال کنید.")
    if kind == "train-vehicles" and published:
        carrier = related(db, d.get("carrier"), "airlines")
        if carrier.details.get("transport") != "train": fail("شرکت باید از نوع قطار باشد.")
        if d.get("wagon") == "compartment" and not 1 <= d.get("beds", 0) <= 20: fail("ظرفیت واقعی کوپه را وارد کنید.")
    if kind != "trains": return
    values["currency"] = "IRT"
    values["price"] = 0
    if d.get("departure") and d.get("arrival_date") and d.get("time") and d.get("arrival"):
        if moment(d, True) <= moment(d): fail("رسیدن باید پس از حرکت باشد؛ برای مسیر شبانه روز بعد را ثبت کنید.")
    if d.get("origin_station") and d.get("origin_station") == d.get("destination_station"): fail("مبدأ و مقصد یکسان‌اند.")
    if not published: return
    _, _, vehicle, _ = dependencies(db, d)
    if moment(d) <= datetime.now(TEHRAN): fail("برنامه گذشته قابل انتشار نیست.")
    if d.get("booking_deadline") and d["booking_deadline"] > d["departure"]: fail("مهلت درخواست پس از حرکت نباشد.")
    if d.get("private_compartment") and vehicle.details.get("wagon") != "compartment": fail("دربست فقط برای واگن کوپه‌ای مجاز است.")
    codes = set()
    for row in d.get("extras", []):
        if not row.get("code") or row["code"] in codes or not row.get("title") or row.get("payment") not in {"installments", "upfront"}: fail("شناسه یکتا، عنوان و روش پرداخت خدمات جانبی را کامل کنید.")
        codes.add(row["code"])
    p = db.get(Catalog, d.get("policy")) if d.get("policy") else None
    if d.get("quota") != "general" and (not policy_valid(p, d["departure"]) or not p.details.get(d.get("quota"))): fail("سهمیه بدون قانون تأییدشده فعال نمی‌شود.")
    if d.get("availability") == "available":
        if not policy_valid(p, d["departure"]) or not d.get("tariff_confirmed") or not d.get("price_source") or d.get("price_valid_until", "") < today(): fail("برای عرضه قابل درخواست، قواعد معتبر و تعرفه دارای منبع را تکمیل کنید؛ یا نیازمند استعلام انتخاب کنید.")
        if not d.get("capacity_known") or d.get("capacity", 0) <= 0: fail("ظرفیت قابل درخواست باید معلوم و مثبت باشد.")
        if not fare_availability(d)["adults"]: fail("تعرفه بزرگسال را کامل کنید.")
        if d.get("private_compartment") and (not d.get("empty_fare_confirmed") or d.get("whole_compartments", 0) < 1): fail("تعرفه جای خالی و موجودی کوپه کامل را تأیید کنید.")
        values["price"] = simple_installment_quote(d["adult_fare"], p.details["deposit_bps"], p.details["interest_bps"], months=default_installment_months(db))["total"]

def public_offer(db, row, months=None):
    if row.kind != "trains" or row.status != "published": return None
    d = row.details
    try:
        origin, destination, vehicle, carrier = dependencies(db, d)
        start, end = moment(d), moment(d, True)
        if start <= datetime.now(TEHRAN) or end <= start: return None
    except HTTPException: return None
    policy = db.get(Catalog, d.get("policy")) if d.get("policy") else None
    valid = policy_valid(policy, d["departure"])
    priced = bool(valid and d.get("tariff_confirmed") and d.get("price_source") and d.get("price_valid_until", "") >= today()
                  and fare_availability(d)["adults"])
    state = d.get("availability", "on_request")
    if state == "available" and (not priced or not d.get("capacity_known")): state = "on_request"
    if state == "available" and d.get("capacity", 0) == 0: state = "sold_out"
    if d.get("booking_deadline") and d["booking_deadline"] < today(): state = "closed"
    quota = d.get("quota", "general")
    if quota != "general" and (not valid or not policy.details.get(quota)): return None
    def station(s): return dict(id=s.id, title=s.title, city=s.details.get("city", ""), aliases=s.details.get("aliases", ""), province=s.details.get("province", ""))
    fields = ("departure", "time", "arrival_date", "arrival", "stops", "catering", "luggage", "documents", "station_rules", "refund_rules", "change_rules", "body", "featured", "image", "discovery_image", "alt", "extras", "price_valid_until")
    output = {key: d.get(key) for key in fields}
    p = policy.details if valid else {}
    months = default_installment_months(db) if months is None else months
    quotes = {str(n): simple_installment_quote(d["adult_fare"], p["deposit_bps"], p["interest_bps"], months=n)
              for n in INSTALLMENT_MONTHS} if priced and state == "available" else {}
    output.update(id=row.id, version=row.version, title=row.title, origin=station(origin), destination=station(destination),
        vehicle=dict(id=vehicle.id, title=vehicle.title, **{k: vehicle.details.get(k) for k in ("number", "wagon", "beds", "grade", "amenities")}),
        carrier=dict(id=carrier.id, title=carrier.title, image=carrier.details.get("image", "")), availability=state, quota=quota, capacity=d.get("capacity") if d.get("capacity_known") else None,
        private_compartment=bool(d.get("private_compartment") and vehicle.details.get("wagon") == "compartment"),
        duration_minutes=int((end-start).total_seconds()/60), days=(end.date()-start.date()).days,
        policy={k: p.get(k) for k in ("infant_months", "child_months", "companion_years", "max_people", "infants_per_companion", "infant_seat", "private_infant_seat", "quota_exception_months", "source", "reviewed_on", "body", "finance_terms")} if valid else None,
        fare_available=fare_availability(d),
        interest_bps=p.get("interest_bps"), adult_quotes=quotes, adult_quote=quotes.get(str(months)))
    return output

def counts_from(value):
    if not isinstance(value, dict) or set(value) != set(COUNT_KEYS) or any(type(n) is not int or n < 0 for n in value.values()) or not 1 <= sum(value.values()) <= 20: fail("ترکیب مسافران معتبر نیست؛ سقف فنی هر درخواست ۲۰ نفر است.")
    return dict(value)

def months_old(born, travel):
    return (travel.year-born.year)*12 + travel.month-born.month - (travel.day < born.day)

def group_for(born, travel, p):
    age = months_old(born, travel)
    return "infant" if age < p["infant_months"] else "child" if age < p["child_months"] else "adult"

def quote_journey(db, payload):
    months = payload.get("months", default_installment_months(db))
    if type(months) is not int or months not in INSTALLMENT_MONTHS: fail("دوره اقساط باید ۳، ۴، ۶، ۹ یا ۱۲ ماه باشد.")
    ids = payload.get("legs")
    if not isinstance(ids, list) or len(ids) not in {1, 2} or any(not isinstance(i, str) or len(i)>80 for i in ids) or len(set(ids)) != len(ids): fail("یک مسیر رفت و در صورت نیاز یک مسیر برگشت انتخاب کنید.")
    counts = counts_from(payload.get("counts"))
    private = payload.get("private", False)
    if type(private) is not bool or payload.get("car_transport"): fail("گزینه سفر پشتیبانی نمی‌شود.")
    rows = [related(db, i, "trains") for i in ids]
    offers = [public_offer(db, r, months) for r in rows]
    if any(o is None or o["availability"] in {"closed", "sold_out"} for o in offers): raise HTTPException(410, "این برنامه قابل درخواست نیست؛ جست‌وجو را تازه کنید.")
    if len(rows) == 2 and (rows[0].details["origin_station"] != rows[1].details["destination_station"] or rows[0].details["destination_station"] != rows[1].details["origin_station"] or moment(rows[1].details) <= moment(rows[0].details, True)): fail("برگشت باید مسیر معکوس و پس از رسیدن رفت باشد.")
    births = payload.get("birth_dates")
    if births is not None and (not isinstance(births, list) or len(births) != sum(counts.values())): fail("تاریخ تولد تمام مسافران لازم است.")
    born_dates = [calendar(v) for v in births] if births else None
    if born_dates and any(b.isoformat() > today() or b.year < 1900 for b in born_dates): fail("تاریخ تولد معتبر نیست.")
    selected_extras = payload.get("extras", {})
    if not isinstance(selected_extras, dict) or set(selected_extras)-set(ids): fail("خدمات جانبی معتبر نیست.")
    expected_types = ["adult"]*counts["adults"] + ["child"]*counts["children"] + ["infant"]*(counts["infants"]+counts["infant_seats"])
    snapshots, cash, upfront, finance_parameters, inquiry = [], 0, 0, None, False
    age_verified = bool(born_dates)
    for index, (row, offer) in enumerate(zip(rows, offers)):
        d = row.details
        policy = db.get(Catalog, d.get("policy")) if d.get("policy") else None
        valid = policy_valid(policy, d["departure"])
        age_verified = age_verified and valid
        p = policy.details if valid else {}
        inquiry |= offer["availability"] == "on_request" or not valid or not offer["adult_quote"]
        actual = counts.copy()
        passenger_groups = expected_types
        if valid:
            if sum(counts.values()) > p["max_people"]: fail("تعداد مسافران از سقف ثبت‌شده این قطار بیشتر است.")
            if counts["infant_seats"] and not p.get("infant_seat"): fail("نوزاد با جایگاه در این سرویس پشتیبانی نمی‌شود.")
            if born_dates:
                departure = calendar(d["departure"])
                passenger_groups = [group_for(b, departure, p) for b in born_dates]
                if index == 0 and passenger_groups != expected_types: fail("تاریخ تولد با گروه سنی انتخاب‌شده در مسیر رفت هماهنگ نیست.")
                actual = dict.fromkeys(COUNT_KEYS, 0)
                for i, group in enumerate(passenger_groups):
                    key = "infant_seats" if group == "infant" and i >= counts["adults"]+counts["children"]+counts["infants"] else {"adult":"adults", "child":"children", "infant":"infants"}[group]
                    actual[key] += 1
                companions = sum(months_old(b, departure) >= p["companion_years"]*12 for b in born_dates)
                if any(g != "adult" for g in passenger_groups) and not companions: fail("کودک و نوزاد به همراه با سن مقرر در قوانین این قطار نیاز دارند.")
            else: companions = counts["adults"]
            if not companions and (actual["children"]+actual["infants"]+actual["infant_seats"]): fail("برای کودک و نوزاد یک همراه واجد شرایط انتخاب کنید.")
            if p.get("infants_per_companion") and actual["infants"] > companions*p["infants_per_companion"]: fail("تعداد نوزاد بدون جایگاه از حد قانون این سرویس بیشتر است.")
        if private and not offer["private_compartment"]: fail("این واگن امکان کوپه دربست ندارد.")
        if private and p.get("private_infant_seat"):
            actual["infant_seats"] += actual["infants"]; actual["infants"] = 0
        fares = fare_availability(d)
        inquiry |= any(actual[key] and not fares[key] for key in COUNT_KEYS)
        seats = actual["adults"]+actual["children"]+actual["infant_seats"]
        beds = offer["vehicle"].get("beds") or 0
        compartments = (seats+beds-1)//beds if private and beds else 0
        occupied = compartments*beds if private else seats
        if d.get("capacity_known") and occupied > d.get("capacity", 0): raise HTTPException(409, "جایگاه کافی برای این ترکیب مسافران ثبت نشده است.")
        if private and offer["availability"] == "available" and compartments > d.get("whole_compartments", 0): raise HTTPException(409, "کوپه کامل کافی ثبت نشده است.")
        if private and not d.get("empty_fare_confirmed"): inquiry = True
        extras = selected_extras.get(row.id, [])
        if not isinstance(extras, list) or any(not isinstance(e, str) for e in extras) or len(extras) != len(set(extras)): fail("خدمات انتخابی معتبر نیست.")
        available_extras = {e["code"]: e for e in d.get("extras", [])}
        if set(extras)-set(available_extras): fail("خدمت جانبی دیگر عرضه نمی‌شود.")
        leg_cash = sum(actual[k]*(d.get(fare) or 0) for k, fare in FARE_KEYS.items()) + max(0, occupied-seats)*d.get("empty_fare", 0)
        for code in extras:
            extra = available_extras[code]
            if extra.get("payment") == "installments": leg_cash += extra["amount"]
            elif extra.get("payment") == "upfront": upfront += extra["amount"]
            else: fail("روش پرداخت خدمت جانبی مشخص نشده است.")
        cash += leg_cash
        if valid:
            parameters = (p["deposit_bps"], p["interest_bps"])
            if finance_parameters and finance_parameters != parameters: inquiry = True
            finance_parameters = parameters
        snapshots.append(dict(offer=offer, counts=actual, groups=passenger_groups, seats=seats, compartments=compartments,
            reserved_places=occupied, empty_places=max(0, occupied-seats), cash=leg_cash,
            extras=[available_extras[e] for e in extras], policy_id=policy.id if policy else None,
            policy_version=policy.version if policy else None, policy=dict(p),
            dependency_versions={record.id: record.version for record in dependencies(db, d)},
            vehicle_version=related(db,d["vehicle"],"train-vehicles").version))
    quote = None if inquiry or not finance_parameters else simple_installment_quote(cash, *finance_parameters, months=months, upfront=upfront)
    return dict(legs=snapshots, quote=quote, months=months, inquiry=bool(inquiry), counts=counts, private=private, age_verified=bool(age_verified))

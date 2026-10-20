"""Bus publication, inventory snapshots and group quotations; no supplier calls."""
import hashlib
import json
import re
from copy import deepcopy
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from fastapi import HTTPException
from sqlalchemy import select, or_
from .models import Catalog
from .finance import fail, installment_quote
from .bus_schema import SCHEMA

INSTALLMENT_MONTHS = (3, 4, 6, 9)
DEFAULT_MONTHS = 6


def installment_months(value):
    if type(value) is not int or value not in INSTALLMENT_MONTHS:
        fail("مدت اقساط اتوبوس باید ۳، ۴، ۶ یا ۹ ماه باشد.")
    return value


def instant(value, label="زمان"):
    try:
        result = datetime.fromisoformat(value)
        if result.tzinfo is None or result.utcoffset() is None: raise ValueError()
        return result.astimezone(timezone.utc)
    except (ValueError, TypeError): fail(label + " باید تاریخ و ساعت معتبر همراه اختلاف منطقه زمانی باشد.")


def integer(value, label, minimum=0, maximum=9_000_000_000_000):
    if type(value) is not int or not minimum <= value <= maximum: fail(label + " معتبر نیست.")
    return value


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()


def group_money(source, cash, travelers, seats, upfront=0, months=DEFAULT_MONTHS):
    installment_months(months)
    # Unversioned approved rows belong to the original twelve-month offer.
    # They must never silently become approved prices for a shorter term.
    final = next((row for row in source.get("final_quotes", []) if (row.get("months", 12), row["cash"], row["travelers"], row["seats"]) == (months, cash, travelers, seats)), None)
    return installment_quote(cash, source["deposit_bps"], source["interest_bps"], upfront, final["down"] if final else None, final["monthly"] if final else None, months=months, use_rounded_balance=True)


def catalog_query():
    return select(Catalog).where(or_(Catalog.kind.in_(["bus-" + k for k in SCHEMA]),
                                    (Catalog.kind == "airlines") & (Catalog.details["transport"].as_string() == "bus")))


def records(db):
    return {item.id: item for item in db.scalars(catalog_query())}


def related(rows, identifier, kind, published=True):
    item = rows.get(identifier)
    compatible = item and (item.kind == "bus-" + kind or (kind == "companies" and item.kind == "airlines" and item.details.get("transport") == "bus"))
    if not compatible or (published and item.status != "published"):
        fail("رکورد مرتبط «" + SCHEMA[kind][0] + "» منتشرشده و معتبر نیست.")
    return item


def validate(kind, details, status, rows):
    """Drafts may be incomplete; supplied typed fields must still be well-formed."""
    published = status == "published"
    for field in SCHEMA[kind][1]:
        key, typ, value = field["key"], field["type"], details.get(field["key"])
        if published and field["required"] and (value is None or value == "" or value == []): fail("«" + field["label"] + "» برای انتشار لازم است.")
        if value is None or value == "" or value == []: continue
        if typ in SCHEMA: related(rows, value, typ, published)
        if typ == "number": integer(value, field["label"])
        if typ == "select" and value not in dict(field["options"]): fail("گزینه «" + field["label"] + "» معتبر نیست.")
    if kind == "cities":
        if details.get("country") and not re.fullmatch("[A-Z]{2}", details["country"]): fail("کد دوحرفی کشور را با حروف بزرگ وارد کنید.")
        if details.get("timezone"):
            try: ZoneInfo(details["timezone"])
            except (ZoneInfoNotFoundError, ValueError): fail("منطقه زمانی شناخته‌شده نیست.")
    if kind == "layouts" and details.get("seats"):
        columns = integer(details.get("columns"), "تعداد ستون", 3, 7)
        integer(details.get("driver_column"), "ستون راننده", 1, columns)
        numbers, cells = set(), set()
        for seat in details["seats"]:
            number = seat.get("number", "")
            if not re.fullmatch(r"[A-Za-z0-9۰-۹-]{1,8}", number) or number in numbers: fail("شماره صندلی معتبر و یکتا لازم است.")
            row = integer(seat.get("row"), "ردیف", 1, 30)
            column = integer(seat.get("column"), "ستون", 1, columns)
            if (row, column) in cells: fail("دو صندلی نمی‌توانند در یک خانه قرار بگیرند.")
            numbers.add(number); cells.add((row, column))
    if kind == "policies":
        if details.get("valid_until"):
            try: date.fromisoformat(details["valid_until"])
            except ValueError: fail("تاریخ اعتبار قواعد معتبر نیست.")
        if details.get("adult_age") is not None: integer(details["adult_age"], "سن همراه", 1, 120)
        keys, ages = set(), set()
        for band in details.get("bands", []):
            low = integer(band.get("min_age"), "حداقل سن", 0, 120)
            high = integer(band.get("max_age"), "حداکثر سن", low, 120)
            if not re.fullmatch(r"[a-zA-Z0-9_-]{1,32}", band.get("key", "")) or band["key"] in keys or not band.get("label"): fail("شناسه یکتا و عنوان گروه سنی لازم است.")
            if ages.intersection(range(low, high+1)): fail("گروه‌های سنی نباید هم‌پوشانی داشته باشند.")
            if band.get("seat") not in {"yes", "no"} or band.get("companion") not in {"yes", "no"}: fail("صندلی و همراه را با yes یا no مشخص کنید.")
            integer(band.get("fare_bps"), "تعرفه", 0, 100000)
            ages.update(range(low, high+1)); keys.add(band["key"])
    if kind != "services": return
    if details.get("scope") == "domestic" and details.get("currency") not in ("IRT", "", None): fail("سرویس داخلی فقط با تومان قابل ثبت است.")
    for key in ["departure", "arrival", "deadline", "inventory_updated", "inventory_until", "price_until"]:
        if details.get(key): details[key] = instant(details[key]).isoformat()
    if details.get("arrival") and details.get("departure") and instant(details["arrival"]) <= instant(details["departure"]): fail("رسیدن باید پس از حرکت باشد؛ روز بعد و اختلاف ساعت را بررسی کنید.")
    if details.get("deadline") and details.get("departure") and instant(details["deadline"]) > instant(details["departure"]): fail("مهلت درخواست پس از حرکت نیست.")
    for key, label, minimum, maximum, default in [("max_passengers", "سقف مسافران", 1, 20, 20), ("deposit_bps", "پیش‌پرداخت (حداقل ۳۰ درصد)", 3000, 10000, 3000), ("interest_bps", "سود ماهانه", 0, 10000, 600)]:
        if details.get(key) is None: details[key] = default
        integer(details[key], label, minimum, maximum)
    if not published: return
    origin = related(rows, details["origin"], "terminals")
    destination = related(rows, details["destination"], "terminals")
    origin_city = related(rows, origin.details["city"], "cities")
    destination_city = related(rows, destination.details["city"], "cities")
    if origin_city.id == destination_city.id: fail("شهر مبدأ و مقصد باید متفاوت باشند.")
    if details["scope"] == "domestic" and {origin_city.details["country"], destination_city.details["country"]} != {"IR"}: fail("مسیر داخلی باید در ایران باشد.")
    if details["scope"] == "international" and origin_city.details["country"] == destination_city.details["country"]: fail("برای مسیر خارجی، کشور مبدأ و مقصد باید متفاوت باشند.")
    for key, terminal in [("boarding", origin), ("alighting", destination)]:
        if details.get(key) and related(rows, details[key], "points").details["terminal"] != terminal.id: fail("محل سوارشدن یا پیاده‌شدن به پایانه انتخاب‌شده تعلق ندارد.")
    if details.get("inventory") == "snapshot":
        layout = related(rows, details.get("layout"), "layouts")
        if not all(details.get(k) for k in ["inventory_source", "inventory_updated", "inventory_until"]): fail("منبع و زمان به‌روزرسانی و اعتبار موجودی لازم است.")
        if instant(details["inventory_until"]) <= instant(details["inventory_updated"]): fail("اعتبار موجودی باید پس از به‌روزرسانی باشد.")
        numbers = {seat["number"] for seat in layout.details["seats"]}
        states = details.get("seat_states", [])
        if len(states) != len(numbers) or {s.get("number") for s in states} != numbers or any(s.get("status") not in {"free", "reserved", "blocked"} for s in states): fail("وضعیت تک‌تک صندلی‌های الگو را دقیقاً یک بار وارد کنید.")
        if details.get("capacity") is not None and details["capacity"] != sum(s["status"] == "free" for s in states): fail("ظرفیت با تعداد صندلی‌های آزاد یکسان نیست.")
    extra_keys = set()
    for extra in details.get("extras", []):
        if not re.fullmatch(r"[a-zA-Z0-9_-]{1,32}", extra.get("key", "")) or extra["key"] in extra_keys or not extra.get("label"): fail("شناسه یکتا و عنوان خدمت جانبی لازم است.")
        integer(extra.get("amount"), "مبلغ خدمت جانبی")
        if extra.get("financed") not in {"yes", "no"}: fail("مشمول اقساط بودن خدمت جانبی را مشخص کنید.")
        extra_keys.add(extra["key"])
    final_keys = set()
    for final in details.get("final_quotes", []):
        for key in ["cash", "down", "monthly"]: integer(final.get(key), "مبلغ مصوب گروه", 1)
        integer(final.get("travelers"), "تعداد نفر گروه مصوب", 1, details["max_passengers"])
        integer(final.get("seats"), "صندلی گروه مصوب", 0, final["travelers"])
        months = final.get("months", 12)
        if type(months) is not int or months not in (*INSTALLMENT_MONTHS, 12): fail("مدت مبلغ مصوب معتبر نیست.")
        if months in INSTALLMENT_MONTHS and not (final["cash"]*3000+5000)//10000 <= final["down"] <= final["cash"]:
            fail("پیش‌پرداخت مصوب باید حداقل ۳۰ درصد و حداکثر برابر مبلغ نقدی باشد.")
        identifier = (months, final["cash"], final["travelers"], final["seats"])
        if identifier in final_keys: fail("برای این ترکیب گروه دو مبلغ مصوب ثبت شده است.")
        final_keys.add(identifier)
        installment_quote(final["cash"], final_down=final["down"], final_monthly=final["monthly"], months=months)
    if details.get("availability") == "available" and not all(details.get(k) for k in ["cash_price", "price_source", "price_until", "policy"]): fail("قابل درخواست با قیمت مشخص نیازمند نرخ، منبع، اعتبار و قواعد مسافر است؛ برای اطلاعات ناقص «نیازمند استعلام» را انتخاب کنید.")


def public_offer(item, rows, clock=None):
    clock = clock or datetime.now(timezone.utc)
    if item.kind != "bus-services" or item.status != "published": return None
    d = deepcopy(item.details)
    try:
        validate("services", d, "published", rows)
        if instant(d["departure"]) <= clock: return None
        def ref(key, kind): return related(rows, d[key], kind)
        company = ref("company", "companies")
        origin, destination = ref("origin", "terminals"), ref("destination", "terminals")
        oc, dc = related(rows, origin.details["city"], "cities"), related(rows, destination.details["city"], "cities")
        vehicle = ref("vehicle", "types") if d.get("vehicle") else None
        policy = ref("policy", "policies") if d.get("policy") else None
        depart_date = instant(d["departure"]).astimezone(ZoneInfo(oc.details["timezone"])).date().isoformat()
        policy_valid = bool(policy and policy.details.get("source") and policy.details.get("valid_until", "") >= depart_date)
        price_valid = bool(d.get("cash_price") and d.get("price_source") and d.get("price_until") and instant(d["price_until"]) > clock)
        inventory_valid = bool(d.get("inventory_source") and d.get("inventory_until") and d.get("inventory_updated") and instant(d["inventory_updated"]) <= clock < instant(d["inventory_until"]))
        seat_mode = d.get("inventory") == "snapshot" and inventory_valid and policy_valid and policy.details.get("seat_restrictions") == "none"
        layout = ref("layout", "layouts") if seat_mode else None
        availability = d["availability"]
        if d.get("deadline") and instant(d["deadline"]) <= clock: availability = "closed"
        elif availability == "available" and (not price_valid or not policy_valid or (d["inventory"] == "snapshot" and not seat_mode)): availability = "on_request"
        capacity = (sum(s["status"] == "free" for s in d["seat_states"]) if seat_mode else d.get("capacity")) if inventory_valid else None
        if capacity == 0 and availability != "closed": availability = "sold_out"
        def place(terminal, city):
            return dict(id=terminal.id, title=terminal.title, address=terminal.details["address"], city_id=city.id, city=city.title, timezone=city.details["timezone"], country=city.details["country"], province=city.details.get("province", ""))
        def point(key):
            p = ref(key, "points") if d.get(key) else None
            return dict(id=p.id, title=p.title, address=p.details["address"]) if p else None
        result = dict(id=item.id, title=item.title, interest_bps=d.get("interest_bps"), discovery_image=d.get("discovery_image", ""), featured=d.get("featured") == "yes", scope=d["scope"], company=dict(id=company.id, title=company.title, image=company.details.get("image", "")), vehicle=dict(id=vehicle.id, title=vehicle.title, **vehicle.details) if vehicle else None,
                      origin=place(origin, oc), destination=place(destination, dc), boarding=point("boarding"), alighting=point("alighting"), departure=d["departure"], departure_date=depart_date,
                      arrival=d.get("arrival"), arrival_approximate=d.get("arrival_approximate") == "yes", duration_minutes=d.get("duration_minutes"), availability=availability, capacity=capacity,
                      inventory_mode="snapshot" if seat_mode else "manual", inventory_updated=d.get("inventory_updated") if inventory_valid else None, inventory_until=d.get("inventory_until") if inventory_valid else None,
                      layout=layout.details if layout else None, seat_states=d.get("seat_states", []) if seat_mode else [], max_passengers=d["max_passengers"],
                      policy=dict(id=policy.id, version=policy.version, **policy.details) if policy_valid else None, currency=d["currency"],
                      unit_quote=group_money(d, d["cash_price"], 1, 1) if price_valid and policy_valid else None,
                      installment_quotes={str(months):group_money(d, d["cash_price"], 1, 1, months=months) if price_valid and policy_valid else None for months in INSTALLMENT_MONTHS},
                      extras=d.get("extras", []) if price_valid else [], amenities=[s.strip() for s in d.get("amenities", "").splitlines() if s.strip()],
                      terms={k:d.get(k, "") for k in ["baggage", "prohibited", "attendance", "refund", "change", "no_show", "cancellation", "international_terms", "description", "border_note"]}, stops=d.get("stops", []))
        # Include every dependent record revision, even when its public text is unchanged.
        dependencies = {item.id:item.version, company.id:company.version, origin.id:origin.version, destination.id:destination.version, oc.id:oc.version, dc.id:dc.version}
        for key, typ in [("policy", "policies"), ("layout", "layouts"), ("vehicle", "types"), ("boarding", "points"), ("alighting", "points")]:
            if d.get(key): dependencies[d[key]] = related(rows, d[key], typ).version
        result["revision"] = digest(dict(data=result, dependencies=dependencies, pricing={k:d.get(k) for k in ["cash_price", "deposit_bps", "interest_bps", "price_until", "final_quotes"]}))
        return result
    except (HTTPException, KeyError, TypeError, ValueError):
        return None


def age_on(born, on):
    try:
        birth = date.fromisoformat(born)
        departure = date.fromisoformat(on)
    except (ValueError, TypeError): fail("تاریخ تولد معتبر نیست.")
    if birth > datetime.now(timezone.utc).date() or birth.year < 1900: fail("تاریخ تولد معتبر نیست.")
    return departure.year-birth.year-((departure.month, departure.day) < (birth.month, birth.day))


def quote(offer, source, passengers, extras, months=DEFAULT_MONTHS):
    installment_months(months)
    if not isinstance(passengers, list) or not 1 <= len(passengers) <= min(20, offer["max_passengers"]) or any(not isinstance(p, dict) for p in passengers): fail("تعداد و اطلاعات مسافران معتبر نیست.")
    if not isinstance(extras, list) or any(not isinstance(key, str) for key in extras) or len(set(extras)) != len(extras): fail("خدمات جانبی معتبر نیست.")
    valid_extras = {row["key"]:row for row in offer["extras"]}
    if any(key not in valid_extras for key in extras): fail("خدمت جانبی انتخاب‌شده در این سرویس ارائه نمی‌شود.")
    policy = offer["policy"]
    ages = [age_on(p.get("birth_date"), offer["departure_date"]) for p in passengers]
    bands = [next((b for b in policy["bands"] if b["min_age"] <= age <= b["max_age"]), None) if policy else None for age in ages]
    known = bool(policy and all(bands) and offer["unit_quote"])
    needs = [b["seat"] == "yes" if b else p.get("needs_seat", True) for b, p in zip(bands, passengers)]
    if any(type(n) is not bool for n in needs): fail("نیاز هر مسافر به صندلی مشخص شود.")
    if policy:
        dependents = sum(bool(b and b["companion"] == "yes") for b in bands)
        adults = sum(age >= policy["adult_age"] for age in ages)
        if dependents and not adults: fail("طبق قواعد این سرویس، همراه واجد شرایط لازم است.")
        ratio = policy.get("max_dependents")
        if ratio is not None and dependents > adults * ratio: fail("تعداد مسافران نیازمند همراه با قواعد شرکت سازگار نیست.")
    seats = sum(needs)
    if offer["capacity"] is not None and seats > offer["capacity"]: raise HTTPException(409, "تعداد صندلی درخواستی از ظرفیت معتبر اعلام‌شده بیشتر است.")
    lines = []
    cash = 0
    for index, band in enumerate(bands):
        amount = (source["cash_price"] * band["fare_bps"] + 5000)//10000 if known else None
        if amount is not None: cash += amount
        lines.append(dict(index=index, label=band["label"] if band else "نیازمند بررسی شرایط", needs_seat=needs[index], cash=amount))
    selected = [valid_extras[key] for key in extras]
    upfront = sum(e["amount"] for e in selected if e["financed"] == "no")
    cash += sum(e["amount"] for e in selected if e["financed"] == "yes")
    money = group_money(source, cash, len(passengers), seats, upfront, months) if known else None
    result = dict(revision=offer["revision"], currency=offer["currency"], months=months, travelers=len(passengers), seats=seats, lines=lines, extras=selected, money=money, inquiry=not known or offer["availability"] == "on_request")
    result["token"] = digest(result)
    return result

"""Authoritative configurable tour combinations; no inferred tariffs or FX."""
import hashlib
import json
import re
from datetime import date, datetime
from zoneinfo import ZoneInfo
from fastapi import HTTPException
from .models import Catalog, now
from .finance import fail
from .flight_pricing import FLIGHT_PERIODS, MAX_AMOUNT, flight_plans
from .exchange import deposit, conversion, settlement
from .catalog_reads import related_records
from .tour_expiry import current_tour_details

IDENTIFIER = re.compile(r"[A-Za-z0-9_-]{1,100}")
STATES = {"available", "on_request", "sold_out", "closed"}


def today():
    return datetime.now(ZoneInfo("Asia/Tehran")).date().isoformat()


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()


def amount(value, positive=False):
    if type(value) is not int or not (1 if positive else 0) <= value <= MAX_AMOUNT:
        fail("مبلغ یا ظرفیت تور باید عدد صحیح و در محدوده مجاز باشد.")
    return value


def calendar(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        fail("تاریخ گزینه تور معتبر نیست.")
    try:
        return date.fromisoformat(value)
    except ValueError:
        fail("تاریخ گزینه تور معتبر نیست.")


def rows(details, key):
    value = details.get(key, [])
    if not isinstance(value, list) or len(value) > 200 or any(not isinstance(row, dict) for row in value):
        fail("ردیف‌های گزینه تور معتبر نیستند.")
    ids = [row.get("external_id") for row in value]
    if any(not isinstance(identifier, str) or not IDENTIFIER.fullmatch(identifier) for identifier in ids) or len(set(ids)) != len(ids):
        fail("شناسه هر نوبت و گزینه باید یکتا و فقط شامل حروف انگلیسی، عدد، خط تیره یا زیرخط باشد.")
    return value


def visible(row, day):
    deadline = row.get("booking_deadline") or ""
    return row.get("availability", "on_request") not in {"sold_out", "closed"} and row.get("departure", day) >= day and (not deadline or deadline >= day)


def validate_configuration(db, details, currency, published=True):
    """Also runs on reads so old/imported malformed records cannot yield prices."""
    _related = related_records(db, [details])
    if details.get("price_mode") == "dated":
        from .dated_tours import validate
        return validate(db, details, published)
    if details.get("price_mode") != "configurable":
        return
    scope = details.get("scope")
    if scope not in {"domestic", "international"} or currency not in ({"IRT"} if scope == "domestic" else {"USD", "EUR"}):
        fail("تور داخلی باید تومانی و تور خارجی دلاری یا یورویی باشد.")
    deposit, interest = details.get("deposit_percent"), details.get("monthly_interest_percent")
    if type(deposit) is not int or not 1 <= deposit <= 99 or type(interest) is not int or not 0 <= interest <= 100:
        fail("درصد پیش‌پرداخت یا سود ماهانه تور معتبر نیست.")
    if str(details.get("default_months", "12")) not in {str(n) for n in FLIGHT_PERIODS}:
        fail("دوره پیش‌فرض اقساط تور معتبر نیست.")
    amount(details.get("service_amount", 0))
    visa_mode = details.get("visa_mode", "not_required" if scope == "domestic" else "inquiry")
    visa_amount = amount(details.get("visa_amount", 0))
    if visa_mode not in {"not_required", "included", "separate", "inquiry"} or (scope == "domestic" and (visa_mode != "not_required" or visa_amount)):
        fail("وضعیت ویزای تور معتبر نیست.")
    if visa_mode != "separate" and visa_amount or visa_mode == "separate" and not visa_amount:
        fail("مبلغ ویزا فقط در حالت هزینه جدا و بیشتر از صفر ثبت می‌شود.")
    if published:
        if not details.get("price_basis") or not details.get("price_source"):
            fail("مبنای نرخ و مرجع داخلی قیمت تور را کامل کنید.")
        calendar(details.get("price_valid_until"))
    departures = {row["external_id"]: row for row in rows(details, "departures")}
    transports = {row["external_id"]: row for row in rows(details, "transport_options")}
    hotels = rows(details, "hotel_options")
    if published and (not departures or not transports or not hotels):
        fail("برای تور انتخابی حداقل یک نوبت، یک رفت‌وبرگشت و یک نرخ هتل لازم است.")
    for row in departures.values():
        if calendar(row.get("return_date")) <= calendar(row.get("departure")):
            fail("برگشت تور باید پس از روز رفت باشد.")
        if row.get("booking_deadline") and calendar(row["booking_deadline"]) > calendar(row["departure"]):
            fail("مهلت درخواست پس از تاریخ حرکت نیست.")
    for row in list(departures.values()) + list(transports.values()) + hotels:
        if row.get("availability", "on_request") not in STATES:
            fail("وضعیت عرضه گزینه تور معتبر نیست.")
        amount(row.get("capacity", 0))
    for row in transports.values():
        if row.get("departure_id") not in departures or row.get("transport") not in {"flight", "train", "bus"} or not row.get("title"):
            fail("نوبت، نوع وسیله و عنوان رفت‌وبرگشت تور را کامل کنید.")
        if details.get("transport") in {"flight", "train", "bus"} and row["transport"] != details["transport"]:
            fail("برای چند نوع وسیله، شیوه سفر تور را ترکیبی انتخاب کنید.")
        amount(row.get("amount"), True)
        for key in ("outbound_time", "outbound_arrival_time", "return_time", "return_arrival_time"):
            value = row.get(key, "")
            if value and (not isinstance(value, str) or not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?", value)):
                fail("ساعت رفت یا برگشت تور معتبر نیست.")
        for key in ("carrier_id", "return_carrier_id"):
            identifier = row.get(key) or row.get("carrier_id")
            carrier = db.get(Catalog, identifier) if isinstance(identifier, str) and identifier else None
            if not carrier or carrier.kind != "airlines" or carrier.details.get("transport", "flight") != row["transport"] or published and carrier.status != "published":
                fail("شرکت رفت و برگشت باید منتشرشده و متناسب با وسیله انتخابی باشد.")
    for row in hotels:
        departure = departures.get(row.get("departure_id"))
        if not departure:
            fail("نرخ هتل باید به نوبت معتبر همین تور متصل باشد.")
        if row.get("transport_id") and (row["transport_id"] not in transports or transports[row["transport_id"]]["departure_id"] != row["departure_id"]):
            fail("محدودیت رفت‌وبرگشت هتل باید متعلق به همان نوبت باشد.")
        hotel = db.get(Catalog, row.get("hotel_id")) if isinstance(row.get("hotel_id"), str) else None
        if not hotel or hotel.kind != "hotels" or hotel.id not in details.get("hotels", []) or hotel.details.get("scope") != scope or published and hotel.status != "published":
            fail("هتل نرخ باید منتشرشده، از هتل‌های همین تور و هم‌محدوده با تور باشد.")
        if hotel.details.get("destination") and details.get("destination") and hotel.details["destination"] != details["destination"]:
            fail("مقصد هتل با مقصد تور یکسان نیست.")
        if scope == "international" and hotel.details.get("country") and details.get("country") and hotel.details["country"] != details["country"]:
            fail("کشور هتل با کشور تور یکسان نیست.")
        amount(row.get("amount"), True)
        nights = amount(row.get("nights"), True)
        if nights > (calendar(departure["return_date"]) - calendar(departure["departure"])).days or not row.get("room"):
            fail("تعداد شب و نوع اتاق نرخ هتل را متناسب با نوبت کامل کنید.")


def require_tour(db, identifier):
    if not isinstance(identifier, str) or not IDENTIFIER.fullmatch(identifier):
        raise HTTPException(404, "تور پیدا نشد.")
    tour = db.get(Catalog, identifier)
    if not tour or tour.kind != "tours" or tour.status != "published" or tour.details.get("scope") not in {"domestic", "international"}:
        raise HTTPException(404, "تور پیدا نشد یا دیگر منتشر نیست.")
    return tour


def configuration(db, tour):
    _related = related_records(db, [tour.details])
    if tour.details.get("price_mode") == "dated":
        from .dated_tours import configuration as dated_configuration
        return dated_configuration(db, tour)
    details, day = tour.details, today()
    mode = "configurable" if details.get("price_mode") == "configurable" else "legacy"
    if mode == "configurable":
        validate_configuration(db, details, tour.currency)
        details = current_tour_details(details, now())
    base = dict(id=tour.id, title=tour.title, version=tour.version, scope=details["scope"], mode=mode, currency=tour.currency,
                default_months=int(details.get("default_months", 12)) if mode == "configurable" else 12,
                months=list(FLIGHT_PERIODS) if mode == "configurable" else [12], price_basis=details.get("price_basis", ""),
                valid_until=details.get("price_valid_until", ""), visa=dict(mode=details.get("visa_mode", "not_required" if details["scope"] == "domestic" else "inquiry"), amount=details.get("visa_amount", 0)),
                departures=[], transports=[], hotels=[])
    if mode == "legacy":
        return base
    if details["price_valid_until"] < day:
        raise HTTPException(410, "اعتبار قیمت این تور گذشته است؛ برای نرخ جدید با کارشناس تماس بگیرید.")
    def supply(row):
        capacity = row.get("capacity", 0)
        return dict(availability="on_request" if not capacity else row.get("availability", "on_request"), capacity=capacity or None)
    for row in details["departures"]:
        if visible(row, day):
            base["departures"].append(dict(id=row["external_id"], date=row["departure"], return_date=row["return_date"], **supply(row)))
    departure_ids = {row["id"] for row in base["departures"]}
    for row in details["transport_options"]:
        if row["departure_id"] not in departure_ids or not visible(row, day):
            continue
        carrier, return_carrier = db.get(Catalog, row["carrier_id"]), db.get(Catalog, row.get("return_carrier_id") or row["carrier_id"])
        base["transports"].append(dict(id=row["external_id"], departure_id=row["departure_id"], transport=row["transport"], title=row["title"],
            carrier=carrier.title, return_carrier=return_carrier.title, amount=row["amount"], **supply(row),
            **{key: row.get(key, "") for key in ("outbound_number", "outbound_time", "outbound_arrival_time", "return_number", "return_time", "return_arrival_time")}))
    for row in details["hotel_options"]:
        if row["departure_id"] not in departure_ids or not visible(row, day):
            continue
        hotel = db.get(Catalog, row["hotel_id"])
        stars = hotel.details.get("stars", 0)
        if type(stars) is not int or not 0 <= stars <= 5:
            stars = 0
        base["hotels"].append(dict(id=row["external_id"], departure_id=row["departure_id"], transport_id=row.get("transport_id", ""), hotel_id=hotel.id,
            title=hotel.title, image=hotel.details.get("image", ""), stars=stars, room=row["room"], board=row.get("board", ""),
            nights=row["nights"], amount=row["amount"], **supply(row)))
    return base


def quote(db, tour, selection):
    if tour.details.get("price_mode") == "dated":
        from .dated_tours import quote as dated_quote
        return dated_quote(db, tour, selection, settle=True)
    config = configuration(db, tour)
    if config["mode"] != "configurable":
        raise HTTPException(409, "این تور هنوز نرخ انتخابی ندارد؛ قیمت آن باید استعلام شود.")
    travelers, months = selection.get("travelers", 1), selection.get("installment_months", config["default_months"])
    if type(travelers) is not int or not 1 <= travelers <= 9 or type(months) is not int or months not in FLIGHT_PERIODS:
        fail("تعداد مسافر یا دوره اقساط معتبر نیست.")
    departure = next((row for row in config["departures"] if row["id"] == selection.get("departure_id")), None)
    transport = next((row for row in config["transports"] if row["id"] == selection.get("transport_id")), None)
    hotel = next((row for row in config["hotels"] if row["id"] == selection.get("hotel_option_id")), None)
    if not departure or not transport or not hotel or transport["departure_id"] != departure["id"] or hotel["departure_id"] != departure["id"] or hotel["transport_id"] and hotel["transport_id"] != transport["id"]:
        raise HTTPException(409, "تاریخ، رفت‌وبرگشت و هتل انتخابی با هم قابل ارائه نیستند؛ دوباره انتخاب کنید.")
    if any(row["capacity"] is not None and travelers > row["capacity"] for row in (departure, transport, hotel)):
        raise HTTPException(409, "ظرفیت اعلام‌شده برای تعداد مسافران انتخابی کافی نیست.")
    if config["visa"]["mode"] == "inquiry":
        raise HTTPException(409, "هزینه ویزای این تور نیازمند استعلام است؛ جمع قیمت پس از تعیین آن نمایش داده می‌شود.")
    breakdown = dict(hotel=hotel["amount"], transport=transport["amount"], services=tour.details.get("service_amount", 0), visa=config["visa"]["amount"])
    cash = amount(sum(breakdown.values()), True)
    breakdown["cash_price"] = cash
    percent = deposit(selection.get("deposit_percent"), tour.details["deposit_percent"])
    plan = next(p for p in flight_plans(dict(cash_price=cash, deposit_percent=percent, monthly_interest_percent=tour.details["monthly_interest_percent"])) if p["months"] == months)
    person = dict(cash_price=cash, **{key: plan[key] for key in ("down_payment", "monthly_installment", "price")})
    total = {key: amount(value * travelers, True) for key, value in person.items()}
    result = dict(tour_id=tour.id, version=tour.version, currency=tour.currency, departure=departure, transport=transport, hotel=hotel,
                  travelers=travelers, installment_months=months, price_basis=config["price_basis"], valid_until=config["valid_until"],
                  availability="available" if all(row["availability"] == "available" for row in (departure, transport, hotel)) else "on_request",
                  breakdown=breakdown, per_person=person, total=total, deposit_percent=percent,
                  exchange=conversion(db, tour.currency), settlement=None)
    if result["exchange"]:
        result["settlement"] = settlement(db, cash * travelers, tour.currency, percent, tour.details["monthly_interest_percent"], months)
        if tour.currency == "IRT":
            result["settlement"].update(cash=total["cash_price"], down_payment=total["down_payment"], monthly_installment=total["monthly_installment"], total=total["price"])
    if selection.get("deposit_amount") is not None and not result["settlement"]: fail("ابتدا نرخ تبدیل به تومان باید ثبت شود.")
    if result["settlement"]:
        from .deposit_amounts import quote as amount_quote, bounds
        low, high = bounds(result["settlement"]["cash"])
        selected_down = selection.get("deposit_amount")
        if selected_down is None and not low <= result["settlement"]["down_payment"] <= high:
            selected_down = max(low, min(high, result["settlement"]["down_payment"]))
        if selected_down is not None:
            result["settlement"].update(amount_quote(result["settlement"]["cash"], selected_down, tour.details["monthly_interest_percent"] * 100, months))
        if selection.get("deposit_amount") is not None: result["deposit_amount"] = selected_down
    # Include linked versions in the fingerprint, but never publish internal sources.
    linked_ids = [hotel["hotel_id"]]
    selected_transport = next(row for row in tour.details["transport_options"] if row["external_id"] == transport["id"])
    linked_ids += [selected_transport["carrier_id"], selected_transport.get("return_carrier_id") or selected_transport["carrier_id"]]
    result["fingerprint"] = digest({"quote": result, "links": [(identifier, db.get(Catalog, identifier).version) for identifier in sorted(set(linked_ids))]})
    return result


def starting_plan(db, tour):
    """Cheapest complete 12-month offer, same currency, never a Cartesian false price."""
    config = configuration(db, tour)
    if config["mode"] != "configurable" or config["visa"]["mode"] == "inquiry":
        return None
    candidates = []
    for hotel in config["hotels"]:
        eligible = [transport for transport in config["transports"] if transport["departure_id"] == hotel["departure_id"] and (not hotel["transport_id"] or hotel["transport_id"] == transport["id"])]
        if eligible:
            transport = min(eligible, key=lambda row: row["amount"])
            candidates.append((hotel["amount"] + transport["amount"], hotel, transport))
    if not candidates:
        return None
    _, hotel, transport = min(candidates, key=lambda row: row[0])
    return quote(db, tour, dict(departure_id=hotel["departure_id"], transport_id=transport["id"], hotel_option_id=hotel["id"], installment_months=12, travelers=1))["per_person"]

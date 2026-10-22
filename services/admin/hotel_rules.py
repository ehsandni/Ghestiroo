"""Explicit per-room/night offers and authoritative stay quotations."""
import re
from datetime import date, datetime, timedelta, timezone
from fastapi import HTTPException
from .finance import fail, installment_quote, INSTALLMENT_MONTHS

def today():
    return datetime.now(timezone(timedelta(hours=3, minutes=30))).date()

def calendar(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        fail("تاریخ معتبر انتخاب کنید.")
    try: return date.fromisoformat(value)
    except ValueError: fail("تاریخ معتبر انتخاب کنید.")

def count(value, lower, upper, label):
    if type(value) is not int or not lower <= value <= upper:
        fail(label + " معتبر نیست.")
    return value

def stay_values(checkin="", checkout="", rooms=1, guests=2):
    count(rooms, 1, 5, "تعداد اتاق"); count(guests, rooms, 20, "تعداد مهمان")
    nights = 1
    if checkin or checkout:
        start, end = calendar(checkin), calendar(checkout)
        nights = (end-start).days
        if start < today() or not 1 <= nights <= 30:
            fail("ورود از امروز به بعد و اقامت بین ۱ تا ۳۰ شب انتخاب کنید.")
    return dict(checkin=checkin, checkout=checkout, rooms=rooms, guests=guests, nights=nights)

def validate_hotel(details, values):
    rows = details.get("room_offers", [])
    if not rows: return
    count(details.get("deposit_percent"), 1, 99, "درصد پیش‌پرداخت")
    count(details.get("monthly_interest_percent"), 0, 100, "درصد سود")
    identifiers = set()
    for row in rows:
        identifier = row.get("external_id", "")
        if not re.fullmatch(r"[a-zA-Z0-9-]{1,80}", identifier) or identifier in identifiers:
            fail("هر طرح اتاق باید شناسه انگلیسی یکتا داشته باشد.")
        identifiers.add(identifier)
        if not row.get("room"): fail("نام اتاق الزامی است.")
        count(row.get("occupancy"), 1, 20, "ظرفیت مهمان اتاق")
        count(row.get("rooms_available"), 0, 10000, "تعداد اتاق موجود")
        if row.get("availability") == "available" and not row.get("rooms_available"):
            fail("برای اتاق قابل درخواست، تعداد اتاق موجود را ثبت کنید.")
        if calendar(row.get("starts")) >= calendar(row.get("ends")):
            fail("پایان بازه اتاق باید پس از شروع باشد.")
        if row.get("currency") not in ({"IRT"} if details.get("scope") == "domestic" else {"IRT", "USD", "EUR", "TRY"}):
            fail("نرخ هتل داخلی باید به تومان باشد.")
        if row.get("nightly_price"):
            calendar(row.get("valid_until"))
            if values.get("status") == "published" and not details.get("price_source"):
                fail("مرجع قیمت اتاق‌ها را ثبت کنید.")
            plans_for(row, details, 1, 1)
        elif row.get("availability") == "available":
            fail("برای اتاق بدون قیمت، وضعیت نیازمند استعلام را انتخاب کنید.")

def plans_for(row, details, nights, rooms):
    cash = count(row.get("nightly_price"), 1, 9_000_000_000_000, "قیمت اتاق") * nights * rooms
    deposit = count(details.get("deposit_percent"), 1, 99, "درصد پیش‌پرداخت")
    interest = count(details.get("monthly_interest_percent"), 0, 100, "درصد سود")
    result = []
    for months in INSTALLMENT_MONTHS:
        quote = installment_quote(cash, deposit*100, interest*100, months=months)
        if not quote["down_payment"] or not quote["monthly_installment"]: fail("مبلغ اقساط معتبر نیست.")
        result.append({**quote, "interest_bps": interest * 100})
    return result

def public_rooms(details, stay):
    result = []
    for row in details.get("room_offers", []):
        try:
            start, end = calendar(row.get("starts")), calendar(row.get("ends"))
            if end <= today(): continue
            if stay["checkin"] and not start.isoformat() <= stay["checkin"] < end.isoformat(): continue
            if stay["checkout"] and not start.isoformat() < stay["checkout"] <= end.isoformat(): continue
            if row.get("occupancy", 0)*stay["rooms"] < stay["guests"]: continue
            state = row.get("availability")
            enough = state == "on_request" or (state == "available" and row.get("rooms_available", 0) >= stay["rooms"])
            plans = []
            if enough and row.get("nightly_price") and row.get("valid_until", "") >= today().isoformat() and details.get("price_source"):
                plans = plans_for(row, details, stay["nights"], stay["rooms"])
            result.append({key: row.get(key, "") for key in ("external_id", "room", "board", "occupancy", "starts", "ends", "currency", "bed", "area", "amenities", "conditions", "refund_rules", "valid_until")} | {
                "availability": state if enough else "sold_out", "plans": plans,
                "requestable": enough,
            })
        except (HTTPException, TypeError, ValueError):
            # A malformed legacy row must not become a priced public offer.
            continue
    return result

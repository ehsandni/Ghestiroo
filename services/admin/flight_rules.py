"""Flight quotation rules, independent of contract and settlement currency."""
from datetime import date, datetime, timedelta, timezone
from .finance import fail
from .catalog_form_rules import field_fail
from fastapi import HTTPException
from .flight_pricing import flight_plans, DEFAULT_FLIGHT_MONTHS

MAX_AMOUNT = 9_000_000_000_000


def validate_flight(details, values):
    if details.get("transport") != "flight":
        details.pop("installment_months", None)
        return
    currency = values.get("currency", "IRT")
    if currency not in {"IRT", "USD", "EUR"}:
        field_fail("currency","واحد پول پرواز باید تومان، دلار یا یورو باشد.")
    if details.get("scope") == "domestic" and currency != "IRT":
        field_fail("currency","مبالغ پرواز داخلی را به تومان وارد کنید؛ تغییر واحد پول بدون تبدیل مبلغ انجام نمی‌شود.")
    down, monthly = details.get("down_payment", 0), details.get("monthly_installment", 0)
    if details.get("cash_price"):
        base = next(plan for plan in flight_plans(details) if plan["months"] == DEFAULT_FLIGHT_MONTHS)
        down, monthly = base["down_payment"], base["monthly_installment"]
        details.update(down_payment=down, monthly_installment=monthly, installment_months=DEFAULT_FLIGHT_MONTHS)
    else:
        if values.get("status") == "published" and (down <= 0 or monthly <= 0):
            field_fail("cash_price","قیمت نقدی برای طرح‌های انتخابی، یا مبالغ طرح قدیمی ۱۲ماهه را وارد کنید.")
        details["installment_months"] = 12
    total = down + details["installment_months"] * monthly
    if total > MAX_AMOUNT:
        field_fail("cash_price","جمع مبلغ اقساط از سقف مجاز بیشتر است.")
    # Always recompute on the server, including spreadsheet submissions.
    values["price"] = total
    departure = details.get("departure", "")
    for key in ("booking_deadline", "price_valid_until"):
        if details.get(key) and departure and details[key] > departure:
            field_fail(key,"اعتبار قیمت و مهلت درخواست نباید پس از تاریخ حرکت باشند.")
    if details.get("stops", 0) > 8 or details.get("return_stops", 0) > 8:
        field_fail("stops","تعداد توقف هر مسیر باید بین صفر تا هشت باشد.")
    if details.get("stops") and not details.get("stop_description"):
        field_fail("stop_description","فرودگاه و مدت توقف پرواز رفت را بنویسید.")
    if details.get("return_stops") and not details.get("return_stop_description"):
        field_fail("return_stop_description","فرودگاه و مدت توقف پرواز برگشت را بنویسید.")
    if details.get("trip_type") == "round-trip":
        if details.get("return_date") and departure and details["return_date"] < (details.get("arrival_date") or departure):
            field_fail("return_date","پرواز برگشت نباید پیش از رسیدن پرواز رفت باشد.")
        if details.get("return_arrival_date") and details.get("return_date") and details["return_arrival_date"] < details["return_date"]:
            field_fail("return_arrival_date","تاریخ رسیدن برگشت نباید پیش از حرکت برگشت باشد.")
        if details.get("scope") == "domestic":
            if details.get("return_arrival_date") == details.get("return_date") and details.get("return_arrival") and details.get("return_time") and details["return_arrival"] < details["return_time"]:
                field_fail("return_arrival","ساعت رسیدن برگشت نباید پیش از حرکت آن باشد.")
            if details.get("return_date") == (details.get("arrival_date") or departure) and details.get("return_time") and details.get("arrival") and details["return_time"] < details["arrival"]:
                fail("ساعت برگشت نباید پیش از رسیدن پرواز رفت باشد.")


def flight_is_publishable(record, at=None):
    """Hide legacy/incomplete, closed and expired offers; never invent payment terms."""
    from .ticket_lifecycle import departure_cutoff, local_departure_cutoff
    clock = at or datetime.now(timezone.utc)
    cutoff = departure_cutoff(record)
    if cutoff is not None and cutoff <= clock:
        return False
    details = record.details
    if details.get("transport") != "flight":
        return True
    today = clock.astimezone(timezone(timedelta(hours=3, minutes=30))).date().isoformat()
    down, monthly = details.get("down_payment"), details.get("monthly_installment")
    if not all(type(amount) is int and 0 < amount <= MAX_AMOUNT for amount in (down, monthly)):
        return False
    try:
        plans = flight_plans(details)
    except HTTPException:
        return False
    base = next((p for p in plans if p["months"] == details.get("installment_months")), None)
    if not base or record.price != base["price"] or down != base["down_payment"] or monthly != base["monthly_installment"]:
        return False
    if record.currency not in ({"IRT"} if details.get("scope") == "domestic" else {"IRT", "USD", "EUR"}):
        return False
    if details.get("availability") in {"closed", "sold_out"}:
        return False
    if details.get("trip_type") == "round-trip" and details.get("return_date"):
        returning = local_departure_cutoff(details["return_date"], details.get("return_time"))
        if returning is not None and returning <= clock:
            return False
    for key in ("departure", "booking_deadline", "price_valid_until"):
        value = details.get(key)
        if key == "departure" and not value:
            return False
        if value:
            try:
                if date.fromisoformat(value).isoformat() < today and (key != "departure" or cutoff is None):
                    return False
            except (ValueError, TypeError):
                return False
    return True

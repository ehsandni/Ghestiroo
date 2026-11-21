"""Validate preliminary passenger information and snapshot the current offer."""
import re
from datetime import date, datetime, timedelta, timezone
from fastapi import HTTPException
from sqlalchemy import select
from .models import Catalog
from .flight_rules import flight_is_publishable
from .flight_pricing import flight_plans, default_flight_months
from .catalog_service import digits
from .finance import fail


def field(row, key, label, limit=100):
    value = row.get(key)
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > limit:
        fail(f"«{label}» را کامل و معتبر وارد کنید.")
    return value.strip()


def calendar(value, label):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        fail(f"{label} معتبر نیست.")
    try:
        return date.fromisoformat(value)
    except ValueError:
        fail(f"{label} معتبر نیست.")


def validate_flight_intake(db, payload):
    identifier = payload.get("flight_id")
    if not isinstance(identifier, str) or not re.fullmatch(r"[a-zA-Z0-9-]{1,80}", identifier):
        fail("پرواز انتخاب‌شده معتبر نیست.")
    offer = db.scalar(select(Catalog).where(Catalog.id == identifier).with_for_update())
    today = datetime.now(timezone(timedelta(hours=3, minutes=30))).date()
    if not offer or offer.kind != "tickets" or offer.status != "published" or offer.details.get("transport") != "flight" or offer.details.get("scope") not in {"domestic", "international"} or not flight_is_publishable(offer):
        raise HTTPException(410, "این پرواز دیگر قابل انتخاب نیست؛ پرواز دیگری را انتخاب کنید.")
    details = offer.details
    count = payload.get("travelers")
    if type(count) is not int or not 1 <= count <= 18:
        fail("تعداد مسافران معتبر نیست.")
    counts = payload.get("passenger_counts", {"adults": count, "children": 0, "infants": 0})
    if not isinstance(counts, dict) or set(counts) != {"adults", "children", "infants"} or any(type(value) is not int or value < 0 for value in counts.values()):
        fail("ترکیب بزرگسال، کودک و نوزاد معتبر نیست.")
    seats = counts["adults"] + counts["children"]
    if counts["adults"] < 1 or seats > 9 or counts["infants"] > counts["adults"] or sum(counts.values()) != count:
        fail("حداقل یک بزرگسال، حداکثر ۹ بزرگسال و کودک و یک نوزاد به‌ازای هر بزرگسال مجاز است.")
    capacity = details.get("capacity", 0)
    if details.get("availability", "available") != "on_request" and capacity and seats > capacity:
        raise HTTPException(409, "ظرفیت اعلام‌شده کمتر از تعداد مسافران است. انتخاب خود را به‌روز کنید.")
    if type(payload.get("offer_version")) is not int or payload["offer_version"] != offer.version:
        raise HTTPException(409, "اطلاعات یا شرایط پرواز تغییر کرده است؛ جزئیات به‌روز را ببینید و دوباره تأیید کنید.")
    plans = flight_plans(details)
    months = payload.get("installment_months", default_flight_months(db) if details.get("cash_price") else 12)
    plan = next((p for p in plans if type(months) is int and p["months"] == months), None)
    if not plan: fail("دوره اقساط این پرواز معتبر نیست؛ دوباره انتخاب کنید.")
    quote = {key: plan[key] for key in ("price", "down_payment", "monthly_installment")}
    quote["currency"] = offer.currency
    if payload.get("quote") != quote or any(type(payload["quote"].get(key)) is not int for key in ("price", "down_payment", "monthly_installment")):
        raise HTTPException(409, "قیمت یا شرایط پرداخت پرواز تغییر کرده است. اطلاعات به‌روز را ببینید و دوباره تأیید کنید.")
    end = calendar((details.get("return_arrival_date") or details.get("return_date")) if details.get("trip_type") == "round-trip" else (details.get("arrival_date") or details.get("departure")), "تاریخ پرواز")
    departure = calendar(details.get("departure"), "تاریخ پرواز رفت")
    passengers = validate_flight_passengers(payload.get("passengers"), counts, departure, end, today, details["scope"] == "international")
    snapshot_keys = ("scope", "origin", "destination_text", "origin_airport", "destination_airport", "departure", "time", "arrival", "arrival_date", "flight_number", "class", "luggage", "trip_type", "return_date", "return_time", "return_arrival", "return_arrival_date", "return_flight_number", "return_class", "return_luggage")
    snapshot = {key: details.get(key, "") for key in snapshot_keys}
    snapshot.update(id=offer.id, title=offer.title, version=offer.version, installment_months=months, **quote)
    return {"offer": snapshot, "passengers": passengers, "passenger_counts": counts}


def validate_flight_passengers(rows, counts, departure, end, today, international):
    if not isinstance(rows, list) or len(rows) != sum(counts.values()):
        fail("اطلاعات تمام مسافران را مطابق تعداد انتخاب‌شده وارد کنید.")
    types = ["adult"] * counts["adults"] + ["child"] * counts["children"] + ["infant"] * counts["infants"]
    passengers, documents = [], set()
    for index, row in enumerate(rows):
        try:
            if not isinstance(row, dict): fail("اطلاعات مسافر معتبر نیست.")
            person = {key: field(row, key, label) for key, label in [("first_name", "نام"), ("last_name", "نام خانوادگی")]}
            person["gender"] = field(row, "gender", "جنسیت", 6)
            if person["gender"] not in {"male", "female"}: fail("جنسیت را انتخاب کنید.")
            person["nationality"] = field(row, "nationality", "ملیت", 2).upper()
            if not re.fullmatch(r"[A-Z]{2}", person["nationality"]): fail("کد دوحرفی ملیت معتبر نیست.")
            born = calendar(row.get("birth_date"), "تاریخ تولد")
            if born > today or born.year < 1900: fail("تاریخ تولد معتبر نیست.")
            person["birth_date"] = born.isoformat()
            age = departure.year - born.year - ((departure.month, departure.day) < (born.month, born.day))
            passenger_type = "infant" if age < 2 else "child" if age < 12 else "adult"
            if passenger_type != types[index]: fail("تاریخ تولد با گروه سنی انتخاب‌شده در تاریخ پرواز رفت هماهنگ نیست.")
            person["passenger_type"] = passenger_type
            document_type = field(row, "document_type", "نوع مدرک", 20)
            if document_type not in {"national_id", "passport"}: fail("نوع مدرک معتبر نیست.")
            if (international or person["nationality"] != "IR") and document_type != "passport": fail("مشخصات گذرنامه این مسافر لازم است.")
            number = digits(field(row, "document_number", "شماره مدرک", 20)).upper()
            if document_type == "national_id":
                if not re.fullmatch(r"[0-9]{10}", number) or len(set(number)) == 1: fail("کد ملی معتبر نیست.")
                remainder = sum(int(number[i]) * (10 - i) for i in range(9)) % 11
                if int(number[-1]) != (remainder if remainder < 2 else 11 - remainder): fail("کد ملی معتبر نیست.")
            else:
                if not re.fullmatch(r"[A-Z0-9]{5,20}", number): fail("شماره گذرنامه معتبر نیست.")
                expiry = calendar(row.get("expiry"), "تاریخ انقضای گذرنامه")
                if expiry < end: fail("گذرنامه باید تا پایان سفر معتبر باشد.")
                person["expiry"] = expiry.isoformat()
                for key, label in [("latin_first_name", "نام لاتین"), ("latin_last_name", "نام خانوادگی لاتین")]:
                    person[key] = field(row, key, label)
                    if not re.fullmatch(r"[A-Za-z .'-]+", person[key]) or not re.search(r"[A-Za-z]", person[key]): fail("نام لاتین را مطابق گذرنامه وارد کنید.")
            identity = (person["nationality"], document_type, number)
            if identity in documents: fail("شماره مدرک برای بیش از یک مسافر تکرار شده است.")
            documents.add(identity)
            person.update(document_type=document_type, document_number=number)
            passengers.append(person)
        except HTTPException as error:
            raise HTTPException(error.status_code, f"مسافر {index + 1}: {error.detail}") from None
    return passengers

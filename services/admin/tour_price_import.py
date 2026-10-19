"""The owner's dated hotel/flight workbook: preview first, atomic apply second."""
import hashlib
import json
import re
from copy import deepcopy
from datetime import date, timedelta
from pathlib import Path
from fastapi import HTTPException
from openpyxl import load_workbook
from sqlalchemy import select
from .models import Catalog, CatalogLink, Departure
from .finance import fail, audit
from .occupancy_pricing import money, parts, aggregate, GROUPS, MONEY_KEYS
from .persian_dates import departure_date

TEMPLATE = Path(__file__).parent / "assets/tour-price-by-date-template.xlsx"
COLUMNS = {"departure_date": "date", "hotel_name": "hotel_name", "loc": "location", "room": "room", "service": "board",
           "DBL": "double", "SGL": "single", "CHD W BED": "child_bed", "child no bed": "child_no_bed",
           "infant": "infant", "flight per person": "flight_adult", "flight child w bed": "flight_child", "EXTRA": "extra"}


def normalize(value):
    return " ".join(str(value or "").replace("ي", "ی").replace("ك", "ک").replace("\u200c", " ").split()).casefold()


def stable_id(*parts):
    return "rate-"+hashlib.sha256(json.dumps(parts, ensure_ascii=False).encode()).hexdigest()[:28]


def guide_rows():
    book = load_workbook(TEMPLATE, read_only=True)
    try: return [list(row) for row in book["راهنما"].iter_rows(min_row=2, values_only=True)]
    finally: book.close()


def is_batch(batch):
    return bool(batch and batch.rows and batch.rows[0].get("__tour_prices") == 1)


def prepare(db, tour_id, raw_rows):
    tour = db.get(Catalog, tour_id)
    if not tour or tour.kind != "tours" or tour.status == "archived": fail("تور موجود و بایگانی‌نشده را انتخاب کنید.")
    if not raw_rows: fail("شیت قیمت تور فاقد ردیف اطلاعات است.")
    hotels = list(db.scalars(select(Catalog).where(Catalog.kind == "hotels", Catalog.status != "archived")))
    rows, keys = [], {}
    for raw in raw_rows:
        entry = {"__tour_prices": 1, "tour_id": tour.id, "tour_version": tour.version,
                 "row": raw.get("__excel_row", 0), "raw": raw, "errors": list(raw.get("__excel_errors", [])),
                 "values": {}, "hotel_id": None, "hotel_version": 0, "prices": [], "new_date": False}
        try:
            if set(raw)-set(COLUMNS)-{"__excel_row", "__excel_errors"}: fail("ستون ناشناخته در شیت قیمت تور وجود دارد.")
            values = {key: str(raw.get(column, "")).strip() for column, key in COLUMNS.items()}
            if any(len(value) > 2000 for value in values.values()): fail("متن یا مبلغ سلول بیش از اندازه طولانی است.")
            values["date"] = departure_date(values["date"])
            if not values["hotel_name"] or not values["room"]: fail("نام هتل و نوع اتاق الزامی هستند.")
            board = re.sub(r"^[1-5]\s*[*★]\s*", "", values["board"]).upper().strip()
            if board not in {"RO", "BB", "HB", "FB", "ALL", "UALL"}: fail("خدمات باید RO / BB / HB / FB / ALL / UALL باشد؛ مانند 5* UALL.")
            values["board"] = board
            candidates = [h for h in hotels if normalize(h.title) == normalize(values["hotel_name"])]
            if len(candidates) != 1: fail("نام هتل پیدا نشد یا تکراری است؛ ابتدا هتل یکتا را در پنل تعریف کنید.")
            hotel = candidates[0]
            if hotel.details.get("scope") != tour.details.get("scope"): fail("محدوده داخلی/خارجی هتل و تور یکسان نیست.")
            for key in ("country", "destination"):
                if tour.details.get(key) and hotel.details.get(key) and tour.details[key] != hotel.details[key]:
                    fail("کشور یا مقصد هتل با تور متفاوت است.")
            values["hotel_id"] = hotel.id
            for key in MONEY_KEYS:
                parsed = money(values[key], key == "double")
                values[key] = (parsed["amount"]+" "+parsed["currency"]) if parsed else ""
            if money(values["double"])["amount"] == "0": fail("نرخ دوتخته باید بیشتر از صفر باشد.")
            if tour.details.get("scope") == "domestic" and any((p := money(values[k])) and p["currency"] != "IRT" for k in MONEY_KEYS):
                fail("نرخ تور داخلی باید تومانی باشد.")
            departures = [d for d in tour.details.get("departures", []) if d.get("departure") == values["date"]]
            if len(departures) > 1: fail("برای این تاریخ چند نوبت وجود دارد؛ ابتدا نوبت‌های تکراری را در پنل تعیین تکلیف کنید.")
            if departures:
                if not departures[0].get("return_date") or departures[0]["return_date"] <= values["date"]: fail("تاریخ برگشت نوبت موجود را ابتدا در فرم تور کامل کنید.")
                values["departure_id"] = departures[0]["external_id"]
            else:
                nights = tour.details.get("nights") or max(0, int(tour.details.get("duration", 0))-1)
                if not 1 <= nights <= 90: fail("برای ساخت نوبت جدید، تعداد شب تور را در پنل مشخص کنید.")
                values["departure_id"] = "date-"+values["date"]
                values["return_date"] = (date.fromisoformat(values["date"])+timedelta(days=nights)).isoformat()
                entry["new_date"] = True
            values["external_id"] = stable_id(values["departure_id"], hotel.id, normalize(values["room"]), board)
            previous = [r for r in tour.details.get("dated_rates", []) if
                        (r.get("departure_id"), r.get("hotel_id"), normalize(r.get("room")), r.get("board")) ==
                        (values["departure_id"], hotel.id, normalize(values["room"]), board)]
            if len(previous) > 1: fail("نرخ تکراری در تور وجود دارد؛ ابتدا آن را اصلاح کنید.")
            if previous: values["external_id"] = previous[0]["external_id"]
            values.pop("hotel_name")
            entry.update(values=values, hotel_id=hotel.id, hotel_version=hotel.version)
            for group in GROUPS:
                components = parts(values, group)
                if components is not None: entry["prices"].append({"label": GROUPS[group], "components": aggregate(components)})
            keys.setdefault(values["external_id"], []).append(entry)
        except (HTTPException, TypeError, ValueError) as exc:
            entry["errors"].append(str(exc.detail) if isinstance(exc, HTTPException) else "اطلاعات تور یا مبلغ ردیف معتبر نیست.")
        rows.append(entry)
    for entries in keys.values():
        if len(entries) > 1:
            for entry in entries: entry["errors"].append("تاریخ، هتل، نوع اتاق و خدمات در فایل تکراری است.")
    return rows


def apply(db, user, batch):
    tour_id = batch.rows[0]["tour_id"]
    # A consistent lock order is shared with purchase confirmation: parent tour,
    # then hotels. Neither preview nor an invalid batch changes catalog records.
    tour = db.scalar(select(Catalog).where(Catalog.id == tour_id).with_for_update().execution_options(populate_existing=True))
    ids = sorted({r["hotel_id"] for r in batch.rows if r["hotel_id"]})
    list(db.scalars(select(Catalog).where(Catalog.id.in_(ids)).order_by(Catalog.id).with_for_update().execution_options(populate_existing=True)))
    refreshed = prepare(db, tour_id, [r["raw"] for r in batch.rows])
    for old, fresh in zip(batch.rows, refreshed):
        if any(old[k] != fresh[k] for k in ("tour_version", "hotel_id", "hotel_version")):
            fresh["errors"].append("تور یا هتل پس از پیش‌نمایش تغییر کرده است؛ فایل را دوباره بررسی کنید.")
    if any(r["errors"] for r in refreshed):
        batch.rows, batch.status = refreshed, "invalid"; return False
    details = deepcopy(tour.details)
    rates = {r["external_id"]: r for r in details.get("dated_rates", [])}
    departures = {r["external_id"]: r for r in details.get("departures", [])}
    for entry in refreshed:
        row = dict(entry["values"]); date_id = row["departure_id"]
        if date_id not in departures:
            departures[date_id] = {"external_id": date_id, "departure": row["date"], "return_date": row["return_date"],
                                   "capacity": 0, "availability": "on_request"}
            db.add(Departure(tour_id=tour.id, external_id=date_id, departure=row["date"], return_date=row["return_date"], capacity=0, details=departures[date_id]))
        row.pop("return_date", None)
        row.pop("date", None)
        rates[row["external_id"]] = {**rates.get(row["external_id"], {}), **row}
        if not db.get(CatalogLink, (tour.id, "hotels", row["hotel_id"])): db.add(CatalogLink(source_id=tour.id, field="hotels", target_id=row["hotel_id"]))
    if len(rates) > 200 or len(departures) > 200: fail("این تور حداکثر ۲۰۰ نرخ و نوبت دارد؛ تور را تفکیک کنید.")
    details.update(dated_rates=list(rates.values()), departures=list(departures.values()), price_mode="dated",
                   hotels=sorted(set(details.get("hotels", [])) | set(ids)))
    details.setdefault("deposit_percent", 30); details.setdefault("monthly_interest_percent", 6); details.setdefault("default_months", 12)
    from .dated_tours import validate
    validate(db, details, tour.status == "published")
    tour.details = details
    tour.price = 0
    batch.rows, batch.status = refreshed, "applied"
    audit(db, user.username, "tour_prices.imported", tour.id, "batch="+batch.id+" rows="+str(len(refreshed)))
    return True

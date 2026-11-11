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
           "infant": "infant", "flight per person": "flight_adult", "flight child w bed": "flight_child", "EXTRA": "extra",
           "flight extra": "flight_extra"}
REQUIRED_COLUMNS = {"departure_date", "hotel_name", "service", "DBL"}


def check_columns(columns):
    missing, unknown = REQUIRED_COLUMNS-set(columns), set(columns)-set(COLUMNS)
    if missing: fail("شیت «قیمت تور»، ردیف ۱ — ستون‌های الزامی موجود نیستند: "+"، ".join(sorted(missing)))
    if unknown: fail("ستون‌های ناشناخته: "+"، ".join(sorted(unknown)))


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


def one_letter_apart(left, right):
    if abs(len(left)-len(right))>1: return False
    if len(left)==len(right): return sum(a!=b for a,b in zip(left,right))==1
    short,long=(left,right) if len(left)<len(right) else (right,left)
    i=0
    while i<len(short) and short[i]==long[i]: i+=1
    return short[i:]==long[i+1:]


def prepare(db, tour_id, raw_rows):
    if raw_rows and "stays" in raw_rows[0]:
        from .combined_tour_import import prepare as combined_prepare
        return combined_prepare(db, tour_id, raw_rows)
    tour = db.get(Catalog, tour_id)
    if not tour or tour.kind != "tours" or tour.status == "archived": fail("تور موجود و بایگانی‌نشده را انتخاب کنید.")
    if not raw_rows: fail("فایل فقط سرستون دارد؛ حداقل یک ردیف تاریخ، نام هتل، اتاق، خدمات و مبلغ DBL را زیر سرستون‌ها وارد کنید.")
    hotels = list(db.scalars(select(Catalog).where(Catalog.kind == "hotels", Catalog.status != "archived")))
    rows, keys = [], {}
    for raw in raw_rows:
        entry = {"__tour_prices": 1, "tour_id": tour.id, "tour_version": tour.version,
                 "row": raw.get("__excel_row", 0), "raw": raw, "errors": list(raw.get("__excel_errors", [])),
                 "values": {}, "hotel_id": None, "hotel_version": 0, "prices": [], "new_date": False, "warnings": list(raw.get("__excel_warnings", []))}
        try:
            if set(raw)-set(COLUMNS)-{"__excel_row", "__excel_errors", "__excel_warnings"}: fail("ستون ناشناخته در شیت قیمت تور وجود دارد.")
            values = {key: str(raw.get(column, "")).strip() for column, key in COLUMNS.items()}
            values["room"] = str(raw.get("room") or "").strip() or "Standard"
            if any(len(value) > 2000 for value in values.values()): fail("متن یا مبلغ سلول بیش از اندازه طولانی است.")
            try: values["date"] = departure_date(values["date"])
            except HTTPException as exc: fail("ستون departure_date (تاریخ حرکت): "+str(exc.detail))
            if not values["hotel_name"]: fail("نام هتل الزامی است.")
            board = re.sub(r"^[1-5]\s*[*★]\s*", "", values["board"]).upper().strip()
            if board == "24H ALL":
                board = "ALL"
                entry["warnings"].append("خدمات 24H ALL به دسته ALL متصل شد.")
            if board not in {"RO", "BB", "HB", "FB", "ALL", "UALL"}: fail("ستون service (خدمات)، مقدار «"+values["board"]+"»: خدمات باید RO / BB / HB / FB / ALL / UALL باشد؛ مانند 5* UALL.")
            values["board"] = board
            candidates = [h for h in hotels if normalize(h.title) == normalize(values["hotel_name"])]
            if not candidates:
                candidates = [h for h in hotels if one_letter_apart(normalize(h.title),normalize(values["hotel_name"])) and h.details.get("scope")==tour.details.get("scope") and all(not tour.details.get(k) or not h.details.get(k) or tour.details[k]==h.details[k] for k in ("country","destination"))]
                if len(candidates)==1: entry["warnings"].append("تفاوت یک‌حرفی نام به هتل ثبت‌شده متصل شد: "+candidates[0].title)
            matching = [h for h in candidates if h.details.get("scope") == tour.details.get("scope") and all(not tour.details.get(k) or not h.details.get(k) or tour.details[k] == h.details[k] for k in ("country", "destination"))]
            if matching: candidates = matching
            if len(candidates) != 1: fail("نام هتل پیدا نشد یا تکراری است؛ ابتدا هتل یکتا را در پنل تعریف کنید.")
            hotel = candidates[0]
            entry.update(hotel_id=hotel.id, hotel_version=hotel.version)
            if len(values["room"]) > 200: fail("نوع اتاق حداکثر ۲۰۰ نویسه باشد.")
            if hotel.status != "published": entry["warnings"].append("هتل پیش‌نویس است؛ پس از انتشار هتل در سایت دیده می‌شود.")
            from .tour_rules import today
            if values["date"] < today(): entry["warnings"].append("تاریخ حرکت گذشته است؛ این نرخ در انتخاب سفر مشتری نمایش داده نمی‌شود.")
            if hotel.details.get("scope") != tour.details.get("scope"): fail("محدوده داخلی/خارجی هتل و تور یکسان نیست.")
            for key in ("country", "destination"):
                if tour.details.get(key) and hotel.details.get(key) and tour.details[key] != hotel.details[key]:
                    target=db.get(Catalog,tour.details[key]); actual=db.get(Catalog,hotel.details[key])
                    fail("مقصد/کشور هتل «"+(actual.title if actual else "نامشخص")+"» با تور «"+(target.title if target else "نامشخص")+"» متفاوت است؛ تور درست را انتخاب کنید.")
            values["hotel_id"] = hotel.id
            for key in MONEY_KEYS:
                try: parsed = money(values[key], key == "double")
                except HTTPException as exc:
                    column=next(column for column,field in COLUMNS.items() if field==key)
                    fail("ستون "+column+": "+str(exc.detail))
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
                nights = tour.details.get("nights")
                if type(nights) is not int or not 1 <= nights <= 90: fail("برای ساخت نوبت جدید، در تعریف تور ← نوبت‌ها و برنامه سفر، «تعداد شب اقامت تور» را بین ۱ تا ۹۰ وارد کنید.")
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


def report(db, batch):
    if not is_batch(batch): return None
    tour = db.get(Catalog, batch.rows[0]["tour_id"])
    return dict(tour=tour, total=len(batch.rows), hotels=len({identifier for r in batch.rows for identifier in (r.get("hotel_versions") or {r.get("hotel_id"): 0}) if identifier}),
                dates=len({r.get("values", {}).get("departure_id") for r in batch.rows if r.get("values", {}).get("departure_id")}),
                invalid=sum(bool(r["errors"]) for r in batch.rows), warnings=sum(bool(r.get("warnings")) for r in batch.rows))


def revision(batch):
    return hashlib.sha256(json.dumps(batch.rows, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def revise_rooms(db, user, batch, data):
    if data.get("revision") != revision(batch):
        fail("پیش‌نمایش تغییر کرده است؛ صفحه را تازه‌سازی و دوباره بررسی کنید.")
    sources = [s for row in batch.rows for s in (row["raw"].get("stays") or [dict(row["raw"], __excel_row=row["row"])])]
    expected = {"room_"+str(row["__excel_row"]) for row in sources}
    supplied = {key for key in data if key.startswith("room_")}
    if supplied != expected or any(len(data.getlist(key)) != 1 for key in expected):
        fail("نوع اتاق همه سطرهای همین پیش‌نمایش را ارسال کنید.")
    raw_rows = []
    for row in batch.rows:
        raw = deepcopy(row["raw"])
        for source in raw.get("stays") or [raw]:
            room = str(data["room_"+str(source.get("__excel_row", row["row"]))]).strip()
            if len(room) > 200: fail("نوع اتاق حداکثر ۲۰۰ نویسه باشد.")
            source["room"] = room
        raw_rows.append(raw)
    refreshed = prepare(db, batch.rows[0]["tour_id"], raw_rows)
    for old, fresh in zip(batch.rows, refreshed):
        if any(old.get(key) != fresh.get(key) for key in ("tour_version", "hotel_id", "hotel_version", "hotel_versions")):
            fail("تور یا هتل پس از پیش‌نمایش تغییر کرده است؛ فایل را دوباره بارگذاری کنید.")
    batch.rows = refreshed
    batch.status = "invalid" if any(row["errors"] for row in refreshed) else "preview"
    audit(db, user.username, "tour_prices.rooms_reviewed", batch.id, "rows="+str(len(refreshed)))


def apply(db, user, batch):
    tour_id = batch.rows[0]["tour_id"]
    # A consistent lock order is shared with purchase confirmation: parent tour,
    # then hotels. Neither preview nor an invalid batch changes catalog records.
    tour = db.scalar(select(Catalog).where(Catalog.id == tour_id).with_for_update().execution_options(populate_existing=True))
    ids = sorted({identifier for r in batch.rows for identifier in (r.get("hotel_versions") or {r.get("hotel_id"): 0}) if identifier})
    list(db.scalars(select(Catalog).where(Catalog.id.in_(ids)).order_by(Catalog.id).with_for_update().execution_options(populate_existing=True)))
    refreshed = prepare(db, tour_id, [r["raw"] for r in batch.rows])
    for old, fresh in zip(batch.rows, refreshed):
        if any(old.get(k) != fresh.get(k) for k in ("tour_version", "hotel_id", "hotel_version", "hotel_versions")):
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
    for identifier in ids:
        if not db.get(CatalogLink, (tour.id, "hotels", identifier)): db.add(CatalogLink(source_id=tour.id, field="hotels", target_id=identifier))
    if len(rates) > 1000 or len(departures) > 200: fail("این تور حداکثر ۱۰۰۰ نرخ هتل و ۲۰۰ نوبت دارد؛ تور را تفکیک کنید.")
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

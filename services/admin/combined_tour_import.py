"""Import one shared tariff for an ordered group of hotel stays.

The vertical DBL merge identifies the package. Monetary merge anchors are read
once; hotel identities and room/service values always belong to their own row.
"""
import io
import zipfile
import re
from datetime import date, datetime, timedelta
from pathlib import Path

from fastapi import HTTPException
from openpyxl import load_workbook
from sqlalchemy import select, or_

from .finance import fail
from .spreadsheets import formatted_currency
from .tour_price_import import COLUMNS as SINGLE_COLUMNS
from .models import Catalog
from .occupancy_pricing import money, parts, aggregate, GROUPS, MONEY_KEYS
from .persian_dates import departure_date
from .combined_tours import stays_for, identity

TEMPLATE = Path(__file__).parent / "assets/tour-combined-hotels-template.xlsx"
COLUMNS = {"hotel_id": "hotel_id", **SINGLE_COLUMNS}
MONEY_COLUMNS = set(COLUMNS) - {"hotel_id", "hotel_name", "departure_date", "loc", "room", "service"}
REQUIRED = {"hotel_id", "departure_date", "service", "DBL"}


async def read_packages(upload):
    if not (getattr(upload, "filename", "") or "").lower().endswith(".xlsx"):
        fail("فایل XLSX تور ترکیبی را انتخاب کنید.")
    raw = await upload.read(5 * 1024 * 1024 + 1)
    if len(raw) > 5 * 1024 * 1024:
        fail("حداکثر حجم فایل ۵ مگابایت است.")
    book = None
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            if sum(i.file_size for i in archive.infolist()) > 30 * 1024 * 1024:
                fail("حجم بازشده فایل بیش از حد مجاز است.")
        book = load_workbook(io.BytesIO(raw), data_only=False)
        if set(book.sheetnames) - {"قیمت تور", "راهنما", "Guide"} or "قیمت تور" not in book:
            fail("شیت «قیمت تور» و راهنمای قالب ترکیبی را نگه دارید.")
        sheet = book["قیمت تور"]
        if sheet.max_column > 80 or sheet.max_row > 10000:
            fail("ابعاد جدول Excel بیش از حد مجاز است.")
        keys = [str(c.value or "").strip() for c in sheet[1]]
        while keys and not keys[-1]: keys.pop()
        if not keys or len(keys) != len(set(keys)) or any(not k for k in keys):
            fail("سرستون خالی یا تکراری در قالب ترکیبی وجود دارد.")
        if REQUIRED - set(keys): fail("ستون‌های الزامی: " + "، ".join(sorted(REQUIRED - set(keys))))
        if set(keys) - set(COLUMNS): fail("ستون ناشناخته: " + "، ".join(sorted(set(keys) - set(COLUMNS))))
        columns = {key: i + 1 for i, key in enumerate(keys)}
        occupied = {r for r in range(2, sheet.max_row + 1) if any(sheet.cell(r, c).value is not None for c in range(1, len(keys) + 1))}
        if not occupied: fail("قالب ترکیبی خالی است؛ حداقل مشخصات دو هتل و قیمت مشترک یک پکیج را وارد کنید.")
        if len(occupied) > 1000: fail("حداکثر ۱۰۰۰ ردیف هتل در هر فایل مجاز است.")
        merges = list(sheet.merged_cells.ranges)
        groups = sorted((m.min_row, m.max_row) for m in merges if m.min_col == m.max_col == columns["DBL"] and m.min_row > 1 and m.max_row > m.min_row)
        used, packages = set(), []
        for start, end in groups:
            if not occupied.intersection(range(start, end + 1)): continue
            if end - start + 1 > 20: fail("هر پکیج حداکثر ۲۰ ردیف اقامت دارد.")
            if used.intersection(range(start, end + 1)): fail("محدوده پکیج‌ها هم‌پوشانی دارد.")
            used.update(range(start, end + 1))
            errors, warnings = [], []
            for merged in merges:
                if merged.max_row < start or merged.min_row > end: continue
                if merged.min_col > len(keys): continue
                key = keys[merged.min_col - 1]
                if merged.min_col != merged.max_col or key not in MONEY_COLUMNS | {"departure_date"} or (merged.min_row, merged.max_row) != (start, end):
                    errors.append(f"Merge نامعتبر {merged}: فقط تاریخ و قیمت مشترک، در محدوده همین پکیج، Merge شوند.")
            def value(row, key):
                if key not in columns: return ""
                cell = sheet.cell(row, columns[key])
                if cell.data_type in {"f", "e"}:
                    errors.append(f"سلول {cell.coordinate}: فرمول یا خطای Excel مجاز نیست؛ مقدار نهایی را بنویسید.")
                    return ""
                if isinstance(cell.value, datetime): return cell.value.date().isoformat()
                if isinstance(cell.value, date): return cell.value.isoformat()
                if key in MONEY_COLUMNS and isinstance(cell.value, (int, float)) and not isinstance(cell.value, bool):
                    currency = formatted_currency(cell.number_format)
                    if currency: return str(cell.value) + " " + currency
                return str(cell.value).strip() if cell.value is not None else ""
            prices = {key: value(start, key) for key in MONEY_COLUMNS}
            stays = []
            for index in range(start, end + 1):
                stay = {key: value(index, key) for key in keys if key not in MONEY_COLUMNS}
                stay["__excel_row"] = index
                stays.append(stay)
                if index > start:
                    for key in MONEY_COLUMNS:
                        if value(index, key): errors.append(f"ردیف {index}، {key}: قیمت کل پکیج فقط در اولین ردیف و یک‌بار ثبت شود.")
            packages.append({"__excel_row": start, "__excel_end": end, "__excel_errors": errors,
                             "__excel_warnings": warnings, "stays": stays, **prices})
        if occupied - used:
            fail("ردیف‌های «" + "، ".join(map(str, sorted(occupied - used)[:10])) + "» در هیچ پکیجی نیستند؛ DBL را عمودی روی ردیف‌های هتل‌های همان پکیج Merge کنید.")
        return packages
    except HTTPException:
        raise
    except Exception:
        fail("فایل Excel ترکیبی قابل خواندن نیست.")
    finally:
        if book: book.close()


def prepare(db, tour_id, packages):
    from .tour_price_import import stable_id
    from .tour_rules import today
    tour = db.get(Catalog, tour_id)
    if not tour or tour.kind != "tours" or tour.status == "archived": fail("تور موجود و بایگانی‌نشده را انتخاب کنید.")
    if not packages: fail("حداقل یک پکیج ترکیبی وارد کنید.")
    rows, keys = [], {}
    for raw in packages:
        entry = {"__tour_prices": 1, "__combined": 1, "tour_id": tour.id, "tour_version": tour.version,
                 "row": raw["__excel_row"], "end_row": raw["__excel_end"], "raw": raw,
                 "errors": list(raw.get("__excel_errors", [])), "warnings": list(raw.get("__excel_warnings", [])),
                 "values": {}, "hotel_id": None, "hotel_version": 0, "hotel_versions": {}, "stays": [], "prices": [], "new_date": False}
        try:
            stays, dates = [], set()
            for source in raw["stays"]:
                identifier = str(source.get("hotel_id") or "").strip()
                if not identifier or len(identifier) > 120: fail(f"شناسه هتل ردیف {source['__excel_row']} را وارد کنید.")
                matches = list(db.scalars(select(Catalog).where(Catalog.kind == "hotels", or_(Catalog.id == identifier, Catalog.external_id == identifier))))
                if len(matches) != 1 or matches[0].status == "archived": fail(f"شناسه هتل «{identifier}» پیدا نشد، تکراری یا بایگانی شده است.")
                hotel = matches[0]
                entry["hotel_versions"][hotel.id] = hotel.version
                if source.get("hotel_name") and str(source["hotel_name"]).strip() != hotel.title:
                    entry["warnings"].append(f"شناسه {identifier} به «{hotel.title}» متصل شد؛ نام فایل صرفاً راهنماست.")
                if hotel.status != "published": entry["warnings"].append(f"هتل «{hotel.title}» منتشر نشده؛ پکیج تا انتشار همه هتل‌ها در سایت نمایش داده نمی‌شود.")
                room = str(source.get("room") or "").strip() or "Standard"
                board = re.sub(r"^[1-5]\s*[*★]\s*", "", str(source.get("service") or "")).strip().upper()
                if board == "24H ALL": board = "ALL"
                stays.append({"hotel_id": hotel.id, "room": room, "board": board, "location": str(source.get("loc") or "").strip()})
                entry["stays"].append({**stays[-1], "title": hotel.title, "row": source["__excel_row"]})
                if source.get("departure_date"): dates.add(departure_date(source["departure_date"]))
            if len(dates) != 1: fail("یک تاریخ حرکت یکسان برای کل پکیج وارد کنید؛ تاریخ می‌تواند در اولین ردیف یا Merge مشترک باشد.")
            day = next(iter(dates))
            deps = [d for d in tour.details.get("departures", []) if d.get("departure") == day]
            if len(deps) > 1: fail("برای این تاریخ چند نوبت وجود دارد؛ ابتدا نوبت‌های تکراری را اصلاح کنید.")
            if deps:
                dep = deps[0]
                if not dep.get("return_date") or dep["return_date"] <= day: fail("تاریخ برگشت نوبت را در تعریف تور کامل کنید.")
            else:
                stages = [s for s in tour.details.get("itinerary", []) if s.get("stay_destination") or s.get("nights")]
                if not stages or any(type(s.get("nights")) is not int or not 1 <= s["nights"] <= 90 for s in stages):
                    fail("مقصد و تعداد شب هر اقامت را در برنامه سفر تور وارد کنید.")
                nights = sum(s["nights"] for s in stages)
                dep = {"external_id": "date-" + day, "departure": day, "return_date": (date.fromisoformat(day) + timedelta(days=nights)).isoformat()}
                entry["new_date"] = True
            resolved = stays_for(db, tour.details, {"stays": stays}, dep)
            entry["stays"] = [{**s, "nights": r["nights"], "destination": r["destination"]} for s, r in zip(entry["stays"], resolved)]
            values = {"stays": stays, "date": day, "departure_id": dep["external_id"], "return_date": dep["return_date"], **stays[0]}
            for column, key in COLUMNS.items():
                if key not in MONEY_KEYS: continue
                parsed = money(raw.get(column), key == "double")
                values[key] = parsed["amount"] + " " + parsed["currency"] if parsed else ""
            if money(values["double"])["amount"] == "0": fail("نرخ دوتخته باید مثبت باشد.")
            if tour.details.get("scope") == "domestic" and any((p := money(values[k])) and p["currency"] != "IRT" for k in MONEY_KEYS):
                fail("نرخ تور داخلی باید تومانی باشد.")
            values["external_id"] = stable_id("combined", dep["external_id"], identity(values))
            previous = [r for r in tour.details.get("dated_rates", []) if r.get("stays") and r.get("departure_id") == dep["external_id"] and identity(r) == identity(values)]
            if len(previous) > 1: fail("این ترکیب در تور تکراری است؛ ابتدا نرخ‌های تکراری را اصلاح کنید.")
            if previous: values["external_id"] = previous[0]["external_id"]
            if day < today(): entry["warnings"].append("تاریخ گذشته است؛ پکیج در انتخاب سفر مشتری نمایش داده نمی‌شود.")
            entry.update(values=values, hotel_id=stays[0]["hotel_id"], hotel_version=entry["hotel_versions"][stays[0]["hotel_id"]])
            for group in GROUPS:
                components = parts(values, group)
                if components is not None: entry["prices"].append({"label": GROUPS[group], "components": aggregate(components)})
            keys.setdefault(values["external_id"], []).append(entry)
        except (HTTPException, ValueError, TypeError, KeyError) as exc:
            entry["errors"].append(str(exc.detail) if isinstance(exc, HTTPException) else "اطلاعات پکیج یا برنامه سفر معتبر نیست.")
        rows.append(entry)
    for group in keys.values():
        if len(group) > 1:
            for row in group: row["errors"].append("ترکیب هتل‌ها، اتاق‌ها، خدمات و تاریخ در فایل تکراری است.")
    return rows

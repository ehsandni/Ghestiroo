"""Persian hotel workbook contract, staged validation and atomic application.

No remote URL is fetched by this importer. Preview savepoints are always rolled
back; the same catalog validator runs again before final commit.
"""
import ipaddress
import json
import re
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import HTTPException
from openpyxl import load_workbook
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm.exc import StaleDataError
from starlette.datastructures import FormData

from .catalog import defaults, field_active
from .catalog_fields import catalog_config
from .catalog_service import digits, save_record
from .finance import audit, fail
from .models import Catalog

TEMPLATE = Path(__file__).parent / "assets/hotel-import-template.xlsx"
COLUMNS = {
    "شناسه هتل": "external_id", "نام هتل": "title", "مقصد": "destination",
    "شهر": "city", "آدرس": "address", "تعداد ستاره": "stars",
    "درجه خدمات": "service_grade", "نوع خدمات": "service", "نوع اتاق پیش‌فرض": "room",
    "امکانات": "amenities", "توضیحات": "body", "قوانین استرداد": "refund_rules",
    "قوانین هتل": "rules", "آدرس تصویر اصلی": "image", "تصاویر گالری": "gallery",
    "وضعیت": "status", "پرفروش": "featured", "یادداشت": "internal_note",
}
STATUS = {"پیش‌نویس": "draft", "منتشرشده": "published"}


def normalize(value):
    return " ".join(str(value or "").replace("ي", "ی").replace("ك", "ک").split())


def guide_rows():
    book = load_workbook(TEMPLATE, read_only=True)
    try: return [list(row) for row in book["راهنما"].iter_rows(min_row=2, values_only=True)]
    finally: book.close()


def is_hotel_batch(batch):
    return bool(batch and batch.kind == "hotels" and batch.rows and batch.rows[0].get("__hotel_import") == 1)


def report(rows):
    valid = [row for row in rows if not row["errors"]]
    return dict(total=len(rows), created=sum(row["operation"] == "create" for row in valid),
                updated=sum(row["operation"] == "update" for row in valid),
                invalid=len(rows)-len(valid), warnings=sum(bool(row["warnings"]) for row in rows))


def image_url(value):
    """Only public HTTP(S) image links; never server-side download arbitrary URLs."""
    try:
        parts = urlsplit(value)
        host = (parts.hostname or "").lower().rstrip(".")
        if (parts.scheme not in {"https", "http"} or not host or parts.username or parts.password
                or parts.port not in {None, 80, 443} or "\\" in value
                or re.search(r"[\s\x00-\x1f]", value) or len(value) > 2048): raise ValueError()
        try:
            address = ipaddress.ip_address(host)
        except ValueError:
            if "." not in host or host.endswith((".local", ".localhost", ".internal", ".test")): raise ValueError()
            if host.replace(".", "").isdigit(): raise ValueError()
        else:
            if not address.is_global: raise ValueError()
        return value
    except (ValueError, TypeError):
        fail("نشانی کامل و عمومی http یا https وارد کنید؛ آدرس محلی، نام کاربری و گذرواژه مجاز نیست.")


def find_hotel(db, identifier, *, lock=False):
    query = select(Catalog).where(Catalog.kind == "hotels", or_(Catalog.external_id == identifier, Catalog.id == identifier))
    if lock: query = query.with_for_update()
    matches = list(db.scalars(query)) if identifier else []
    if len(matches) > 1: fail("شناسه با بیش از یک هتل تطبیق دارد؛ شناسه یکتا وارد کنید.")
    return matches[0] if matches else None


def prepare_row(db, raw, duplicate=False):
    entry = dict(__hotel_import=1, row=raw["__excel_row"], raw=raw, values={}, media={},
                 errors=list(raw.get("__excel_errors", [])), warnings=[], operation="create", expected_id=None, expected_version=0)
    values = entry["values"]
    def error(column, message): entry["errors"].append(column + ": " + message)
    unknown = set(raw)-set(COLUMNS)-{"__excel_row", "__excel_errors"}
    if unknown: error("ستون‌ها", "ستون ناشناخته: " + "، ".join(sorted(unknown)))
    for column in ("شناسه هتل", "نام هتل", "وضعیت"):
        if not str(raw.get(column, "")).strip(): error(column, "اجباری است.")
    for column, key in COLUMNS.items():
        if column in raw: values[key] = str(raw[column]).strip()
    identifier = values.get("external_id", "")
    if len(identifier) > 120 or re.search(r"[\s\x00-\x1f]", identifier): error("شناسه هتل", "حداکثر ۱۲۰ نویسه و بدون فاصله باشد.")
    if duplicate: error("شناسه هتل", "در همین فایل تکرار شده است؛ تمام ردیف‌های تکراری را اصلاح کنید.")
    try: item = find_hotel(db, identifier)
    except HTTPException as exc:
        error("شناسه هتل", str(exc.detail)); item = None
    if item:
        entry.update(operation="update", expected_id=item.id, expected_version=item.version)
        if item.status == "archived": error("شناسه هتل", "متعلق به هتل بایگانی‌شده است؛ ابتدا آن را از پنل بررسی کنید.")
    state = values.get("status", "")
    if state not in STATUS: error("وضعیت", "فقط پیش‌نویس یا منتشرشده مجاز است.")
    values["status"] = STATUS.get(state, "draft")
    if "featured" in values:
        featured = values["featured"].upper()
        if featured not in {"", "TRUE", "FALSE"}: error("پرفروش", "TRUE یا FALSE وارد کنید.")
        values["featured"] = featured == "TRUE"
    if values.get("stars"):
        stars = digits(values["stars"])
        if not re.fullmatch(r"[1-5]", stars): error("تعداد ستاره", "عدد صحیح ۱ تا ۵ وارد کنید.")
        else: values["stars"] = stars
    if values.get("service") and values["service"].upper() not in {"RO", "BB", "HB", "FB", "ALL", "UALL"}:
        error("نوع خدمات", "یکی از RO / BB / HB / FB / ALL / UALL وارد کنید.")
    elif "service" in values: values["service"] = values["service"].upper()
    if "amenities" in values: values["amenities"] = "\n".join(part.strip() for part in values["amenities"].split("|") if part.strip())
    for key in ("image", "gallery"):
        if key not in values: continue
        urls = [part.strip() for part in values.pop(key).split("|") if part.strip()]
        if key == "image" and len(urls) > 1: error("آدرس تصویر اصلی", "فقط یک نشانی وارد کنید.")
        if len(urls) > 30: error("تصاویر گالری", "حداکثر ۳۰ تصویر مجاز است.")
        for url in urls:
            try: image_url(url)
            except HTTPException as exc: error("آدرس تصویر اصلی" if key == "image" else "تصاویر گالری", str(exc.detail))
        # Empty image columns preserve existing uploaded images, not erase them.
        if urls: entry["media"][key] = urls[0] if key == "image" else list(dict.fromkeys(urls))
    destination_name = values.get("destination", "")
    if destination_name:
        matches = [record for record in db.scalars(select(Catalog).where(Catalog.kind == "destinations", Catalog.status != "archived"))
                   if normalize(record.title) == normalize(destination_name)]
        if len(matches) != 1:
            error("مقصد", "مقصد ثبت‌شده پیدا نشد یا نام آن تکراری است؛ نام دقیق و یکتا وارد کنید.")
            values["destination"] = ""
        else:
            destination = matches[0]; values["destination"] = destination.id
            if "city" not in values: values["city"] = destination.title
            country = db.get(Catalog, destination.details.get("country")) if destination.details.get("country") else None
            if country and country.kind == "countries" and country.status != "archived":
                domestic = str(country.details.get("flag", "")).upper() == "IR" or normalize(country.title) == "ایران"
                values["scope"] = "domestic" if domestic else "international"
                if domestic: values["province"] = destination.details.get("province", "")
                else: values["country"] = country.id
            elif destination.details.get("province"):
                values.update(scope="domestic", province=destination.details["province"])
            else:
                error("مقصد", "کشور مقصد یا استان ایرانی آن را ابتدا در پنل تکمیل کنید؛ محدوده قابل تشخیص نیست.")
    elif not item or not item.details.get("scope"):
        entry["warnings"].append("برای انتشار در سایت، مقصد و محدوده داخلی/خارجی را تکمیل کنید.")
    if not item:
        entry["warnings"].append("این قالب مشخصات هتل است؛ قیمت و اتاق‌های قابل رزرو جداگانه در پنل ثبت می‌شوند.")
    return entry


def form_for(db, entry, item):
    incoming = entry["values"]
    context = defaults("hotels", {**(item.details if item else {}), **incoming})
    pairs = []
    for field in catalog_config(db, "hotels")["fields"]:
        key, typ = field["key"], field["type"]
        if typ in {"file", "files"} or not field_active(field, context): continue
        existing = getattr(item, key) if item and key in {"external_id", "title", "status", "price", "currency", "sort_order"} else (item.details.get(key) if item else None)
        value = incoming.get(key, existing if existing is not None else context.get(key, ""))
        if typ == "repeat": value = json.dumps(value or [])
        if typ == "checkbox": value = "on" if value is True else ""
        if typ == "multirelation": pairs.extend((key, part) for part in (value or []))
        else: pairs.append((key, "" if value is None else value))
    pairs.append(("version", str(item.version if item else 0)))
    return FormData(pairs)


async def preview_rows(db, user, rows):
    if not rows: fail("شیت Hotels فاقد ردیف اطلاعات است.")
    counts = Counter(str(row.get("شناسه هتل", "")).strip() for row in rows)
    entries = []
    for raw in rows:
        entry = prepare_row(db, raw, counts[str(raw.get("شناسه هتل", "")).strip()] > 1)
        if not entry["errors"]:
            nested = db.begin_nested()
            try:
                item = find_hotel(db, entry["values"]["external_id"])
                await save_record(db, user, "hotels", form_for(db, entry, item), item)
                db.flush()
            except HTTPException as exc: entry["errors"].append(str(exc.detail))
            except (IntegrityError, StaleDataError): entry["errors"].append("شناسه یا اطلاعات مرتبط معتبر نیست؛ فایل را بررسی کنید.")
            finally: nested.rollback()
        entries.append(entry)
    return entries


async def apply_batch(db, user, batch):
    # Re-read destinations, current field configuration and all validations.
    refreshed = await preview_rows(db, user, [entry["raw"] for entry in batch.rows])
    for old, fresh in zip(batch.rows, refreshed):
        if (old["expected_id"], old["expected_version"]) != (fresh["expected_id"], fresh["expected_version"]):
            fresh["errors"].append("این هتل پس از پیش‌نمایش تغییر کرده است؛ فایل را دوباره بارگذاری کنید.")
    if any(entry["errors"] for entry in refreshed):
        batch.rows, batch.status = refreshed, "invalid"
        return False
    nested = db.begin_nested()
    try:
        for entry in refreshed:
            item = find_hotel(db, entry["values"]["external_id"], lock=True)
            if (item.id if item else None, item.version if item else 0) != (entry["expected_id"], entry["expected_version"]):
                fail("این هتل هم‌زمان تغییر کرده است؛ فایل را دوباره بارگذاری کنید.")
            saved = await save_record(db, user, "hotels", form_for(db, entry, item), item)
            if entry["media"]: saved.details = {**saved.details, **entry["media"]}
        db.flush()
        nested.commit()
    except (HTTPException, IntegrityError, StaleDataError) as exc:
        nested.rollback()
        entry["errors"].append(str(exc.detail) if isinstance(exc, HTTPException) else "ثبت هم‌زمان یا شناسه تکراری؛ فایل را دوباره بررسی کنید.")
        batch.rows, batch.status = refreshed, "invalid"
        return False
    batch.rows, batch.status = refreshed, "applied"
    audit(db, user.username, "import.applied", batch.id, json.dumps(report(refreshed)))
    return True


def export_workbook(db, items):
    book = load_workbook(TEMPLATE)
    sheet = book["Hotels"]
    sheet.delete_rows(2, max(sheet.max_row-1, 1))
    destinations = {row.id: row.title for row in db.scalars(select(Catalog).where(Catalog.kind == "destinations"))}
    for item in items:
        values = {**item.details, "external_id": item.external_id or item.id, "title": item.title,
                  "status": "منتشرشده" if item.status == "published" else "پیش‌نویس"}
        values["destination"] = destinations.get(values.get("destination"), "")
        values["stars"] = values.get("stars") or ""
        values["amenities"] = "|".join(str(values.get("amenities", "")).splitlines())
        # Managed-file URLs are exported as blank, so reimport preserves the originals.
        values["image"] = values.get("image", "") if str(values.get("image", "")).startswith(("http://", "https://")) else ""
        values["gallery"] = "|".join(url for url in values.get("gallery", []) if url.startswith(("http://", "https://")))
        sheet.append([values.get(key, "") for key in COLUMNS.values()])
    for cells in sheet:
        for cell in cells:
            if isinstance(cell.value, str): cell.data_type = "s"
    return book

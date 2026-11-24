"""Per-kind form extensions; core identity and finance fields remain protected."""
import re
from copy import deepcopy
from sqlalchemy import select, func
from fastapi import HTTPException
from .catalog import CATALOG, SCOPED_KINDS, SCOPES, TRANSPORTS, f
from .geo_catalog import AVINA_GALLERY, AVINA_IMAGE, KINDS as GEOGRAPHY_KINDS
from .models import CatalogField
from .finance import fail, audit

FIELD_TYPES = {"text": "متن کوتاه", "textarea": "متن چندخطی", "number": "عدد صحیح", "select": "فهرست انتخابی", "checkbox": "بله / خیر", "date": "تاریخ", "time": "ساعت", "email": "ایمیل"}
PROTECTED = {"title", "status", "external_id", "price", "currency", "flight_currency", "scope", "transport", "sort_order", "price_mode", "section", "cash_price", "deposit_percent", "monthly_interest_percent", "down_payment", "monthly_installment", "default_months", "service_amount", "visa_mode", "visa_amount"}


def protected(field):
    return field["key"] in PROTECTED or field.get("geo_core") or field.get("rail_core") or field.get("required") or field.get("publish_required") or bool(field.get("required_when")) or field["type"] in {"relation", "multirelation", "repeat"}


def definitions(db, kind):
    return list(db.scalars(select(CatalogField).where(CatalogField.kind == kind).order_by(CatalogField.sort_order, CatalogField.created_at)))


def catalog_config(db, kind):
    config = deepcopy(CATALOG[kind])
    rows = definitions(db, kind)
    disabled = {row.key for row in rows if row.field_type == "builtin" and not row.active}
    config["fields"] = [field for field in config["fields"] if field["key"] not in disabled or protected(field)]
    for row in rows:
        if row.field_type == "builtin" or not row.active:
            continue
        conditions = {}
        if row.scope: conditions["scope"] = [row.scope]
        if row.transport: conditions["transport"] = [row.transport]
        config["fields"].append(f(row.key, row.label, row.field_type, options=row.options, publish_required=row.required, when=conditions, custom=True))
    return config


def public_details(db, kind, details, rows=None):
    rows = definitions(db, kind) if rows is None else rows
    permitted_custom = {row.key for row in rows if row.active and row.public and row.field_type != "builtin"}
    disabled = {row.key for row in rows if not row.active}
    if kind in GEOGRAPHY_KINDS:
        disabled -= {field["key"] for field in CATALOG[kind]["fields"] if field.get("geo_core")}
    result = {key: value for key, value in details.items() if key not in {"internal_note", "price_source"} and key not in disabled and (not key.startswith("custom_") or key in permitted_custom)}
    if kind in GEOGRAPHY_KINDS:
        avina_image = result.pop(AVINA_IMAGE, None)
        avina_gallery = result.pop(AVINA_GALLERY, None)
        if isinstance(avina_image, str) and avina_image:
            result["image"] = avina_image
            result.pop("alt", None)
        if isinstance(avina_gallery, list) and avina_gallery and "gallery" not in disabled:
            native_gallery = result.get("gallery")
            if not isinstance(native_gallery, list):
                native_gallery = []
            result["gallery"] = list(dict.fromkeys(asset for asset in avina_gallery + native_gallery if isinstance(asset, str)))
    return without_room_inventory(result) if kind == "hotels" else result


def without_room_inventory(value):
    """Keep stock private without altering the admin's stored room tariffs."""
    if isinstance(value, dict):
        return {key: without_room_inventory(item) for key, item in value.items() if key != "rooms_available"}
    if isinstance(value, list):
        return [without_room_inventory(item) for item in value]
    return value


def save_field(db, user, kind, data):
    from .catalog_service import integer
    identifier = str(data.get("id", ""))
    row = db.get(CatalogField, identifier) if identifier else None
    if identifier and (not row or row.kind != kind or row.field_type == "builtin"):
        raise HTTPException(404)
    if row and integer(data.get("version")) != row.version:
        raise HTTPException(409, "تعریف فیلد هم‌زمان تغییر کرده است؛ صفحه را تازه کنید.")
    key = row.key if row else "custom_" + str(data.get("key", "")).strip().removeprefix("custom_")
    if not re.fullmatch(r"custom_[a-z][a-z0-9_]{0,59}", key):
        fail("شناسه فیلد باید با حرف انگلیسی شروع شود و فقط حرف کوچک، عدد و زیرخط داشته باشد.")
    label = str(data.get("label", "")).strip()
    field_type = str(data.get("field_type", "text"))
    if not label or len(label) > 160 or field_type not in FIELD_TYPES:
        fail("عنوان و نوع فیلد معتبر وارد کنید.")
    if row and row.field_type != field_type:
        fail("نوع فیلد موجود ثابت است؛ برای نوع متفاوت یک فیلد جدید بسازید.")
    options = []
    if field_type == "select":
        for line in str(data.get("options", "")).splitlines():
            if not line.strip(): continue
            value, _, title = line.strip().partition("|")
            if not value or len(value) > 80 or len(title or value) > 160: fail("گزینه انتخابی معتبر نیست.")
            options.append([value, title or value])
        if not options or len(options) > 40 or len({pair[0] for pair in options}) != len(options):
            fail("بین ۱ تا ۴۰ گزینه یکتا وارد کنید؛ هر گزینه در یک خط.")
        options.insert(0, ["", "انتخاب کنید…"])
    scope, transport = str(data.get("scope", "")), str(data.get("transport", ""))
    if scope and (kind not in SCOPED_KINDS or scope not in SCOPES): fail("محدوده فیلد معتبر نیست.")
    if transport and (kind not in {"tickets", "tours"} or transport not in dict(TRANSPORTS)): fail("نوع سفر فیلد معتبر نیست.")
    if not row:
        count = db.scalar(select(func.count()).select_from(CatalogField).where(CatalogField.kind == kind, CatalogField.field_type != "builtin"))
        if count >= 20: fail("در هر بخش حداکثر ۲۰ فیلد سفارشی قابل تعریف است.")
        row = CatalogField(kind=kind, key=key)
        db.add(row)
    row.label, row.field_type, row.options = label, field_type, options
    row.scope, row.transport = scope, transport
    row.required, row.active, row.public = data.get("required") == "on", data.get("active") == "on", data.get("public") == "on"
    if row.required and field_type == "checkbox": fail("فیلد بله / خیر نمی‌تواند الزامی باشد؛ خیر هم پاسخ معتبر است.")
    row.sort_order = integer(data.get("sort_order", "0"))
    db.flush()
    audit(db, user.username, "catalog.field_saved", row.id, kind + ": " + row.key)
    return row


def toggle_builtin(db, user, kind, key):
    field = next((field for field in CATALOG[kind]["fields"] if field["key"] == key), None)
    if not field or protected(field): fail("این فیلد برای عملکرد خدمت ضروری است و غیرفعال نمی‌شود.")
    row = db.scalar(select(CatalogField).where(CatalogField.kind == kind, CatalogField.key == key).with_for_update())
    if row: row.active = not row.active
    else:
        row = CatalogField(kind=kind, key=key, label=field["label"], field_type="builtin", active=False)
        db.add(row)
    db.flush()
    audit(db, user.username, "catalog.field_toggled", row.id, str(row.active))

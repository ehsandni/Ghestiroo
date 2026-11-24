"""Country/destination editors and transaction-safe, scoped display priorities."""
import re
from sqlalchemy import select, text, func
from .models import Catalog
from .catalog_form_rules import field_fail

KINDS = {"countries", "destinations"}
AVINA_IMAGE = "avina_geography_image"
AVINA_GALLERY = "avina_geography_gallery"


def configure(catalog, f):
    # Keep legacy storage keys/relations so hotels, tickets and imports still resolve them.
    catalog["countries"]["fields"] = [
        f("title", "نام کشور", required=True),
        f("flag", "کد کشور", required=True, pattern="[A-Z]{2}", maxlength=2, uppercase=True),
        f("image", "تصویر کارت مقصد", "file"), f("alt", "متن جایگزین تصویر"),
        f("sort_order", "اولویت نمایش کشور", "number"),
        f("status", "وضعیت", "select", options=[("draft", "پیش‌نویس"), ("published", "انتشار"), ("archived", "بایگانی")]),
        f("flag_image", "تصویر پرچم کشور", "file"),
    ]
    catalog["destinations"]["fields"] = [
        f("country", "کشور مقصد", "relation", required=True, target="countries"),
        f("title", "نام شهر یا مقصد", required=True),
        f("airport", "کد فرودگاه", pattern="[A-Z]{3}", maxlength=3, uppercase=True),
        f("province", "استان؛ برای شهرهای ایران"),
        f("summary", "توضیحات خلاصه"), f("body", "توضیحات کامل مقصد", "textarea"),
        f("image", "تصویر کارت مقصد", "file"), f("alt", "متن جایگزین تصویر"),
        f("sort_order", "اولویت نمایش شهر در کشور", "number"),
        f("featured", "نمایش در شهرهای محبوب", "checkbox"),
        f("status", "وضعیت", "select", options=[("draft", "پیش‌نویس"), ("published", "انتشار"), ("archived", "بایگانی")]),
    ]
    for kind in KINDS:
        for field in catalog[kind]["fields"]:
            field["geo_core"] = True
            if field["key"] == "image":
                field["help"] = "تبدیل خودکار به WebP؛ اولویت تصویر مقصد از تنظیمات محدوده سفر پیروی می‌کند."
            if field["type"] == "file": field["removable"] = True


def lock_editor(db, item):
    if db.bind.dialect.name == "postgresql":
        # Also serializes inserts into an empty country/scope. Released on commit/rollback.
        db.execute(text("SELECT pg_advisory_xact_lock(21470521)"))
    if item: db.refresh(item)


def validate(db, kind, details, values, item):
    if kind == "countries":
        code = details.get("flag", "")
        if not re.fullmatch(r"[A-Z]{2}", code):
            field_fail("flag", "کد کشور باید دو حرف انگلیسی باشد؛ مانند TR.")
        duplicate = db.scalar(select(Catalog).where(Catalog.kind == kind, Catalog.id != (item.id if item else ""), func.upper(Catalog.details["flag"].as_string()) == code))
        if duplicate: field_fail("flag", f"این کد برای کشور «{duplicate.title}» ثبت شده است.")
    else:
        country = db.get(Catalog, details.get("country"))
        if not country or country.kind != "countries": field_fail("country", "کشور را از فهرست کشورهای تعریف‌شده انتخاب کنید.")
        if values.get("status") == "published" and country.status != "published":
            field_fail("country", "برای انتشار مقصد، ابتدا کشور آن را منتشر کنید.")


def assign_priority(db, kind, details, values, data, item):
    query = select(Catalog).where(Catalog.kind == kind, Catalog.id != (item.id if item else ""))
    if kind == "destinations": query = query.where(Catalog.details["country"].as_string() == details["country"])
    rows = list(db.scalars(query.order_by(Catalog.sort_order.desc())))
    rank = values.get("sort_order") or (max((r.sort_order for r in rows), default=0) + 1)
    if rank < 1 or rank > 2_000_000_000: field_fail("sort_order", "اولویت را بین ۱ و ۲٬۰۰۰٬۰۰۰٬۰۰۰ وارد کنید.")
    occupant = next((r for r in rows if r.sort_order == rank), None)
    if occupant:
        if data.get("insert_priority") != "on":
            field_fail("sort_order", f"اولویت {rank} برای «{occupant.title}» ثبت شده است. برای جابه‌جایی ردیف‌های بعد، گزینهٔ درج در این اولویت را فعال کنید.")
        if any(r.sort_order >= 2_000_000_000 for r in rows): field_fail("sort_order", "اولویت از محدوده مجاز فراتر می‌رود.")
        # Move the edited row aside before shifting into its old position. Each
        # descending flush respects immediate unique indexes on both databases.
        if item:
            item.sort_order = -item.sort_order
            db.flush()
        for row in rows:
            if row.sort_order >= rank:
                row.sort_order += 1
                db.flush()
    values["sort_order"] = rank


def page(request, db, kind, render):
    from .catalog_fields import catalog_config
    from .catalog import defaults
    item = db.get(Catalog, getattr(request.state, "catalog_edit", request.query_params.get("edit", "")))
    if item and item.kind != kind:
        from fastapi import HTTPException
        raise HTTPException(404)
    countries = list(db.scalars(select(Catalog).where(Catalog.kind == "countries").order_by(Catalog.sort_order, Catalog.title)))
    all_rows = list(db.scalars(select(Catalog).where(Catalog.kind == kind).order_by(Catalog.sort_order, Catalog.title)))
    destinations = list(db.scalars(select(Catalog).where(Catalog.kind == "destinations").order_by(Catalog.sort_order))) if kind == "destinations" else []
    q = request.query_params.get("q", "")[:100].strip()
    country_filter = request.query_params.get("country", "")
    status_filter = request.query_params.get("status", "")
    items = [r for r in all_rows if (not q or q.casefold() in r.title.casefold()) and (not country_filter or kind != "destinations" or r.details.get("country") == country_filter) and (not status_filter or r.status == status_filter)]
    try: number = max(1, min(10000, int(request.query_params.get("page", "1"))))
    except ValueError: number = 1
    number = min(number, max(1, (len(items) + 29) // 30))
    values = {**item.details, "title":item.title, "status":item.status, "sort_order":item.sort_order} if item else {"status":"draft", "country":country_filter}
    if hasattr(request.state, "catalog_values"): values.update(request.state.catalog_values)
    if not item and not values.get("sort_order"):
        values["sort_order"] = max((r.sort_order for r in all_rows if kind == "countries" or r.details.get("country") == values.get("country")), default=0) + 1
    index = [dict(id=r.id, title=r.title, country=r.details.get("country", ""), rank=r.sort_order) for r in all_rows]
    airports = [dict(code=r.details["airport"].upper(), city=r.title, country=r.details.get("country", "")) for r in destinations if re.fullmatch(r"[A-Za-z]{3}", r.details.get("airport", ""))]
    config = catalog_config(db, kind)
    context = dict(title=config["title"], active=kind, kind=kind, config=config, item=item, values=defaults(kind, values), items=items[(number-1)*30:number*30], total=len(items), page=number, q=q, country_filter=country_filter, status_filter=status_filter, countries=countries, country_names={r.id:r.title for r in countries}, relations={"countries":countries}, editor=[], city_choices=[], form_errors=getattr(request.state,"catalog_errors",[]), geo_data=dict(priorities=index, airports=airports))
    return render(request, db, "geo-list.html" if request.query_params.get("partial") == "list" else "geo-catalog.html", **context)

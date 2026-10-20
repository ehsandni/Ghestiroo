from .catalog_form_rules import field_fail, field_location
"""One company directory; retain existing IDs, including legacy bus companies."""
import re
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select, or_
from .db import session
from .models import Catalog
from .security import require, form_data
from .storage import save_upload
from .finance import audit, fail

TYPES = {"flight": "هواپیمایی", "train": "ریلی", "bus": "اتوبوس‌رانی"}
KINDS = ("airlines", "bus-companies")


def mode(row):
    return "bus" if row.kind == "bus-companies" else row.details.get("transport", "flight")


def company_choices(db, selected=()):
    rows = db.scalars(select(Catalog).where(Catalog.kind.in_(KINDS), or_(Catalog.status != "archived", Catalog.id.in_(list(selected)))).order_by(Catalog.title, Catalog.id))
    return [dict(id=r.id, title=r.title, kind=r.kind, transport=mode(r), image=r.details.get("image", ""), status=r.status, version=r.version) for r in rows if mode(r) in TYPES]


def company_page(request, db, render):
    require(request, db, "catalog")
    item = db.get(Catalog, request.query_params.get("edit", ""))
    if item and item.kind not in KINDS: raise HTTPException(404)
    transport = request.query_params.get("transport", "")
    if transport not in TYPES: transport = ""
    query = request.query_params.get("q", "")[:100].strip()
    choices = company_choices(db)
    items = [r for r in choices if (not transport or r["transport"] == transport) and (not query or normalize(query) in normalize(r["title"]))]
    return render(request, db, "companies.html", title="شرکت‌های حمل‌ونقل", active="airlines", item=item, items=items,
                  types=TYPES, transport_filter=transport, q=query, selected_transport=mode(item) if item else transport or "flight")


def normalize(value):
    return re.sub(r"\s+", " ", value.replace("ي", "ی").replace("ك", "ک").replace("\u200c", " ")).strip().casefold()


def register_companies(app, redirect):
    @app.get("/admin/companies/options")
    def options(request: Request, db=Depends(session, scope="function")):
        require(request, db, "catalog")
        return {"companies": company_choices(db)}

    @app.post("/admin/companies/save")
    async def save(request: Request, db=Depends(session, scope="function")):
        user, data = await form_data(request, db, "catalog")
        item = db.get(Catalog, data.get("id")) if data.get("id") else None
        if data.get("id") and (not item or item.kind not in KINDS): raise HTTPException(404)
        if item and str(item.version) != data.get("version"): raise HTTPException(409, "اطلاعات شرکت تغییر کرده است؛ صفحه را تازه کنید.")
        title = str(data.get("title", "")).strip()
        transport, status = str(data.get("transport", "")), str(data.get("status", ""))
        if not title or len(title) > 240: field_fail("title","نام شرکت را حداکثر در ۲۴۰ نویسه وارد کنید.")
        if transport not in TYPES or status not in {"published", "draft"}: field_fail("transport","نوع و وضعیت شرکت معتبر نیست.")
        if item and transport != mode(item): field_fail("transport","نوع شرکت قابل تغییر نیست؛ شرکت نوع دیگر را جداگانه تعریف کنید.")
        if any(r["id"] != (item.id if item else None) and r["transport"] == transport and normalize(r["title"]) == normalize(title) for r in company_choices(db)):
            field_fail("title","شرکتی با همین نام و نوع وجود دارد؛ همان شرکت را ویرایش کنید.")
        details = dict(item.details) if item else {}
        with field_location("image"):
            uploaded = await save_upload(db, data.get("image"), False)
        if uploaded: details["image"] = uploaded
        details["alt"] = "لوگوی " + title
        if not item:
            item = Catalog(kind="airlines")
            db.add(item)
        if item.kind == "airlines": details["transport"] = transport
        item.title, item.status, item.details = title, status, details
        db.flush()
        audit(db, user.username, "company.saved", item.id, transport + ": " + title)
        return redirect("/admin/catalog/airlines?edit=" + item.id, "شرکت ذخیره شد.")

    @app.post("/admin/companies/{identifier}/archive")
    async def archive(request: Request, identifier: str, db=Depends(session, scope="function")):
        user, data = await form_data(request, db, "catalog")
        item = db.get(Catalog, identifier)
        if not item or item.kind not in KINDS: raise HTTPException(404)
        if str(item.version) != data.get("version"): raise HTTPException(409, "اطلاعات شرکت تغییر کرده است؛ صفحه را تازه کنید.")
        item.status = "archived"
        audit(db, user.username, "company.archived", item.id, item.title)
        return redirect("/admin/catalog/airlines", "شرکت بایگانی شد؛ سوابق قبلی حفظ شدند.")

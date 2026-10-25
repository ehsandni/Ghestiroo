"""Isolated bus CMS and request endpoints, using the existing staff/customer gates."""
import json
import re
from copy import deepcopy
from datetime import timedelta
from zoneinfo import ZoneInfo
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select, func
from .db import session
from .models import Catalog, TravelRequest, RequestMessage, now
from .security import require, form_data
from .catalog_form_rules import field_location
from .journey import portal_customer
from .finance import audit, fail
from .storage import save_upload
from .catalog_service import digits, safe_link
from .bus_schema import SCHEMA
from .catalog_editor import bus_sections, editor_relations
from .bus_rules import records, catalog_query, validate, public_offer, quote, digest, age_on, group_money, instant, INSTALLMENT_MONTHS, DEFAULT_MONTHS


async def payload(request):
    raw = bytearray()
    async for chunk in request.stream():
        raw.extend(chunk)
        if len(raw) > 65536: raise HTTPException(413, "حجم اطلاعات بیشتر از حد مجاز است.")
    try: data = json.loads(raw)
    except (ValueError, UnicodeDecodeError): fail("اطلاعات ارسالی معتبر نیست.")
    if not isinstance(data, dict): fail("اطلاعات ارسالی معتبر نیست.")
    return data


def selected_offer(db, data, lock=False):
    identifier = data.get("service_id")
    if not isinstance(identifier, str) or not re.fullmatch(r"[a-zA-Z0-9-]{1,80}", identifier): fail("سرویس انتخاب‌شده معتبر نیست.")
    # Lock all dependencies in stable order for a consistent submission snapshot.
    if lock:
        list(db.scalars(catalog_query().order_by(Catalog.id).with_for_update()))
    rows = records(db)
    source = rows.get(identifier)
    offer = public_offer(source, rows) if source else None
    if not offer or offer["availability"] in {"closed", "sold_out"}: raise HTTPException(410, "این سرویس دیگر قابل درخواست نیست؛ سرویس دیگری را انتخاب کنید.")
    if data.get("revision") != offer["revision"]: raise HTTPException(409, "شرایط، قیمت یا موجودی تغییر کرده است؛ سرویس را دوباره انتخاب کنید.")
    return source, offer


def passenger_intake(offer, rows, priced):
    clean, identities = [], set()
    for index, row in enumerate(rows):
        person = {}
        for key, label in [("first_name", "نام"), ("last_name", "نام خانوادگی"), ("nationality", "ملیت"), ("document_type", "نوع مدرک"), ("document_number", "شماره مدرک")]:
            value = row.get(key)
            if not isinstance(value, str) or not 1 <= len(value.strip()) <= 100: fail(f"مسافر {index+1}: {label} معتبر لازم است.")
            person[key] = value.strip()
        person["nationality"] = person["nationality"].upper()
        if not re.fullmatch("[A-Z]{2}", person["nationality"]): fail("ملیت را با کد دوحرفی معتبر وارد کنید.")
        age_on(row.get("birth_date"), offer["departure_date"])
        person["birth_date"] = row["birth_date"]
        person["needs_seat"] = priced["lines"][index]["needs_seat"]
        number = digits(person["document_number"]).upper()
        typ = person["document_type"]
        if offer["scope"] == "international" and typ != "passport": fail("مسیر خارجی به گذرنامه نیاز دارد.")
        if typ == "national_id":
            if person["nationality"] != "IR" or not re.fullmatch(r"[0-9]{10}", number) or len(set(number)) == 1: fail("کد ملی ایرانی معتبر نیست.")
            remainder = sum(int(number[i])*(10-i) for i in range(9)) % 11
            if int(number[-1]) != (remainder if remainder < 2 else 11-remainder): fail("کد ملی معتبر نیست.")
        elif typ in {"passport", "residence"}:
            if not re.fullmatch(r"[A-Z0-9]{5,30}", number): fail("شماره مدرک معتبر نیست.")
            if typ == "residence" and (offer["scope"] != "domestic" or person["nationality"] == "IR"): fail("مدرک اقامت برای اتباع در مسیر داخلی قابل استعلام است.")
            # Domestic foreign nationals stay domestic; acceptable documents are checked by operations.
            if typ == "passport":
                expiry = row.get("expiry", "")
                try:
                    from datetime import date
                    date.fromisoformat(expiry)
                except (ValueError, TypeError): fail("تاریخ انقضای گذرنامه معتبر نیست.")
                end = instant(offer["arrival"] or offer["departure"]).astimezone(ZoneInfo(offer["destination"]["timezone"] if offer["arrival"] else offer["origin"]["timezone"])).date().isoformat()
                if expiry < end: fail("گذرنامه تا پایان این مسیر معتبر نیست.")
                person["expiry"] = expiry
        else: fail("نوع مدرک معتبر نیست.")
        identity = (person["nationality"], typ, number)
        if identity in identities: fail("شماره مدرک مسافران تکراری است.")
        identities.add(identity); person["document_number"] = number
        clean.append(person)
    return clean


def journey_quote(db, data, lock=False):
    source, offer = selected_offer(db, data, lock=lock)
    trip = data.get("trip", "round" if data.get("return_service_id") else "one-way")
    if not isinstance(trip, str) or trip not in {"one-way", "round"}: fail("نوع سفر معتبر نیست.")
    priced = quote(offer, source.details, data.get("passengers"), data.get("extras", []), data.get("months", DEFAULT_MONTHS))
    back = None
    if trip == "round":
        back_source, back = selected_offer(db, dict(service_id=data.get("return_service_id"), revision=data.get("return_revision")))
        if (offer["id"] == back["id"] or offer["scope"] != back["scope"] or
            offer["origin"]["city_id"] != back["destination"]["city_id"] or
            offer["destination"]["city_id"] != back["origin"]["city_id"]): fail("مسیر برگشت باید معکوس شهرهای مسیر رفت و در همان محدوده باشد.")
        if instant(back["departure"]) <= instant(offer["arrival"] or offer["departure"]): fail("زمان حرکت برگشت باید پس از پایان مسیر رفت باشد.")
        priced["return_quote"] = quote(back, back_source.details, data.get("passengers"), data.get("return_extras", []), data.get("months", DEFAULT_MONTHS))
        priced["token"] = digest({k:v for k,v in priced.items() if k != "token"})
    elif any(data.get(k) for k in ["return_service_id", "return_revision", "return_extras", "return_seats", "return_preference"]):
        fail("سفر یک‌طرفه نمی‌تواند سرویس برگشت داشته باشد.")
    return source, offer, back, priced


def request_leg(offer, priced, passengers, choices, preference):
    people = passenger_intake(offer, passengers, priced)
    if not isinstance(choices, list) or any(not isinstance(s, str) for s in choices) or len(set(choices)) != len(choices): fail("انتخاب صندلی معتبر نیست.")
    if offer["inventory_mode"] == "snapshot":
        free = {s["number"] for s in offer["seat_states"] if s["status"] == "free"}
        if len(choices) != priced["seats"] or not set(choices) <= free: raise HTTPException(409, "صندلی انتخاب‌شده دیگر قابل درخواست نیست یا تعداد صندلی‌ها با مسافران تطبیق ندارد.")
    elif choices: fail("این سرویس نقشه معتبر ندارد؛ ترجیح صندلی را ثبت کنید.")
    if not isinstance(preference, str) or len(preference) > 500: fail("ترجیح صندلی حداکثر ۵۰۰ حرف است.")
    cursor = iter(choices)
    for person in people: person["seat"] = next(cursor, None) if person["needs_seat"] else None
    return dict(offer=deepcopy(offer), quote=priced, passengers=people, preference=preference.strip())


def register_buses(app, render, redirect):
    @app.get("/admin/buses")
    def start(request: Request, db=Depends(session, scope="function")):
        require(request, db, "catalog")
        return redirect("/admin/buses/services")

    @app.get("/admin/buses/{kind}")
    def editor(request: Request, kind: str, db=Depends(session, scope="function")):
        require(request, db, "catalog")
        if kind not in SCHEMA: raise HTTPException(404)
        if kind == "companies":
            from urllib.parse import urlencode
            return redirect("/admin/catalog/airlines?" + urlencode({"transport":"bus", "edit":request.query_params.get("edit", "")}))
        if kind == "services":
            from .ticket_lifecycle import archive_expired_tickets
            archive_expired_tickets(db)
        rows = records(db)
        item = rows.get(request.query_params.get("edit", ""))
        if item and item.kind != "bus-"+kind: raise HTTPException(404)
        values = {f["key"]:f["default"] for f in SCHEMA[kind][1]}
        scope_filter = request.query_params.get("scope", "")
        if scope_filter not in {"domestic", "international"} or kind not in {"services", "page-content"}:
            scope_filter = ""
        if scope_filter and not item: values["scope"] = scope_filter
        if item: values.update(item.details)
        if kind == "services":
            values["final_quotes"] = [dict(row, months=row.get("months", 12)) for row in values.get("final_quotes", [])]
        archived=request.query_params.get("view")=="deleted"
        listed = [r for r in rows.values() if r.kind == "bus-"+kind and (r.status=="archived")==archived]
        if scope_filter:
            listed = [r for r in listed if r.details.get("scope") == scope_filter or
                      (kind == "page-content" and r.details.get("scope") in {None, "", "all"})]
        relation_labels = {}
        for row in rows.values():
            if row.kind == "bus-cities":
                relation_labels[row.id] = f"{row.title} · {row.details.get('country', '')} · {row.details.get('timezone', '')}"
            elif row.kind == "bus-terminals":
                city = rows.get(row.details.get("city"))
                relation_labels[row.id] = f"{city.title}، {row.title} · {city.details.get('country', '')}" if city else row.title
        preview = None
        previews = {}
        if kind == "services" and values.get("cash_price"):
            preview = group_money(values, values["cash_price"], 1, 1)
            previews = {months:group_money(values, values["cash_price"], 1, 1, months=months) for months in INSTALLMENT_MONTHS}
        from .transport_companies import company_choices
        return render(request, db, "buses.html", title=SCHEMA[kind][0], archived=archived, active="buses", schema=SCHEMA, kind=kind, fields=SCHEMA[kind][1], values=values, item=item, preview=preview, editor_groups=bus_sections(SCHEMA[kind][1]), preview_relations=editor_relations(rows.values()) if kind=='services' else {}, company_choices=company_choices(db, [values.get("company")] if values.get("company") else []) if kind=='services' else [],
                      previews=previews, default_months=DEFAULT_MONTHS, installment_months=INSTALLMENT_MONTHS, scope_filter=scope_filter, relation_labels=relation_labels, items=sorted(listed, key=lambda r:(r.sort_order, r.title)), relations={k:[r for r in rows.values() if (r.kind == "bus-"+k or (k == "companies" and r.kind == "airlines")) and r.status != "archived"] for k in SCHEMA})

    @app.post("/admin/buses/{kind}/save")
    async def save(request: Request, kind: str, db=Depends(session, scope="function")):
        user, data = await form_data(request, db, "catalog")
        if kind not in SCHEMA: raise HTTPException(404)
        rows = records(db)
        item = rows.get(data.get("id", ""))
        if data.get("id") and (not item or item.kind != "bus-"+kind): raise HTTPException(404)
        if item and str(item.version) != data.get("version"): raise HTTPException(409, "نسخه جدیدتر ثبت شده؛ صفحه را تازه کنید.")
        title = str(data.get("title", "")).strip()
        status = data.get("status", "draft")
        if not 1 <= len(title) <= 240 or status not in {"draft", "published", "archived"}: fail("عنوان و وضعیت معتبر لازم است.")
        details = {}
        for field in SCHEMA[kind][1]:
            key, typ = field["key"], field["type"]
            with field_location(key):
                raw = data.get(key, "")
                if typ == "file":
                    details[key] = await save_upload(db, raw, False) or (item.details.get(key, "") if item else "")
                    continue
                if typ == "repeat":
                    try: value = json.loads(raw or "[]")
                    except (ValueError, TypeError): fail("ردیف‌ها معتبر نیستند.")
                    if not isinstance(value, list) or len(value) > 100 or any(not isinstance(r, dict) for r in value): fail("حداکثر ۱۰۰ ردیف معتبر وارد کنید.")
                    allowed = {r[0]:r[2] for r in field["options"]}
                    for row in value:
                        if set(row)-set(allowed): fail("ستون ناشناخته در ردیف‌ها وجود دارد.")
                        for col, coltype in allowed.items():
                            entry = str(row.get(col, "")).strip()
                            if len(entry) > 1000: fail("متن ردیف طولانی است.")
                            if coltype == "number":
                                try: entry = int(digits(entry))
                                except ValueError: fail("مقدار عددی ردیف را کامل کنید.")
                            row[col] = entry
                elif typ == "number":
                    try: value = int(digits(raw)) if str(raw).strip() else None
                    except ValueError: fail("مقدار عددی معتبر نیست.")
                else:
                    value = str(raw).strip()
                    if len(value) > 8000: fail("متن بیش از حد مجاز است.")
                    if typ == "url" and value:
                        safe_link(value)
                        if not value.startswith("https://"): fail("منبع قواعد باید نشانی https معتبر باشد.")
                details[key] = value
        validate(kind, details, status, rows)
        if kind == "page-content" and not details.get("scope"): details["scope"] = "all"
        if not item:
            item = Catalog(kind="bus-"+kind)
            db.add(item)
        item.title, item.status, item.details = title, status, details
        try: item.sort_order = int(str(data.get("sort_order", "0")))
        except ValueError: fail("ترتیب نمایش معتبر نیست.")
        db.flush()
        audit(db, user.username, "bus.saved", item.id, "kind="+kind+"; status="+status)
        scope_query = "&scope="+details["scope"] if kind in {"services", "page-content"} and details.get("scope") in {"domestic", "international"} else ""
        return redirect("/admin/buses/"+kind+"?edit="+item.id+scope_query, "ذخیره شد؛ پیشنهادهای صفحه از سرویس‌های معتبر منتشرشده ساخته می‌شوند.")

    @app.post("/admin/buses/{kind}/{item_id}/{action}")
    async def remove_or_restore(request: Request, kind: str, item_id: str, action: str, db=Depends(session, scope="function")):
        user,data=await form_data(request,db,"catalog")
        item=db.get(Catalog,item_id)
        if kind not in SCHEMA or not item or item.kind!="bus-"+kind or action not in {"archive","restore"}: raise HTTPException(404)
        if str(item.version)!=data.get("version"): raise HTTPException(409,"این رکورد تغییر کرده است؛ فهرست را تازه کنید.")
        item.status="draft" if action=="restore" else "archived"
        audit(db,user.username,"bus."+action,item.id,item.title)
        return redirect("/admin/buses/"+kind,"به‌صورت پیش‌نویس بازیابی شد." if action=="restore" else "حذف شد؛ سوابق مرتبط حفظ شدند.")

    @app.get("/internal/buses/catalog")
    def catalog(db=Depends(session, scope="function")):
        rows = records(db)
        offers = [value for item in sorted(rows.values(), key=lambda r:(r.sort_order, r.title)) if item.kind == "bus-services" and (value := public_offer(item, rows))]
        content = [dict(id=r.id, title=r.title, **r.details) for r in sorted(rows.values(), key=lambda r:(r.sort_order, r.title)) if r.kind == "bus-page-content" and r.status == "published"]
        return dict(offers=offers, content=content)

    @app.post("/internal/buses/quote")
    async def pricing(request: Request, db=Depends(session, scope="function")):
        data = await payload(request)
        _, _, _, priced = journey_quote(db, data)
        return priced

    @app.post("/internal/customer/bus-requests")
    async def submit(request: Request, db=Depends(session, scope="function")):
        customer = portal_customer(request, db)
        data = await payload(request)
        key = data.get("submission_key")
        if not isinstance(key, str) or not re.fullmatch(r"[a-zA-Z0-9-]{16,64}", key): fail("شناسه ارسال معتبر نیست.")
        fingerprint = digest(data)
        existing = db.scalar(select(TravelRequest).where(TravelRequest.customer_id == customer.id, TravelRequest.submission_key == key))
        if existing:
            if not existing.bus_details or existing.bus_details.get("submission_hash") != fingerprint: raise HTTPException(409, "شناسه ارسال قبلاً برای اطلاعات دیگری استفاده شده است.")
            return dict(ok=True, id=existing.id)
        if db.scalar(select(func.count()).select_from(TravelRequest).where(TravelRequest.customer_id == customer.id, TravelRequest.created_at > now()-timedelta(hours=1))) >= 10: raise HTTPException(429, "درخواست‌های شما ثبت شده‌اند؛ در کارتابل همان درخواست پیگیری کنید.")
        source, offer, back, priced = journey_quote(db, data, lock=True)
        if data.get("quote_token") != priced["token"]: raise HTTPException(409, "قیمت یا ترکیب مسافران تغییر کرده است؛ خلاصه را دوباره بررسی کنید.")
        snapshot = request_leg(offer, priced, data["passengers"], data.get("seats", []), data.get("preference", ""))
        snapshot.update(submission_hash=fingerprint, trip="round" if back else "one-way")
        if back:
            snapshot["return_leg"] = request_leg(back, priced["return_quote"], data["passengers"], data.get("return_seats", []), data.get("return_preference", ""))
        people = snapshot["passengers"]
        item = TravelRequest(customer_id=customer.id, submission_key=key, kind="travel", service="bus", title=("اتوبوس "+("رفت‌وبرگشت " if back else "")+offer["origin"]["city"]+" به "+offer["destination"]["city"])[:240], destination=offer["destination"]["city"][:160], travel_date=offer["departure_date"], travelers=len(people), bus_details=snapshot)
        db.add(item); db.flush()
        db.add(RequestMessage(request_id=item.id, author_kind="customer", author_name=customer.name, body=f"درخواست اتوبوس {offer['title']} برای {len(people)} مسافر و {priced['seats']} صندلی ثبت شد. انتخاب صندلی و قیمت برای بررسی ارسال شده است؛ صدور یا رزرو قطعی انجام نشده است."))
        audit(db, "customer:"+customer.external_user_id, "bus_request.created", item.id, "service="+source.id)
        return dict(ok=True, id=item.id)

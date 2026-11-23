"""Published hotels and hotel requests, using the existing customer inbox."""
import hashlib
import json
import re
from datetime import timedelta
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select, func
from .db import session
from .models import Catalog, TravelRequest, RequestMessage, Activity, now
from .catalog_fields import definitions, public_details
from .hotel_rules import stay_values, public_rooms, today, calendar
from .finance import fail, audit
from .journey import portal_customer

def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()

def extra_fields(fields, details):
    result = []
    for field in fields:
        if not field.active or not field.public or not field.key.startswith("custom_"):
            continue
        if field.scope and field.scope != details.get("scope"):
            continue
        value = details.get(field.key)
        if value is None or value == "" or not isinstance(value, (str, int, bool)):
            continue
        if isinstance(value, bool): value = "بله" if value else "خیر"
        elif field.field_type == "select": value = dict(field.options).get(str(value), value)
        result.append(dict(key=field.key, label=field.label, value=value))
    return result

def hotel_profile(item, countries, destinations, details, fields):
    details = dict(details)
    if type(details.get("stars")) is not int or not 0 <= details["stars"] <= 5: details["stars"] = 0
    destination = destinations.get(details.get("destination"))
    country = countries.get(details.get("country") or (destination.details.get("country") if destination else ""))
    profile_fields = (
        ("chain_name", "زنجیره هتل"),
        ("website", "وب‌سایت هتل"),
        ("avina_room_types" if details.get("avina_room_types") else "room", "انواع اتاق"),
        ("avina_meal_services" if details.get("avina_meal_services") else "service", "خدمات پذیرایی"),
    )
    profile_extras = [
        dict(key=key, label=label, value=details[key])
        for key, label in profile_fields
        if isinstance(details.get(key), str) and details[key].strip()
    ]
    return dict(id=item.id, version=item.version, title=item.title, featured=details.get("featured") is True, scope=details.get("scope"),
        country=country.title if country else "", province=details.get("province", ""),
        city=details.get("city") or (destination.title if destination else ""),
        **{key: details.get(key, "") for key in ("latin_title", "district", "address", "stars", "summary", "body", "rules", "refund_rules", "amenities", "image", "discovery_image", "alt", "gallery", "check_in", "check_out", "local_charges", "entry_requirements", "passport_notes", "reception_documents")},
        extra_fields=profile_extras + extra_fields(fields, details))

def hotel_data(item, countries, destinations, stay, details, fields):
    return {**hotel_profile(item, countries, destinations, details, fields), "rooms": public_rooms(item.details, stay)}

async def payload(request):
    if not request.headers.get("content-type", "").startswith("application/json"): raise HTTPException(415)
    raw = bytearray()
    async for chunk in request.stream():
        raw.extend(chunk)
        if len(raw) > 8192: raise HTTPException(413)
    try: data = json.loads(raw)
    except (ValueError, UnicodeDecodeError): fail("اطلاعات درخواست معتبر نیست.")
    if not isinstance(data, dict): fail("اطلاعات درخواست معتبر نیست.")
    return data

def register_hotels(app):
    @app.get("/internal/hotels/{hotel_id}/profile")
    def profile(hotel_id: str, db=Depends(session, scope="function")):
        item = db.get(Catalog, hotel_id)
        if not item or item.kind != "hotels" or item.status != "published": raise HTTPException(404, "هتل در دسترس نیست.")
        relations = list(db.scalars(select(Catalog).where(Catalog.kind.in_(["countries", "destinations"]), Catalog.status == "published")))
        fields = definitions(db, "hotels")
        return hotel_profile(item, {r.id:r for r in relations if r.kind == "countries"}, {r.id:r for r in relations if r.kind == "destinations"}, public_details(db, "hotels", item.details, fields), fields)

    @app.get("/internal/hotels")
    def hotels(checkin: str = "", checkout: str = "", rooms: int = 1, guests: int = 2, partial_dates: bool = False, db=Depends(session, scope="function")):
        # Browsing may use one date when the other search control is hidden.
        # Checkout and quotation routes still require the complete stay.
        if partial_dates and bool(checkin) != bool(checkout):
            selected=calendar(checkin or checkout)
            if selected < today() or (checkout and selected == today()): fail("تاریخ اقامت باید از امروز به بعد باشد.")
            stay={**stay_values(rooms=rooms,guests=guests),"checkin":checkin,"checkout":checkout}
        else: stay = stay_values(checkin, checkout, rooms, guests)
        records = list(db.scalars(select(Catalog).where(Catalog.status == "published", Catalog.kind.in_(["hotels", "countries", "destinations"])) .order_by(Catalog.sort_order, Catalog.title)))
        countries = {row.id: row for row in records if row.kind == "countries"}
        destinations = {row.id: row for row in records if row.kind == "destinations"}
        fields = definitions(db, "hotels")
        items = [hotel_data(row, countries, destinations, stay, public_details(db, "hotels", row.details, fields), fields)
                 for row in records if row.kind == "hotels" and row.details.get("scope") in {"domestic", "international"}]
        from .dated_tours import hotel_rate_map
        linked_rates = hotel_rate_map(db)
        for item in items: item["tour_rates"] = linked_rates.get(item["id"], [])
        return {"items": items, "stay": stay, "today": today().isoformat()}

    @app.post("/internal/customer/hotel-requests")
    async def hotel_request(request: Request, db=Depends(session, scope="function")):
        customer = portal_customer(request, db)
        data = await payload(request)
        keys = {"submission_key", "hotel_id", "version", "room_id", "checkin", "checkout", "rooms", "guests", "months", "quote"}
        if set(data) - keys: fail("فیلد درخواست ناشناخته است.")
        key = data.get("submission_key")
        if not isinstance(key, str) or not re.fullmatch(r"[a-zA-Z0-9-]{16,64}", key): fail("شناسه ارسال معتبر نیست.")
        fingerprint = digest({k: v for k, v in data.items() if k != "submission_key"})
        existing = db.scalar(select(TravelRequest).where(TravelRequest.customer_id == customer.id, TravelRequest.submission_key == key))
        if existing:
            event = db.scalar(select(Activity).where(Activity.target == existing.id, Activity.action == "hotel.requested"))
            if existing.service != "hotel" or not event or json.loads(event.detail).get("fingerprint") != fingerprint:
                raise HTTPException(409, "این شناسه برای انتخاب دیگری ثبت شده است؛ انتخاب را تازه کنید.")
            return {"ok": True, "id": existing.id}
        if db.scalar(select(func.count()).select_from(TravelRequest).where(TravelRequest.customer_id == customer.id, TravelRequest.created_at > now()-timedelta(hours=1))) >= 10:
            raise HTTPException(429, "برای ادامه، درخواست‌های ثبت‌شده را در حساب خود پیگیری کنید.")
        stay = stay_values(data.get("checkin"), data.get("checkout"), data.get("rooms"), data.get("guests"))
        if not stay["checkin"]: fail("تاریخ ورود و خروج را انتخاب کنید.")
        if not isinstance(data.get("hotel_id"), str): fail("هتل معتبر انتخاب کنید.")
        item = db.scalar(select(Catalog).where(Catalog.id == data["hotel_id"]).with_for_update())
        if not item or item.kind != "hotels" or item.status != "published" or item.details.get("scope") not in {"domestic", "international"}:
            raise HTTPException(410, "این هتل دیگر قابل درخواست نیست.")
        if type(data.get("version")) is not int or data["version"] != item.version:
            raise HTTPException(409, "اطلاعات هتل تغییر کرده؛ قیمت و شرایط تازه را دوباره بررسی کنید.")
        room = next((row for row in public_rooms(item.details, stay) if row["external_id"] == data.get("room_id")), None)
        if not room or not room["requestable"]: raise HTTPException(410, "اتاق با این تاریخ و تعداد قابل درخواست نیست.")
        if type(data.get("months")) is not int or data["months"] not in (3, 4, 6, 9, 12): fail("دوره اقساط معتبر نیست.")
        quote = next((plan for plan in room["plans"] if plan["months"] == data["months"]), None)
        if data.get("quote") != quote:
            raise HTTPException(409, "قیمت اقامت تغییر کرده؛ صفحه را تازه کنید و دوباره انتخاب کنید.")
        currency = {"IRT": "تومان", "USD": "دلار", "EUR": "یورو", "TRY": "لیر"}.get(room["currency"], room["currency"])
        money = lambda amount: f"{amount:,} {currency}"
        lines = [f"درخواست رزرو {item.title} · {room['room']}", f"ورود: {stay['checkin']} | خروج: {stay['checkout']}",
            f"{stay['rooms']} اتاق · {stay['nights']} شب · {stay['guests']} مهمان", f"خدمات: {room['board'] or 'ثبت نشده'}", f"دوره پرداخت: {data['months']} ماه"]
        if quote:
            lines += [f"قیمت نقدی اقامت: {money(quote['cash'])}", f"مبلغ کل اقساطی: {money(quote['total'])}", f"پیش‌پرداخت: {money(quote['down_payment'])}", f"مبلغ هر قسط: {money(quote['monthly_installment'])}"]
        else: lines.append("قیمت نیازمند استعلام و تأیید کارشناس است.")
        for label, value in [("شرایط اتاق", room["conditions"]), ("لغو اتاق", room["refund_rules"]), ("قوانین هتل", item.details.get("rules")), ("لغو هتل", item.details.get("refund_rules")), ("هزینه محلی", item.details.get("local_charges"))]:
            if value: lines.append(f"{label}: {value}")
        lines.append("درخواست بررسی ثبت شد؛ رزرو قطعی پس از تأیید ظرفیت و طی مراحل قرارداد انجام می‌شود.")
        lead = TravelRequest(customer_id=customer.id, submission_key=key, service="hotel", kind="travel", title=("رزرو هتل " + item.title)[:240], destination=str(item.details.get("city", ""))[:160], travel_date=stay["checkin"], travelers=stay["guests"])
        db.add(lead); db.flush()
        db.add(RequestMessage(request_id=lead.id, author_kind="customer", author_name=customer.name, body="\n".join(lines)))
        audit(db, "customer:" + customer.external_user_id, "hotel.requested", lead.id,
              json.dumps(dict(fingerprint=fingerprint, hotel_id=item.id, version=item.version, title=item.title, room=room, stay=stay, quote=quote), ensure_ascii=False))
        return {"ok": True, "id": lead.id}

"""Version-bound capacity checks for new tour/hotel purchases."""
import json
from datetime import timedelta, datetime, timezone
from sqlalchemy import select
from fastapi import Depends, Request, HTTPException
from .models import Activity, Catalog, TravelRequest, RequestMessage, Case, Customer, now
from .db import session
from .finance import fail, audit, deposit_gate, deposited, notify
from .security import form_data, require
from .tour_rules import digest


def selection_source(db, lead):
    if lead.service == "tour" and lead.tour_details:
        source = lead.tour_details
        tour = db.get(Catalog, source["tour_id"])
        if not tour: fail("تور انتخابی دیگر موجود نیست.")
        ids = {stay["hotel_id"] for stay in source["hotel"].get("stays", [source["hotel"]])}
        transport = next((row for row in tour.details.get("transport_options", []) if row["external_id"] == source["transport"]["id"]), {})
        ids.update(transport.get(key) for key in ("carrier_id", "return_carrier_id") if transport.get(key))
        return {"tour_id": source["tour_id"], "departure": source["departure"]["id"], "transport": source["transport"]["id"],
                "hotel": source["hotel"]["id"], "travelers": lead.travelers, "party": source.get("party"),
                "versions": [(tour.id, tour.version)] + [(i, db.get(Catalog, i).version) for i in sorted(ids) if db.get(Catalog, i)]}
    if lead.service == "hotel":
        event = db.scalar(select(Activity).where(Activity.target == lead.id, Activity.action == "hotel.requested").order_by(Activity.created_at))
        if event:
            data = json.loads(event.detail)
            hotel = db.get(Catalog, data["hotel_id"])
            if not hotel: fail("هتل انتخابی دیگر موجود نیست.")
            return {"hotel_id": hotel.id, "version": hotel.version, "room": data["room"]["external_id"], "stay": data["stay"]}
    return None


def review(db, lead):
    source = selection_source(db, lead)
    if source is None: return None
    event = db.scalar(select(Activity).where(Activity.target == lead.id, Activity.action.in_(["availability.approved", "availability.rejected"])).order_by(Activity.created_at.desc(), Activity.id.desc()))
    if not event: return {"status": "pending"}
    data = json.loads(event.detail)
    expiry = datetime.fromisoformat(data["expires_at"])
    if expiry.tzinfo is None: expiry = expiry.replace(tzinfo=timezone.utc)
    if data.get("source") != digest(source) or expiry <= now(): return {"status": "expired"}
    return {"status": "approved" if event.action.endswith("approved") else "rejected", "note": data["note"], "expires_at": data["expires_at"], "id": event.id}


def booking_flow(case):
    return bool((case.checkout_snapshot or {}).get("booking_flow"))


def passengers_before_payment(db, case):
    if not booking_flow(case): return
    from .journey import latest_passengers
    item = latest_passengers(db, case)
    if not item or item.status == "correction" or len(item.passengers) != case.traveler_count:
        fail("ابتدا مشخصات و مدارک همه مسافران همین خرید را تکمیل کنید.")


def final_review_required(case):
    if booking_flow(case) and (case.checkout_snapshot or {}).get("fulfillment_review", {}).get("status") != "approved":
        fail("پس از پرداخت، قابلیت تأمین هتل و سفر باید توسط عملیات تأیید شود.")


def register_booking_review(app, redirect, render):
    @app.get("/admin/bookings")
    def bookings(request: Request, db=Depends(session, scope="function")):
        require(request, db, "operations")
        rows = []
        for case, customer in db.execute(select(Case, Customer).join(Customer, Customer.id == Case.customer_id).where(Case.booking_state == "pending", Case.state != "cancelled").order_by(Case.created_at)):
            if booking_flow(case) and (case.checkout_snapshot or {}).get("fulfillment_review", {}).get("status") != "approved" and deposited(db, case) >= case.down_payment:
                rows.append((case, customer))
        return render(request, db, "booking-queue.html", title="بررسی تأمین سفر", active="bookings", rows=rows)

    @app.post("/admin/requests/{request_id}/availability")
    async def availability(request_id: str, request: Request, db=Depends(session, scope="function")):
        user, data = await form_data(request, db, "sales")
        lead = db.scalar(select(TravelRequest).where(TravelRequest.id == request_id).with_for_update())
        if not lead: raise HTTPException(404)
        if lead.case_id or lead.status == "closed": fail("مرحله بررسی ظرفیت این درخواست بسته است.")
        if str(lead.version) != data.get("version"): raise HTTPException(409, "درخواست تغییر کرده؛ صفحه را تازه کنید.")
        source = selection_source(db, lead)
        if not source: fail("اطلاعات انتخاب سفر کامل نیست.")
        if data.get("decision") == "approved" and lead.service == "tour":
            from .tour_rules import quote, require_tour
            selected = lead.tour_details
            quote(db, require_tour(db, selected["tour_id"]), {"departure_id": selected["departure"]["id"], "transport_id": selected["transport"]["id"], "hotel_option_id": selected["hotel"]["id"], "travelers": lead.travelers, "party": selected.get("party")})
        decision, note = data.get("decision"), str(data.get("note", "")).strip()
        if decision not in {"approved", "rejected"} or not 5 <= len(note) <= 1000: fail("نتیجه و توضیح بررسی ظرفیت را ثبت کنید.")
        payload = {"source": digest(source), "note": note, "expires_at": (now() + timedelta(hours=24)).isoformat()}
        audit(db, user.username, "availability." + decision, lead.id, json.dumps(payload, ensure_ascii=False))
        lead.status = "waiting_customer"; lead.updated_at = now()
        db.add(RequestMessage(request_id=lead.id, author_kind="staff", author_name=user.name,
                body=("ظرفیت سفر بررسی و برای ادامه خرید تأیید شد. اعتبار این بررسی ۲۴ ساعت است. " if decision == "approved" else "ظرفیت سفر تأیید نشد. ") + note))
        return redirect("/admin/requests/" + lead.id, "نتیجه بررسی ظرفیت ثبت شد.")

    @app.post("/admin/cases/{case_id}/fulfillment-review")
    async def fulfillment(case_id: str, request: Request, db=Depends(session, scope="function")):
        user, data = await form_data(request, db, "operations")
        from .finance import lock_case
        case = lock_case(db, case_id)
        if not booking_flow(case) or case.booking_state != "pending" or case.state == "cancelled": fail("این پرونده در مرحله بررسی تأمین نیست.")
        deposit_gate(db, case)
        if str(case.version) != data.get("version"): raise HTTPException(409, "پرونده تغییر کرده؛ صفحه را تازه کنید.")
        if case.activated_at: fail("برای تغییر تأمین خرید فعال، فرایند انصراف و استرداد را پیگیری کنید.")
        note = str(data.get("note", "")).strip(); decision = data.get("decision")
        if decision not in {"approved", "rejected"} or not 5 <= len(note) <= 1000: fail("نتیجه و شرح تأیید تأمین را وارد کنید.")
        case.checkout_snapshot = {**case.checkout_snapshot, "fulfillment_review": {"status": decision, "note": note, "actor": user.id, "at": now().isoformat()}}
        audit(db, user.username, "booking.fulfillment." + decision, case.id, note)
        notify(db, case, "نتیجه بررسی تأمین سفر پس از پرداخت: " + ("تأیید شد. " if decision == "approved" else "نیازمند پیگیری و تعیین تکلیف وجه. ") + note)
        return redirect("/admin/cases/" + case.id, "نتیجه بررسی تأمین ثبت شد.")

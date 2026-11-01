"""Public tour pricing and authenticated, idempotent preliminary requests."""
import re
import json
from datetime import timedelta
from fastapi import Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy import select, func
from .db import session
from .models import Catalog, TravelRequest, RequestMessage, now
from .finance import fail, audit
from .journey import portal_customer
from .train_routes import read_payload
from .tour_rules import configuration, quote, require_tour, digest
from .public_read_cache import public_json


def register_tours(app):
    @app.get("/api/public/tours/{tour_id}/configuration")
    def get_configuration(tour_id: str, request: Request):
        return public_json(("tour-configuration", tour_id), lambda db: configuration(db, require_tour(db, tour_id)), request.headers.get("if-none-match"))

    @app.get("/api/public/tours/{tour_id}/quote")
    def get_quote(tour_id: str, request: Request, departure: str, transport: str, hotel: str, months: int = 12, travelers: int = 1, deposit_percent: int | None = None, deposit_amount: int | None = None, party: str = ""):
        try: groups = json.loads(party) if party and len(party) <= 256 else None
        except ValueError: fail("ترکیب مسافران معتبر نیست.")
        if party and groups is None: fail("ترکیب مسافران معتبر نیست.")
        selection = dict(departure_id=departure, transport_id=transport, hotel_option_id=hotel, installment_months=months, travelers=travelers, deposit_percent=deposit_percent, deposit_amount=deposit_amount, party=groups)
        return public_json(("tour-quote", tour_id, selection), lambda db: quote(db, require_tour(db, tour_id), selection), request.headers.get("if-none-match"))

    @app.post("/internal/customer/tour-requests")
    async def submit(request: Request, db=Depends(session, scope="function")):
        customer = portal_customer(request, db)
        data = await read_payload(request)
        key = data.get("submission_key")
        if not isinstance(key, str) or not re.fullmatch(r"[a-zA-Z0-9-]{16,64}", key):
            fail("شناسه ارسال معتبر نیست.")
        submission_hash = digest(data)
        existing = db.scalar(select(TravelRequest).where(TravelRequest.customer_id == customer.id, TravelRequest.submission_key == key))
        if existing:
            if not existing.tour_details or existing.tour_details.get("submission_hash") != submission_hash:
                raise HTTPException(409, "این شناسه قبلاً با اطلاعات دیگری ثبت شده است.")
            return dict(ok=True, id=existing.id)
        if db.scalar(select(func.count()).select_from(TravelRequest).where(TravelRequest.customer_id == customer.id, TravelRequest.created_at > now() - timedelta(hours=1))) >= 10:
            raise HTTPException(429, "درخواست‌های شما ثبت شده‌اند؛ برای ادامه در همان گفتگو پاسخ دهید.")
        tour = require_tour(db, data.get("tour_id"))
        # Lock the tour before reading its relation IDs, then shared records in stable order.
        # This prevents a concurrent edit from introducing an unlocked new relation.
        db.scalar(select(Catalog).where(Catalog.id == tour.id).with_for_update().execution_options(populate_existing=True))
        tour = require_tour(db, tour.id)
        ids = set(tour.details.get("hotels", []))
        ids.update(row.get(key) for row in tour.details.get("transport_options", []) for key in ("carrier_id", "return_carrier_id") if row.get(key))
        ids.update(row.get(key) for row in tour.details.get("departures", []) for key in ("carrier_id", "return_carrier_id") if row.get(key))
        if tour.details.get("airline"): ids.add(tour.details["airline"])
        list(db.scalars(select(Catalog).where(Catalog.id.in_(sorted(ids))).order_by(Catalog.id).with_for_update().execution_options(populate_existing=True)))
        result = quote(db, tour, data)
        if data.get("accepted_fingerprint") != result["fingerprint"]:
            raise HTTPException(409, "قیمت یا شرایط تور تغییر کرده است؛ خلاصه به‌روز را دوباره بررسی و تأیید کنید.")
        destination = db.get(Catalog, tour.details.get("destination")) if tour.details.get("destination") else None
        item = TravelRequest(customer_id=customer.id, submission_key=key, kind="travel", service="tour", title=tour.title[:240],
            destination=(destination.title if destination else tour.title)[:160], travel_date=result["departure"]["date"], travelers=result["travelers"],
            tour_details={**result, "tour_title": tour.title, "scope": tour.details["scope"], "visa": configuration(db, tour)["visa"], "submission_hash": submission_hash})
        db.add(item)
        db.flush()
        db.add(RequestMessage(request_id=item.id, author_kind="customer", author_name=customer.name,
            body=f"درخواست تور {tour.title}، حرکت {item.travel_date}، {result['transport']['title']}، {result['hotel']['title']} ({result['hotel']['room']})، برای {item.travelers} نفر با {result['installment_months']} قسط ثبت شد. بررسی ظرفیت و تأیید نهایی با کارشناس است."))
        audit(db, "customer:" + customer.external_user_id, "tour_request.created", item.id, "tour=" + tour.id)
        return dict(ok=True, id=item.id)

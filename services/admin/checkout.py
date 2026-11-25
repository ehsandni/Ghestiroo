"""Customer checkout: authoritative quotes, explicit consent and one case per request.

This module never creates a payment or an installment. Those transitions require
gateway verification and an authorized guarantee review, respectively.
"""
import calendar
import hashlib
import json
import secrets
from copy import deepcopy
from datetime import timedelta, timezone

from fastapi import Depends, HTTPException, Request
from sqlalchemy import select

from .db import session
from .finance import INSTALLMENT_MONTHS, audit, fail, notify
from .journey import owned_request, portal_customer
from .models import Activity, Case, Catalog, Guarantee, Installment, Payment, Policy, RequestMessage, Setting, now

MAX_MONEY = 9_000_000_000_000
FIRST_DUE_RULE = "one_calendar_month_after_guarantee_approval"
CHECKOUT_NOTICE = (
    "این تأیید، صدور بلیط یا رزرو قطعی نیست؛ ظرفیت و صدور نهایی توسط عملیات بررسی می‌شود. "
    "ابتدا پیش‌پرداخت از درگاه تأیید می‌شود و سپس چک ضمانت بارگذاری خواهد شد. "
    "تا تأیید چک توسط مسئول مجاز، خرید در پرداخت‌نشده‌ها باقی می‌ماند. "
    "با تأیید چک، اقساط فعال می‌شود؛ اولین سررسید یک ماه تقویمی پس از تاریخ تأیید چک است."
)
CASH_NOTICE = "خرید نقدی با پرداخت کامل قیمت پایه، بدون سود و چک ضمانت انجام می‌شود. پرداخت به معنی صدور قطعی نیست؛ تأیید مالی، تأمین سفر و اطلاعات مسافران پیش از صدور بررسی می‌شوند. قوانین لغو و استرداد خدمت برقرار است."

def cash_plan(amount):
    if type(amount) is not int or not 0 < amount <= MAX_MONEY:
        fail("قیمت نقدی قطعی ثبت نشده است؛ کارشناس باید مبلغ پایه را تعیین کند.")
    return dict(months=0, cash=amount, down_payment=amount, monthly_installment=0,
                last_installment=0, total=amount, fee=0, guarantee_amount=0,
                original_required=False, first_due=None, first_due_rule=None, terms=CASH_NOTICE)

def payment_mode(value):
    if value not in {"installments", "cash"}: fail("روش پرداخت معتبر انتخاب کنید.")
    return value


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()


def checkout_configuration(db):
    setting = db.scalar(select(Setting).where(Setting.key == "purchase_checkout").with_for_update())
    bps = setting.value.get("guarantee_bps", 10000) if setting else 10000
    if type(bps) is not int or not 10000 <= bps <= 50000:
        fail("تنظیم ضریب چک ضمانت معتبر نیست؛ با پشتیبانی تماس بگیرید.")
    return {"guarantee_bps": bps}


def estimated_first_due():
    day = now().astimezone(timezone(timedelta(hours=3, minutes=30))).date()
    month = day.month % 12 + 1
    year = day.year + (day.month == 12)
    return day.replace(year=year, month=month, day=min(day.day, calendar.monthrange(year, month)[1]))


def locked_catalog(db, identifiers):
    return list(db.scalars(select(Catalog).where(Catalog.id.in_(sorted(set(identifiers)))).order_by(Catalog.id).with_for_update().execution_options(populate_existing=True)))


def normalized(money, *, cash=None, down=None):
    result = {"months": money["months"], "cash": money.get("cash", cash),
              "down_payment": money["down_payment"] if down is None else down,
              "monthly_installment": money["monthly_installment"], "total": money.get("total", money.get("price"))}
    if any(type(result[k]) is not int or not 0 < result[k] <= MAX_MONEY for k in ("down_payment", "monthly_installment", "total")):
        fail("مبالغ این پیشنهاد برای خرید اقساطی معتبر نیست.")
    if result["down_payment"] + result["months"] * result["monthly_installment"] != result["total"]:
        fail("جمع اقساط و پیش‌پرداخت با مبلغ نهایی تطبیق ندارد.")
    return result


def require_same_itinerary(previous, current, keys):
    if any(previous.get(key, "") != current.get(key, "") for key in keys):
        fail("زمان یا مسیر سفر انتخاب‌شده تغییر کرده است؛ انتخاب خود را با کارشناس به‌روز کنید.")


def flight_quotes(db, lead):
    from .flight_pricing import flight_plans
    from .flight_intake import validate_flight_intake
    source = lead.flight_details
    counts = source.get("passenger_counts", {})
    if counts.get("children") or counts.get("infants"):
        fail("قیمت گروه کودک یا نوزاد باید به‌صورت پیشنهاد نهایی توسط کارشناس تعیین شود.")
    rows = locked_catalog(db, [source["offer"]["id"]])
    if not rows: fail("پرواز انتخابی دیگر قابل خرید نیست.")
    product = rows[0]
    if product.currency != "IRT": fail("نرخ ارزی باید ابتدا توسط کارشناس به پیشنهاد قطعی تومانی تبدیل شود.")
    plans, snapshots = [], {}
    for plan in flight_plans(product.details):
        payload = dict(flight_id=product.id, offer_version=product.version, travelers=lead.travelers,
                       passenger_counts=counts, passengers=source["passengers"], installment_months=plan["months"],
                       quote={k: plan[k] for k in ("price", "down_payment", "monthly_installment")} | {"currency": product.currency})
        snapshot = validate_flight_intake(db, payload)
        require_same_itinerary(source["offer"], snapshot["offer"], ("scope", "origin", "destination_text", "origin_airport", "destination_airport", "departure", "time", "arrival_date", "trip_type", "return_date", "return_time"))
        if product.details.get("availability") == "on_request": fail("ظرفیت این پرواز نیازمند پیشنهاد قطعی کارشناس است.")
        # Flight prices are explicitly per passenger; do not recompute rounding on
        # a group principal or invent a child fare.
        group = {key: plan[key] * lead.travelers for key in ("price", "down_payment", "monthly_installment")}
        group["months"] = plan["months"]
        plans.append(normalized(group, cash=product.details.get("cash_price", 0) * lead.travelers or None))
        snapshots[plan["months"]] = {"scope": product.details["scope"], "transport": "flight", "flight": snapshot["offer"], "flight_intake": snapshot}
    return plans, snapshots, product.id, source["offer"].get("installment_months", 12)


def train_quotes(db, lead):
    from .train_rules import dependencies, quote_journey
    from .train_routes import passengers_from
    source = lead.train_details
    ids = [leg["offer"]["id"] for leg in source["legs"]]
    rows = locked_catalog(db, ids)
    locked_catalog(db, [r.id for row in rows for r in dependencies(db, row.details)] + [row.details["policy"] for row in rows if row.details.get("policy")])
    payload = {"legs": ids, "counts": source["counts"], "private": source["private"],
               "birth_dates": [p["birth_date"] for p in source["passengers"]],
               "extras": {leg["offer"]["id"]: [extra["code"] for extra in leg["extras"]] for leg in source["legs"]}}
    plans, snapshots = [], {}
    for months in INSTALLMENT_MONTHS:
        result = quote_journey(db, {**payload, "months": months})
        if not result["quote"]: fail("قیمت یا ظرفیت این سفر با قطار باید توسط کارشناس تأیید شود.")
        for previous, current in zip(source["legs"], result["legs"]):
            require_same_itinerary(previous["offer"], current["offer"], ("departure", "time", "arrival_date", "arrival", "origin", "destination"))
        people = passengers_from({"passengers": source["passengers"]}, result)
        plans.append(normalized(result["quote"], cash=result["quote"]["principal"] + result["quote"]["upfront_extras"]))
        snapshots[months] = {"scope": "domestic", "transport": "train", "train": {**result, "passengers": people}}
    return plans, snapshots, ids[0], source["months"]


def bus_quotes(db, lead):
    from .bus_rules import catalog_query, public_offer, quote, INSTALLMENT_MONTHS as BUS_MONTHS
    from .buses import journey_quote
    source = lead.bus_details
    rows = {r.id: r for r in db.scalars(catalog_query().order_by(Catalog.id).with_for_update().execution_options(populate_existing=True))}
    legs = [source] + ([source["return_leg"]] if source.get("return_leg") else [])
    plans, snapshots = [], {}
    for months in BUS_MONTHS:
        updated, amounts = [], []
        for leg in legs:
            record = rows.get(leg["offer"]["id"])
            offer = public_offer(record, rows) if record else None
            if not offer or offer["availability"] != "available" or offer["currency"] != "IRT":
                fail("ظرفیت، نرخ یا شرایط این سفر با اتوبوس نیازمند پیشنهاد قطعی تومانی است.")
            require_same_itinerary(leg["offer"], offer, ("scope", "departure", "arrival", "origin", "destination"))
            result = quote(offer, record.details, leg["passengers"], [e["key"] for e in leg["quote"]["extras"]], months)
            if not result["money"] or result["inquiry"]: fail("قیمت این سفر با اتوبوس نیازمند تأیید کارشناس است.")
            selected = [p["seat"] for p in leg["passengers"] if p.get("seat")]
            if selected and (offer["inventory_mode"] != "snapshot" or not set(selected) <= {s["number"] for s in offer["seat_states"] if s["status"] == "free"}):
                fail("صندلی انتخاب‌شده تغییر کرده است؛ انتخاب خود را با کارشناس به‌روز کنید.")
            amounts.append(result["money"])
            updated.append({**leg, "offer": offer, "quote": result})
        # Revalidate the relationship and chronology too, not just each price.
        payload = {"service_id": updated[0]["offer"]["id"], "revision": updated[0]["offer"]["revision"],
                   "passengers": source["passengers"], "extras": [e["key"] for e in source["quote"]["extras"]], "months": months}
        if len(updated) == 2:
            payload.update(return_service_id=updated[1]["offer"]["id"], return_revision=updated[1]["offer"]["revision"],
                           return_extras=[e["key"] for e in legs[1]["quote"]["extras"]])
        journey_quote(db, payload)
        # Each direction retains its own tariff, rounding and approved overrides.
        money = {key: sum(p[key] for p in amounts) for key in ("cash", "down_payment", "monthly_installment", "total", "upfront_extra")}
        money["cash"] += money["upfront_extra"]
        money["months"] = months
        plans.append(normalized(money, down=money["down_payment"] + money["upfront_extra"]))
        snapshots[months] = {"scope": updated[0]["offer"]["scope"], "transport": "bus", "bus": {**updated[0], "return_leg": updated[1] if len(updated) == 2 else None}}
    return plans, snapshots, legs[0]["offer"]["id"], source["quote"].get("months", 6)


def tour_quotes(db, lead, deposit_percent=None):
    from .tour_rules import quote, require_tour
    source = lead.tour_details
    locked_catalog(db, [source["tour_id"]])
    product = require_tour(db, source["tour_id"])
    identifiers = list(product.details.get("hotels", []))
    identifiers += [row[key] for row in product.details.get("transport_options", []) + product.details.get("departures", []) for key in ("carrier_id", "return_carrier_id") if row.get(key)]
    if product.details.get("airline"): identifiers.append(product.details["airline"])
    locked_catalog(db, identifiers)
    plans, snapshots = [], {}
    for months in INSTALLMENT_MONTHS:
        result = quote(db, product, {"departure_id": source["departure"]["id"], "transport_id": source["transport"]["id"],
                                    "hotel_option_id": source["hotel"]["id"], "travelers": lead.travelers, "installment_months": months, "deposit_percent": deposit_percent, "party": source.get("party")})
        # The parent catalog row is locked. Concurrent confirmations therefore
        # cannot both consume the same finite allocation in this catalog.
        if not plans:
            held = list(db.scalars(select(Case).where(Case.product_id == product.id, Case.state != "cancelled")))
            for key in ("departure", "transport", "hotel"):
                capacity = result[key]["capacity"]
                if key == "departure" and result.get("mode") == "dated":
                    raw = next((d for d in product.details.get("departures", []) if d.get("external_id") == result[key]["id"]), {})
                    capacity = raw.get("capacity") or None
                used = sum(case.traveler_count for case in held if (case.travel_snapshot or {}).get("tour", {}).get(key, {}).get("id") == result[key]["id"])
                if capacity is not None and used + lead.travelers > capacity:
                    fail("ظرفیت این گزینه در خریدهای دیگر استفاده شده است؛ بررسی دوباره ظرفیت لازم است.")
        require_same_itinerary(source["departure"], result["departure"], ("date", "return_date"))
        if source["hotel"].get("stays") or result["hotel"].get("stays"):
            keys = ("hotel_id", "room", "board", "destination_id", "nights")
            previous = [tuple(s.get(k) for k in keys) for s in source["hotel"].get("stays", [])]
            current = [tuple(s.get(k) for k in keys) for s in result["hotel"].get("stays", [])]
            if previous != current: fail("ترکیب هتل‌ها یا مدت اقامت پس از درخواست تغییر کرده است؛ انتخاب جدید مسافر لازم است.")
        if not result["settlement"]: fail("ابتدا نرخ تبدیل ارز به تومان در پنل ثبت شود.")
        plans.append(normalized(result["settlement"]))
        snapshots[months] = {"scope": product.details["scope"], "transport": result["transport"]["transport"], "tour": result}
    return plans, snapshots, product.id, source["installment_months"]


def hotel_quotes(db, lead, deposit_percent=None):
    from .hotel_rules import public_rooms, stay_values
    event = db.scalar(select(Activity).where(Activity.target == lead.id, Activity.action == "hotel.requested").order_by(Activity.created_at))
    if not event: fail("انتخاب هتل نیازمند پیشنهاد قطعی کارشناس است.")
    source = json.loads(event.detail)
    rows = locked_catalog(db, [source["hotel_id"]])
    if not rows or rows[0].kind != "hotels" or rows[0].status != "published": fail("هتل انتخابی دیگر قابل خرید نیست.")
    product = rows[0]
    stay = stay_values(**{key: source["stay"][key] for key in ("checkin", "checkout", "rooms", "guests")})
    room = next((row for row in public_rooms(product.details, stay) if row["external_id"] == source["room"]["external_id"]), None)
    if not room or not room["requestable"] or not room["plans"]:
        fail("اتاق انتخابی به تأیید ظرفیت یا نرخ قطعی نیاز دارد.")
    offer = next(row for row in product.details["room_offers"] if row["external_id"] == room["external_id"])
    if offer.get("availability") == "available":
        used = 0
        for case in db.scalars(select(Case).where(Case.product_id == product.id, Case.state != "cancelled")):
            previous = (case.travel_snapshot or {}).get("hotel", {})
            dates = previous.get("stay", {})
            if previous.get("room", {}).get("external_id") == room["external_id"] and dates.get("checkin", "9999") < stay["checkout"] and dates.get("checkout", "") > stay["checkin"]:
                used += dates.get("rooms", 0)
        if used + stay["rooms"] > offer.get("rooms_available", 0): fail("اتاق کافی در این بازه در خریدهای دیگر باقی نمانده است.")
    from .exchange import deposit, settlement
    percent = deposit(deposit_percent, product.details.get("deposit_percent", 30))
    settlements = {row["months"]: settlement(db, row["cash"], room["currency"], percent, product.details.get("monthly_interest_percent", 6), row["months"]) for row in room["plans"]}
    plans = [normalized(row) for row in settlements.values()]
    snapshot = {"scope": product.details["scope"], "hotel": {"id": product.id, "title": product.title, "version": product.version,
                "room": room, "stay": stay, "rules": product.details.get("rules", ""), "refund_rules": product.details.get("refund_rules", ""), "local_charges": product.details.get("local_charges", "")},
                "settlement": settlement(db, room["plans"][0]["cash"], room["currency"], percent, product.details.get("monthly_interest_percent", 6), plans[0]["months"])}
    return plans, {p["months"]: {**snapshot, "settlement": settlements[p["months"]]} for p in plans}, product.id, (source.get("quote") or {}).get("months", 6)


def request_info(lead):
    return {key: getattr(lead, key) for key in ("id", "title", "service", "destination", "travel_date", "travelers")}


def manual_proposal(db, case):
    if case.state != "awaiting_deposit" or case.contract_accepted_at:
        return False
    return not any(db.scalar(select(model.id).where(model.case_id == case.id).limit(1)) for model in (Payment, Guarantee, Installment))


def original_selection(db, lead):
    """Retain request details when a staff member supplies a fixed IRT price.

    This is descriptive evidence, never the source of the manual money quote.
    """
    if lead.flight_details:
        offer = lead.flight_details.get("offer") or {}
        return {"scope": offer.get("scope"), "transport": "flight", "flight": deepcopy(offer), "flight_intake": deepcopy(lead.flight_details)}
    if lead.train_details:
        return {"scope": "domestic", "transport": "train", "train": deepcopy(lead.train_details)}
    if lead.bus_details:
        return {"scope": (lead.bus_details.get("offer") or {}).get("scope"), "transport": "bus", "bus": deepcopy(lead.bus_details)}
    if lead.tour_details:
        return {"scope": lead.tour_details.get("scope"), "transport": (lead.tour_details.get("transport") or {}).get("transport"), "tour": deepcopy(lead.tour_details)}
    event = db.scalar(select(Activity).where(Activity.target == lead.id, Activity.action.in_(["hotel.requested", "catalog.requested"])).order_by(Activity.created_at))
    if event:
        try: data = json.loads(event.detail)
        except (TypeError, ValueError): return {}
        if event.action == "hotel.requested":
            return {"hotel": {"id": data.get("hotel_id"), "title": data.get("title"), "version": data.get("version"),
                              "room": data.get("room"), "stay": data.get("stay")}}
        return {"product": data}
    return {}


def build_checkout(db, lead, deposit_percent=None, mode="installments", deposit_amount=None):
    mode = payment_mode(mode)
    # A buyer can switch to cash after choosing an installment deposit. Both
    # the preview and confirmation must quote the same full-payment terms.
    if mode == "cash":
        deposit_amount = deposit_percent = None
    from .exchange import deposit
    if deposit_percent is not None: deposit(deposit_percent)
    response = {"request": request_info(lead), "status": "needs_quote", "plans": [], "default_months": 6, "currency": "IRT", "fingerprint": "", "payment_mode": mode,
                "details": original_selection(db, lead)}
    snapshots, product_id = {}, None
    if lead.kind != "travel" or lead.status == "closed":
        return {**response, "message": "این درخواست برای خرید باز نیست؛ با پشتیبانی گفتگو کنید."}, snapshots, product_id
    case = db.scalar(select(Case).where(Case.id == lead.case_id, Case.customer_id == lead.customer_id).with_for_update()) if lead.case_id else None
    if lead.case_id and not case: raise HTTPException(409, "اتصال پرونده این درخواست معتبر نیست.")
    if case:
        if (case.checkout_snapshot or {}).get("accepted_at") or not manual_proposal(db, case):
            return {**response, "payment_mode": case.payment_mode, "status": "confirmed", "case_id": case.id,
                    "booking_flow": bool((case.checkout_snapshot or {}).get("booking_flow")),
                    "details": deepcopy((case.checkout_snapshot or {}).get("service") or case.travel_snapshot),
                    "message": "این خرید قبلاً ثبت شده است؛ ادامه مراحل در پرونده خرید انجام می‌شود."}, snapshots, case.product_id
        # Preserve a staff's exact proposal. A quote's fee is part of financed
        # balance; its final installment may contain an integer remainder.
        balance = case.total - case.down_payment + case.fee
        regular, extra = divmod(balance, case.months)
        if regular <= 0: fail("مبلغ قسط پیشنهاد کارشناس معتبر نیست.")
        plan = {"months": case.months, "cash": None, "down_payment": case.down_payment,
                "monthly_installment": regular, "last_installment": regular + extra, "total": case.total + case.fee,
                "fee": case.fee, "guarantee_amount": case.guarantee_amount, "first_due": estimated_first_due().isoformat(),
                "first_due_rule": FIRST_DUE_RULE, "original_required": case.original_required,
                "terms": case.terms + "\n" + CHECKOUT_NOTICE}
        if mode == "cash": plan = cash_plan(case.total)
        requested = original_selection(db, lead)
        service_snapshot = {**requested, **deepcopy(case.travel_snapshot)}
        if requested and case.travel_snapshot and requested != case.travel_snapshot:
            # Keep the originally requested hotel/room/seats visible as separate
            # evidence if a staff proposal intentionally changes travel choices.
            service_snapshot["requested_selection"] = requested
        response.update(status="ready", case_id=case.id, plans=[plan], default_months=plan["months"], details=service_snapshot,
                        booking_flow=bool(service_snapshot.get("tour") or service_snapshot.get("hotel")))
        response["fingerprint"] = digest({"response": response, "case_version": case.version, "request_version": lead.version})
        return response, {plan["months"]: service_snapshot}, case.product_id
    from .booking_review import review
    db.scalar(select(Setting).where(Setting.key == "exchange").with_for_update().execution_options(populate_existing=True))
    try: capacity_review = review(db, lead)
    except (KeyError, TypeError, ValueError):
        return {**response, "message": "اطلاعات انتخاب قبلی کامل نیست؛ انتخاب سفر را به‌روز کنید یا با پشتیبانی پیگیری کنید."}, {}, None
    # A priced selection may enter checkout without a separate manual pre-approval.
    # Re-quote and capacity checks below remain authoritative; a recorded rejection
    # is never silently overridden. Payment still does NOT mean supplier issuance.
    if capacity_review and capacity_review["status"] == "rejected":
        return {**response, "capacity_review": capacity_review, "message": "تأمین این انتخاب توسط عملیات رد شده است؛ انتخاب دیگری انجام دهید یا با پشتیبانی پیگیری کنید."}, {}, None
    if capacity_review:
        from .exchange import deposit
        response["deposit_percent"] = deposit(deposit_percent)
        response["capacity_review"] = capacity_review
        response["booking_flow"] = True
    calculator = {"flight": flight_quotes, "train": train_quotes, "bus": bus_quotes, "tour": tour_quotes, "hotel": hotel_quotes}.get(lead.service)
    if not calculator or (lead.service != "hotel" and not getattr(lead, lead.service + "_details", None)):
        return {**response, "message": "کارشناس باید قیمت و شرایط قطعی تومانی این درخواست را ثبت کند؛ پس از آماده‌شدن پیشنهاد، تأیید خرید از همین صفحه انجام می‌شود."}, snapshots, product_id
    try:
        plans, snapshots, product_id, default_months = calculator(db, lead, deposit_percent) if lead.service in {"tour", "hotel"} else calculator(db, lead)
        if mode == "installments":
            from .payment_choices import reprice, upfront_cost
            if deposit_amount is None and plans and type(plans[0].get("cash")) is int:
                from .deposit_amounts import bounds
                low, high = bounds(plans[0]["cash"], upfront_cost(db, snapshots[plans[0]["months"]], lead.service))
                if any(not low <= p["down_payment"] <= high for p in plans):
                    deposit_amount = max(low, min(high, plans[0]["down_payment"]))
            plans, snapshots = reprice(db, lead, plans, snapshots, deposit_percent, deposit_amount)
    except HTTPException as error:
        if error.status_code not in {400, 404, 409, 410}: raise
        return {**response, "message": str(error.detail)}, {}, None
    except (KeyError, TypeError, ValueError):
        # Legacy request snapshots do not necessarily contain the typed intake
        # fields; never guess missing quantity, service or pricing parameters.
        return {**response, "message": "اطلاعات قیمت این درخواست کامل نیست؛ پیشنهاد قطعی کارشناس لازم است."}, {}, None
    response["deposit_amount"] = deposit_amount
    if plans and type(plans[0].get("cash")) is int:
        from .deposit_amounts import bounds
        from .payment_choices import upfront_cost
        response["deposit_upfront"] = upfront_cost(db, snapshots[plans[0]["months"]], lead.service)
        low, high = bounds(plans[0]["cash"], response["deposit_upfront"])
        response["deposit_min"], response["deposit_max"] = low, high
    response["payment_choice_enabled"] = True
    response["deposit_adjustable"] = all(type(plan.get("cash")) is int for plan in plans)
    response["deposit_percent"] = deposit_percent if deposit_percent is not None else response.get("deposit_percent", 30)
    if mode == "cash":
        try:
            selected = next((p for p in plans if p["months"] == default_months), plans[0])
            plan = cash_plan(selected.get("cash"))
        except HTTPException as error:
            return {**response, "message": str(error.detail)}, {}, product_id
        travel = deepcopy(snapshots[selected["months"]])
        # The accepted settlement is always the full cash price, never an old
        # financed total embedded in a service's descriptive quote.
        if travel.get("tour"): travel["tour"]["settlement"] = deepcopy(plan)
        if "settlement" in travel: travel["settlement"] = {**travel["settlement"], **plan}
        response.update(status="ready", plans=[plan], default_months=0, details=travel, deposit_percent=100,
                        exchange=travel.get("tour", {}).get("exchange") or travel.get("settlement", {}).get("exchange"))
        response["fingerprint"] = digest({"response": response, "request_version": lead.version})
        return response, {0: travel}, product_id
    config = checkout_configuration(db)
    policies = list(db.scalars(select(Policy).where(Policy.active == True).order_by(Policy.created_at.desc(), Policy.id.desc()).with_for_update()))
    policy_by_month = {}
    for policy in policies: policy_by_month.setdefault(policy.months, policy)
    accepted = []
    for plan in plans:
        policy = policy_by_month.get(plan["months"])
        if not policy: continue
        guarantee = ((plan["total"] - plan["down_payment"]) * config["guarantee_bps"] + 9999) // 10000
        if not 0 < guarantee <= MAX_MONEY: fail("مبلغ چک ضمانت خارج از محدوده مجاز است.")
        terms = "\n".join(filter(None, [policy.terms, CHECKOUT_NOTICE,
            f"مبلغ چک ضمانت {guarantee:,} تومان، معادل {config['guarantee_bps']/100:g} درصد مانده اقساط است.",
            "تحویل اصل چک علاوه بر تصویر آن الزامی است." if policy.original_required else "بررسی تصویر چک و ثبت صیادی توسط مسئول مجاز الزامی است."]))
        accepted.append({**plan, "last_installment": plan["monthly_installment"], "fee": 0, "guarantee_amount": guarantee,
                         "guarantee_bps": config["guarantee_bps"], "first_due": estimated_first_due().isoformat(), "first_due_rule": FIRST_DUE_RULE,
                         "policy_id": policy.id, "original_required": policy.original_required, "terms": terms})
    if not accepted:
        return {**response, "message": "طرح اقساط فعال برای این انتخاب وجود ندارد؛ با پشتیبانی تماس بگیرید."}, {}, None
    selected = default_months if any(p["months"] == default_months for p in accepted) else accepted[0]["months"]
    response.update(status="ready", plans=accepted, default_months=selected, details=snapshots[selected])
    if capacity_review:
        travel = snapshots[selected]
        response["exchange"] = travel.get("tour", {}).get("exchange") or travel.get("settlement", {}).get("exchange")
    response["fingerprint"] = digest({"response": response, "request_version": lead.version, "snapshots": snapshots, "config": config})
    return response, snapshots, product_id


def confirm_checkout(db, customer, lead, months, fingerprint, accepted, deposit_percent=None, mode="installments", deposit_amount=None):
    # The owned request is locked by the caller. Its unique case_id mapping and
    # versioned update make network retries converge on the same purchase.
    if accepted != "yes": fail("پیش از تأیید، شرایط روش پرداخت انتخاب‌شده را مطالعه و قبول کنید.")
    response, snapshots, product_id = build_checkout(db, lead, deposit_percent, mode, deposit_amount)
    if response["status"] == "confirmed":
        case = db.get(Case, response["case_id"])
        previous = case.checkout_snapshot or {}
        if not previous.get("accepted_at") or mode != case.payment_mode or months != case.months or not isinstance(fingerprint, str) or not secrets.compare_digest(fingerprint, previous.get("fingerprint", "")):
            raise HTTPException(409, "این خرید قبلاً با شرایط دیگری ثبت شده است؛ برای ادامه پرونده خرید را باز کنید.")
        return {"ok": True, "case_id": response["case_id"]}
    if response["status"] != "ready": raise HTTPException(409, response.get("message", "پیشنهاد قابل تأیید نیست."))
    if not isinstance(fingerprint, str) or not secrets.compare_digest(fingerprint, response["fingerprint"]):
        raise HTTPException(409, "قیمت، ظرفیت یا شرایط تغییر کرده است؛ خلاصه تازه را دوباره بررسی و تأیید کنید.")
    plan = next((p for p in response["plans"] if p["months"] == months), None)
    if not plan: fail("دوره اقساط از طرح‌های مجاز این خرید انتخاب شود.")
    actor = "customer:" + customer.external_user_id
    snapshot = {"version": 1, "source_request_id": lead.id, "accepted_at": now().isoformat(), "quote": deepcopy(plan),
                "terms": plan["terms"], "request": request_info(lead), "first_due_rule": plan.get("first_due_rule"), "payment_mode": mode,
                "fingerprint": fingerprint, "service": deepcopy(snapshots[months]),
                "booking_flow": response.get("booking_flow", False), "journey_version": 2 if response.get("booking_flow") else 1,
                "deposit_percent": response.get("deposit_percent"), "deposit_amount": plan["down_payment"],
                "capacity_review": response.get("capacity_review")}
    if lead.case_id:
        case = db.get(Case, lead.case_id)
        # Record the original manual due date for audit without pretending it
        # was the customer's actual activation date.
        snapshot["original_proposal_first_due"] = case.first_due.isoformat() if case.first_due else None
        case.terms = plan["terms"]
        case.payment_mode = mode
        case.total, case.down_payment, case.fee = plan["total"] - plan["fee"], plan["down_payment"], plan["fee"]
        case.months, case.guarantee_amount, case.original_required = months, plan["guarantee_amount"], plan["original_required"]
        case.first_due = None if mode == "cash" else estimated_first_due()
        case.state = "awaiting_payment" if mode == "cash" else "awaiting_deposit"
        case.travel_snapshot = deepcopy(snapshots[months])
        case.checkout_snapshot = snapshot
    else:
        travel = snapshots[months]
        case = Case(code="QR-" + now().strftime("%y%m%d") + "-" + secrets.token_hex(4).upper(), customer_id=customer.id,
                    product_id=product_id, title=lead.title, total=plan["total"], down_payment=plan["down_payment"], fee=0,
                    payment_mode=mode, months=months, guarantee_amount=plan["guarantee_amount"], original_required=plan["original_required"],
                    first_due=None if mode == "cash" else estimated_first_due(), terms=plan["terms"], state="awaiting_payment" if mode == "cash" else "awaiting_deposit", booking_state="pending",
                    travel_date=lead.travel_date, traveler_count=lead.travelers, passport_required=travel.get("scope") == "international",
                    travel_snapshot=deepcopy(travel), checkout_snapshot=snapshot)
        db.add(case); db.flush()
        lead.case_id = case.id
    lead.status = "quoted"
    lead.updated_at = now()
    audit(db, actor, "checkout.confirmed", case.id, f"request={lead.id}; mode={mode}; months={months}; total={plan['total']}; fingerprint={fingerprint}")
    db.add(RequestMessage(request_id=lead.id, author_kind="customer", author_name=customer.name,
                          body=f"خرید نقدی {case.code} با پرداخت کامل {case.total:,} تومان تأیید شد." if mode == "cash" else f"شرایط خرید {case.code} با {months} قسط و پیش‌پرداخت {case.down_payment:,} تومان تأیید شد؛ ادامه در پرداخت‌نشده‌ها."))
    notify(db, case, "خرید نقدی ثبت شد؛ پرداخت کامل و بررسی مالی برای صدور لازم است." if mode == "cash" else "خرید شما در پرداخت‌نشده‌ها ثبت شد؛ ابتدا پیش‌پرداخت و سپس ارسال و تأیید چک ضمانت لازم است.")
    db.flush()
    return {"ok": True, "case_id": case.id}


def register_checkout_routes(app):
    @app.get("/internal/customer/requests/{request_id}/checkout")
    def checkout(request_id: str, request: Request, deposit_percent: int | None = None, payment_mode: str = "installments", deposit_amount: int | None = None, db=Depends(session, scope="function")):
        customer = portal_customer(request, db)
        lead = owned_request(db, customer, request_id)
        return build_checkout(db, lead, deposit_percent, payment_mode, deposit_amount)[0]

    @app.post("/internal/customer/requests/{request_id}/confirm")
    async def confirm(request_id: str, request: Request, db=Depends(session, scope="function")):
        customer = portal_customer(request, db)
        lead = owned_request(db, customer, request_id)
        data = await request.form(max_files=0, max_fields=6, max_part_size=4096)
        if set(data) - {"months", "fingerprint", "accepted", "deposit_percent", "payment_mode", "deposit_amount"}: fail("فیلد تأیید خرید معتبر نیست.")
        try: months = int(data.get("months", ""))
        except (TypeError, ValueError): fail("دوره اقساط معتبر انتخاب کنید.")
        try: percent = int(data["deposit_percent"]) if data.get("deposit_percent") else None
        except (TypeError, ValueError): fail("درصد پیش‌پرداخت معتبر نیست.")
        try: amount = int(data["deposit_amount"]) if data.get("deposit_amount") else None
        except (TypeError, ValueError): fail("مبلغ پیش‌پرداخت معتبر نیست.")
        if any(len(data.getlist(k)) != 1 for k in data): fail("فیلد تکراری معتبر نیست.")
        return confirm_checkout(db, customer, lead, months, data.get("fingerprint"), data.get("accepted"), percent, payment_mode(data.get("payment_mode", "installments")), amount)

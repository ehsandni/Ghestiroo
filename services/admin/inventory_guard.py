"""Local allocation guard. A confirmed case holds stock until explicit cancellation.

This is local allotment protection, not a claim of an external supplier reservation.
Unknown stock must remain an inquiry. All resource rows are locked in stable order.
"""
from collections import Counter
from fastapi import HTTPException
from sqlalchemy import or_, select
from .models import Case, Catalog


def claims(snapshot, travelers):
    result = []
    if snapshot.get("flight"):
        offer = snapshot["flight"]
        counts = snapshot.get("flight_intake", {}).get("passenger_counts", {})
        seats = counts.get("adults", travelers) + counts.get("children", 0)
        result.append((offer["id"], seats, 0, set()))
    if snapshot.get("train"):
        for leg in snapshot["train"].get("legs", []):
            result.append((leg["offer"]["id"], leg["reserved_places"], leg["compartments"], set()))
    if snapshot.get("bus"):
        bus = snapshot["bus"]
        for leg in [bus] + ([bus["return_leg"]] if bus.get("return_leg") else []):
            passengers = leg.get("passengers", [])
            seats = {str(p["seat"]) for p in passengers if p.get("seat")}
            count = sum(p.get("needs_seat", True) for p in passengers)
            result.append((leg["offer"]["id"], count, 0, seats))
    return result


def guard_inventory(db, snapshot, travelers, exclude_case=None):
    requested = claims(snapshot, travelers)
    if not requested:
        return
    ids = sorted({row[0] for row in requested})
    products = {p.id: p for p in db.scalars(select(Catalog).where(Catalog.id.in_(ids)).order_by(Catalog.id).with_for_update().execution_options(populate_existing=True))}
    quantities, compartments, seats = Counter(), Counter(), {}
    for identifier, count, private, chosen in requested:
        if type(count) is not int or count < 0 or type(private) is not int or private < 0:
            raise HTTPException(409, "اطلاعات ظرفیت انتخاب معتبر نیست؛ انتخاب را تازه کنید.")
        quantities[identifier] += count
        compartments[identifier] += private
        if seats.setdefault(identifier, set()) & chosen:
            raise HTTPException(409, "یک صندلی دوبار انتخاب شده است.")
        seats[identifier].update(chosen)
    # Return services can be shared even when a case has a different primary ID.
    travel = Case.travel_snapshot
    candidates = select(Case).where(Case.state != "cancelled", or_(
        Case.product_id.in_(ids), travel["flight"]["id"].as_string().in_(ids),
        travel["bus"]["offer"]["id"].as_string().in_(ids),
        travel["bus"]["return_leg"]["offer"]["id"].as_string().in_(ids),
        travel["train"]["legs"][0]["offer"]["id"].as_string().in_(ids),
        travel["train"]["legs"][1]["offer"]["id"].as_string().in_(ids)))
    used, private_used = Counter(), Counter()
    occupied = {}
    for case in db.scalars(candidates):
        if case.id == exclude_case:
            continue
        for identifier, count, private, chosen in claims(case.travel_snapshot or {}, case.traveler_count):
            used[identifier] += count
            private_used[identifier] += private
            occupied.setdefault(identifier, set()).update(chosen)
    for identifier in ids:
        product = products.get(identifier)
        if not product or product.status != "published":
            raise HTTPException(409, "سرویس انتخاب‌شده دیگر قابل خرید نیست.")
        details = product.details
        capacity = details.get("capacity")
        if product.kind == "bus-services":
            from .bus_rules import public_offer, catalog_query
            records = {p.id: p for p in db.scalars(catalog_query())}
            offer = public_offer(product, records)
            capacity = offer["capacity"] if offer else None
        elif product.kind == "trains" and not details.get("capacity_known"):
            capacity = None
        if type(capacity) is not int or capacity < 0 or details.get("availability", "available") != "available":
            raise HTTPException(409, "ظرفیت قطعی این سرویس باید توسط عملیات تأیید شود.")
        if used[identifier] + quantities[identifier] > capacity or seats[identifier] & occupied.get(identifier, set()):
            raise HTTPException(409, "ظرفیت یا صندلی این سرویس در خرید دیگری استفاده شده است؛ انتخاب را تازه کنید.")
        if product.kind == "trains" and compartments[identifier] and private_used[identifier] + compartments[identifier] > details.get("whole_compartments", 0):
            raise HTTPException(409, "کوپه کامل کافی باقی نمانده است.")

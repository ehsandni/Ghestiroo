"""Dated occupancy tariffs: source money stays in its original currencies."""
from copy import deepcopy
from datetime import date
import re
from fastapi import HTTPException
from .models import Catalog, now
from .finance import fail, INSTALLMENT_MONTHS
from .exchange import deposit
from .occupancy_pricing import money, parts, aggregate, GROUPS, MONEY_KEYS, basket
from .combined_tours import stays_for, identity, hotel_ids
from .catalog_reads import related_records
from .tour_expiry import current_tour_details


def fixed_transport(db, tour, departure):
    """One operator-selected round trip per departure; never a customer flight choice."""
    d = tour.details
    def company(identifier):
        row = db.get(Catalog, identifier) if identifier else None
        return row if row and row.kind == "airlines" and row.status == "published" else None
    carrier = company(departure.get("carrier_id") or d.get("airline"))
    returning = company(departure.get("return_carrier_id")) or carrier
    destination = db.get(Catalog, d.get("destination")) if d.get("destination") else None
    return dict(id="priced-flight", title="رفت‌وبرگشت تعیین‌شده این نوبت", transport=d.get("transport", "flight"),
                carrier=carrier.title if carrier else "", carrier_image=carrier.details.get("image", "") if carrier else "",
                return_carrier=returning.title if returning else "", return_carrier_image=returning.details.get("image", "") if returning else "",
                origin=d.get("origin", ""), destination=destination.title if destination else "",
                origin_airport=d.get("origin_airport", ""), destination_airport=d.get("destination_airport") or (destination.details.get("airport", "") if destination else ""),
                outbound_number=departure.get("flight_number") or departure.get("service_number", ""), outbound_time=departure.get("departure_time", ""),
                outbound_arrival_time=departure.get("arrival_time", ""), return_number=departure.get("return_flight_number", ""),
                return_time=departure.get("return_departure_time", ""), return_arrival_time=departure.get("return_arrival_time", ""),
                travel_class=departure.get("travel_class", ""), luggage=departure.get("luggage") if type(departure.get("luggage")) is int else 0, capacity=None)


def validate(db, details, published=False):
    _related = related_records(db, [details])
    seen = set()
    combinations = set()
    percent, interest = details.get("deposit_percent", 30), details.get("monthly_interest_percent", 6)
    if type(percent) is not int or not 30 <= percent <= 90 or type(interest) is not int or not 0 <= interest <= 100:
        fail("پیش‌پرداخت باید ۳۰ تا ۹۰ درصد و سود ماهانه صفر تا ۱۰۰ باشد.")
    if str(details.get("default_months", 12)) not in {str(m) for m in INSTALLMENT_MONTHS}: fail("دوره پیش‌فرض معتبر نیست.")
    departures = {d["external_id"]: d for d in details.get("departures", [])}
    for dep in departures.values():
        for key in ("carrier_id", "return_carrier_id"):
            if not dep.get(key): continue
            carrier = db.get(Catalog, dep[key])
            if not carrier or carrier.kind != "airlines" or carrier.status != "published" or carrier.details.get("transport", "flight") != details.get("transport", "flight"):
                fail("شرکت رفت‌وبرگشت هر نوبت باید فعال و متناسب با نوع سفر تور باشد.")
    for row in details.get("dated_rates", []):
        identifier = row.get("external_id")
        if not isinstance(identifier, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,100}", identifier) or identifier in seen: fail("شناسه نرخ‌های تاریخ‌دار یکتا و با حروف انگلیسی باشد.")
        seen.add(identifier)
        dep = departures.get(row.get("departure_id"))
        if not dep or not dep.get("return_date") or dep["return_date"] <= dep["departure"]:
            fail("نرخ هتل باید به نوبت با تاریخ رفت و برگشت معتبر متصل باشد.")
        hotel = db.get(Catalog, row.get("hotel_id"))
        if not hotel or hotel.kind != "hotels" or hotel.details.get("scope") != details.get("scope"):
            fail("هتل نرخ تاریخ‌دار معتبر و هم‌محدوده با تور باشد.")
        if hotel.id not in details.get("hotels", []): fail("هتل نرخ را در فهرست هتل‌های این تور انتخاب کنید.")
        if "stays" in row:
            stays = stays_for(db, details, row, dep)
            if row["hotel_id"] != stays[0]["hotel_id"] or any(s["hotel_id"] not in details.get("hotels", []) for s in stays):
                fail("همه هتل‌های پکیج باید به تور متصل باشند.")
        else:
            for key in ("country", "destination"):
                if details.get(key) and hotel.details.get(key) and details[key] != hotel.details[key]: fail("مقصد و کشور هتل و تور باید یکسان باشند.")
        from .tour_price_import import normalize
        combination = (dep["external_id"], identity(row)) if "stays" in row else (dep["external_id"], hotel.id, normalize(row.get("room")), row.get("board"))
        if combination in combinations: fail("نرخ تکراری برای تاریخ، هتل، اتاق و خدمات وجود دارد.")
        combinations.add(combination)
        if not row.get("room") or row.get("board") not in {"RO", "BB", "HB", "FB", "ALL", "UALL"}:
            fail("نوع اتاق و خدمات نرخ تاریخ‌دار را کامل کنید.")
        if money(row.get("double"), True)["amount"] == "0": fail("نرخ دوتخته مثبت باشد.")
        for group in MONEY_KEYS:
            value = money(row.get(group))
            if details.get("scope") == "domestic" and value and value["currency"] != "IRT": fail("نرخ تور داخلی باید تومانی باشد.")
    if published and not seen: fail("حداقل یک نرخ تاریخ‌دار برای تور ثبت کنید.")


def configuration(db, tour, *, selected_rate=None):
    from .tour_rules import today
    from .catalog_fields import definitions, public_details
    _related = related_records(db, [tour.details])
    validate(db, tour.details)
    details, departures, options = current_tour_details(tour.details, now()), [], []
    for row in details.get("departures", []):
        if row.get("departure", "") < today(): continue
        if row.get("booking_deadline") and row["booking_deadline"] < today(): continue
        departures.append({"id": row["external_id"], "date": row["departure"], "return_date": row["return_date"],
                           "availability": row.get("availability") if row.get("availability") in {"closed", "sold_out"} else "available" if row.get("availability") == "available" and row.get("capacity") else "on_request",
                           "capacity": None, "transport": fixed_transport(db, tour, row)})
    visible = {r["id"] for r in departures if r["availability"] not in {"sold_out", "closed"}}
    hotel_fields = definitions(db, "hotels")
    descriptions = {}
    def hotel_description(identifier):
        hotel = db.get(Catalog, identifier)
        if hotel.id not in descriptions: descriptions[hotel.id] = public_details(db, "hotels", hotel.details, hotel_fields)
        public = descriptions[hotel.id]
        stars = hotel.details.get("stars", 0)
        return {"hotel_id": hotel.id, "title": hotel.title, "image": public.get("image", ""),
                "stars": stars if type(stars) is int and 0 <= stars <= 5 else 0,
                "gallery": (public.get("gallery") or [])[:20], "summary": (public.get("summary") or public.get("body") or "")[:3000],
                "amenities": (public.get("amenities") or "")[:3000], "rules": (public.get("rules") or "")[:3000]}
    for row in details.get("dated_rates", []):
        if selected_rate is not None and row["external_id"] != selected_rate: continue
        if row["departure_id"] not in visible: continue
        if any(db.get(Catalog, hid).status != "published" for hid in hotel_ids(row)): continue
        categories = []
        for group in GROUPS:
            components = parts(row, group)
            if components is not None: categories.append({"group": group, "label": GROUPS[group], "components": aggregate(components)})
        option = {"id": row["external_id"], "departure_id": row["departure_id"], **hotel_description(row["hotel_id"]),
                  "room": row["room"], "board": row["board"], "location": row.get("location", ""), "categories": categories}
        if row.get("stays"):
            source_dep = next(d for d in details["departures"] if d["external_id"] == row["departure_id"])
            stays = [{**{k: v for k, v in stay.items() if k != "hotel"}, **hotel_description(stay["hotel_id"])} for stay in stays_for(db, details, row, source_dep)]
            option.update(stays=stays, title=" + ".join(s["title"] for s in stays),
                          room=" / ".join(s["room"] for s in stays), board=" / ".join(s["board"] for s in stays),
                          location=" ← ".join(s["destination"] for s in stays), stars=0)
        options.append(option)
    departures.sort(key=lambda d:d["date"])
    date_order = {d["id"]:d["date"] for d in departures}
    options.sort(key=lambda h:(date_order[h["departure_id"]], h["title"], h["room"]))
    return {"id": tour.id, "title": tour.title, "version": tour.version, "mode": "dated", "scope": details["scope"],
            "default_months": int(details.get("default_months", 12)), "months": list(INSTALLMENT_MONTHS),
            "departures": departures, "hotels": options,
            "visa": {"mode": "included", "amount": 0}, "price_basis": "هر نفر برای تمام شب‌های تور؛ پرواز طبق گروه مسافر"}


def quote(db, tour, selection, *, settle=False):
    from .tour_rules import digest
    # Validate the entire current tariff table, but only materialize the selected
    # hotel's descriptions/occupancy totals. Never cache settlement or availability.
    config = configuration(db, tour, selected_rate=selection.get("hotel_option_id", ""))
    dep = next((r for r in config["departures"] if r["id"] == selection.get("departure_id")), None)
    hotel = next((r for r in config["hotels"] if r["id"] == selection.get("hotel_option_id")), None)
    if not dep or dep["availability"] in {"sold_out", "closed"} or not hotel or hotel["departure_id"] != dep["id"]: fail("تاریخ و نرخ هتل انتخابی قابل ارائه نیستند.")
    months = selection.get("installment_months", config["default_months"])
    if type(months) is not int or months not in INSTALLMENT_MONTHS: fail("دوره اقساط معتبر نیست.")
    row = next(r for r in tour.details["dated_rates"] if r["external_id"] == hotel["id"])
    if selection.get("transport_id", "priced-flight") != "priced-flight": fail("رفت‌وبرگشت باید متعلق به پکیج قیمت‌گذاری‌شده باشد.")
    percent = deposit(selection.get("deposit_percent"), tour.details.get("deposit_percent", 30))
    values = basket(db, row, selection["party"] if selection.get("party") is not None else {"double": selection.get("travelers", 1)},
                    nights=(date.fromisoformat(dep["return_date"])-date.fromisoformat(dep["date"])).days,
                    percent=percent, interest=tour.details.get("monthly_interest_percent", 6), months=months, settle=settle)
    if type(selection.get("travelers", values["travelers"])) is not int or selection.get("travelers", values["travelers"]) != values["travelers"]: fail("تعداد و ترکیب مسافران یکسان نیستند.")
    source_dep = next(d for d in tour.details["departures"] if d["external_id"] == dep["id"])
    if source_dep.get("capacity") and values["travelers"] > source_dep["capacity"]: fail("ظرفیت نوبت برای این تعداد کافی نیست.")
    result = {"tour_id": tour.id, "version": tour.version, "mode": "dated", "currency": "IRT", "departure": dep,
              "transport": dep["transport"],
              "hotel": {**hotel, "capacity": None, "nights": (date.fromisoformat(dep["return_date"])-date.fromisoformat(dep["date"])).days},
              "installment_months": months, "deposit_percent": percent, "availability": dep["availability"],
              "price_basis": "نرخ هر نفر برای تمام شب‌های تور؛ هزینه پرواز مطابق گروه مسافر", **values}
    if selection.get("deposit_amount") is not None and not result["settlement"]: fail("ابتدا نرخ تبدیل به تومان باید ثبت شود.")
    if result["settlement"]:
        from .deposit_amounts import quote as amount_quote, bounds
        low, high = bounds(result["settlement"]["cash"])
        selected_down = selection.get("deposit_amount")
        if selected_down is None and not low <= result["settlement"]["down_payment"] <= high:
            selected_down = max(low, min(high, result["settlement"]["down_payment"]))
        if selected_down is not None:
            result["settlement"].update(amount_quote(result["settlement"]["cash"], selected_down, tour.details.get("monthly_interest_percent", 6) * 100, months))
        if selection.get("deposit_amount") is not None: result["deposit_amount"] = selected_down
    linked_versions = {hid: db.get(Catalog, hid).version for hid in hotel_ids(row)}
    carrier_ids = {source_dep.get("carrier_id") or tour.details.get("airline"), source_dep.get("return_carrier_id")}
    carrier_versions = {cid: db.get(Catalog, cid).version for cid in carrier_ids if cid and db.get(Catalog, cid)}
    result["fingerprint"] = digest({"quote": result, "hotel_versions": linked_versions, "carrier_versions": carrier_versions})
    return result


def hotel_tours(db, hotel_id):
    from sqlalchemy import select
    from .models import CatalogLink
    result = []
    # EXISTS avoids duplicate tours without comparing PostgreSQL JSON columns.
    linked = select(CatalogLink.source_id).where(
        CatalogLink.source_id == Catalog.id, CatalogLink.target_id == hotel_id).exists()
    for tour in db.scalars(select(Catalog).where(
            linked, Catalog.kind == "tours", Catalog.status == "published")):
        if tour.details.get("price_mode") != "dated": continue
        try: config = configuration(db, tour)
        except (HTTPException, ValueError, KeyError): continue
        dates = {d["id"]: d for d in config["departures"]}
        for row in config["hotels"]:
            if hotel_id in [s["hotel_id"] for s in row.get("stays", [row])]:
                result.append({"tour_id": tour.id, "tour_title": tour.title, **deepcopy(row), "departure": dates[row["departure_id"]]})
    return result

def hotel_rate_map(db):
    from sqlalchemy import select
    result = {}
    tours = db.scalars(select(Catalog).where(Catalog.kind == "tours", Catalog.status == "published", Catalog.details["price_mode"].as_string() == "dated"))
    for tour in tours:
        try: config = configuration(db, tour)
        except (HTTPException, ValueError, KeyError): continue
        dates = {d["id"]:d for d in config["departures"]}
        for row in config["hotels"]:
            for hid in set(s["hotel_id"] for s in row.get("stays", [row])):
                result.setdefault(hid, []).append({"tour_id":tour.id, "tour_title":tour.title, **row, "departure":dates[row["departure_id"]]})
    return result

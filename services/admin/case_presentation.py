"""Readable, whitelisted snapshots shared by finance views; never dump internal JSON."""
from .finance import is_checkout_case


def finance_facts(case):
    if case.payment_mode == "cash": return [("قیمت نقدی خدمت", case.total), ("سود خرید", 0), ("مبلغ نهایی خرید", case.total)]
    if not is_checkout_case(case):
        return [("قیمت خدمت", case.total), ("هزینه اقساط", case.fee), ("کل تعهد", case.total+case.fee)]
    quote = (case.checkout_snapshot or {}).get("quote", {})
    cash = quote.get("cash")
    if type(cash) is int and 0 < cash <= case.total+case.fee:
        return [("قیمت نقدی خدمت", cash), ("تفاوت قیمت نقدی و اقساطی", case.total+case.fee-cash), ("مبلغ نهایی خرید", case.total+case.fee)]
    return [("مبلغ پیشنهاد", case.total), ("کارمزد درج‌شده در پیشنهاد", case.fee), ("مبلغ نهایی خرید", case.total+case.fee)]


def service_details(case):
    """No document IDs, provider internals, arbitrary values or editable live prices."""
    snapshot = (case.checkout_snapshot or {}).get("service") or case.travel_snapshot or {}
    sections = []

    def scalar(value):
        if isinstance(value, dict):
            return " · ".join(str(value[k]) for k in ("city", "title") if value.get(k))
        return str(value) if isinstance(value, (str, int)) and not isinstance(value, bool) else ""

    def section(title, values):
        rows = [{"label": label, "value": scalar(value)} for label, value in values if value is not None and scalar(value)]
        if rows: sections.append({"title": title, "fields": rows})

    def leg_details(title, offer, leg=None):
        leg = leg or {}
        section(title, [("خدمت", offer.get("title")), ("مبدأ", offer.get("origin")), ("مقصد", offer.get("destination") or offer.get("destination_text")),
            ("حرکت", offer.get("departure")), ("ساعت حرکت", offer.get("time")), ("تاریخ رسیدن", offer.get("arrival_date")),
            ("زمان رسیدن", offer.get("arrival")), ("شرکت", offer.get("carrier") or offer.get("company")),
            ("وسیله", offer.get("vehicle")), ("شماره پرواز", offer.get("flight_number")), ("کلاس", offer.get("class")),
            ("بار مجاز", offer.get("luggage")), ("محل سوار شدن", offer.get("boarding")), ("محل پیاده شدن", offer.get("alighting")),
            ("صندلی موردنیاز", leg.get("seats")), ("تعداد کوپه", leg.get("compartments")),
            ("صندلی‌های انتخابی", "، ".join(str(p["seat"]) for p in leg.get("passengers", []) if p.get("seat")))])
        extras = leg.get("extras") or (leg.get("quote") or {}).get("extras") or []
        section(title + " · خدمات جانبی", [("خدمت", e.get("title") or e.get("label") or e.get("code") or e.get("key")) for e in extras if isinstance(e, dict)])

    if snapshot.get("flight"):
        flight = snapshot["flight"]
        leg_details("پرواز رفت", flight)
        if flight.get("trip_type") == "round-trip":
            section("پرواز برگشت", [("حرکت", flight.get("return_date")), ("ساعت حرکت", flight.get("return_time")),
                ("تاریخ رسیدن", flight.get("return_arrival_date")), ("زمان رسیدن", flight.get("return_arrival")),
                ("شماره پرواز", flight.get("return_flight_number")), ("کلاس", flight.get("return_class")), ("بار مجاز", flight.get("return_luggage"))])
    if snapshot.get("train"):
        for index, leg in enumerate(snapshot["train"].get("legs", [])):
            leg_details("قطار " + ("رفت" if index == 0 else "برگشت"), leg.get("offer", {}), leg)
    if snapshot.get("bus"):
        bus = snapshot["bus"]
        leg_details("اتوبوس رفت", bus.get("offer", {}), bus)
        if bus.get("return_leg"):
            back = bus["return_leg"]
            leg_details("اتوبوس برگشت", back.get("offer", {}), back)
    if snapshot.get("tour"):
        tour = snapshot["tour"]
        departure, transport, hotel = tour.get("departure", {}), tour.get("transport", {}), tour.get("hotel", {})
        section("تور و حمل‌ونقل", [("تاریخ رفت", departure.get("date")), ("تاریخ برگشت", departure.get("return_date")),
            ("حمل‌ونقل", transport.get("title")), ("شرکت رفت", transport.get("carrier")), ("شماره رفت", transport.get("outbound_number")),
            ("ساعت رفت", transport.get("outbound_time")), ("شرکت برگشت", transport.get("return_carrier")),
            ("شماره برگشت", transport.get("return_number")), ("ساعت برگشت", transport.get("return_time"))])
        section("اقامت تور", [("هتل", hotel.get("title")), ("اتاق", hotel.get("room")), ("خدمات", hotel.get("board")), ("شب", hotel.get("nights"))])
        for index, stay in enumerate(hotel.get("stays", []), 1):
            section(f"اقامت {index} پکیج ترکیبی", [("هتل", stay.get("title")), ("مقصد", stay.get("destination")), ("شب", stay.get("nights")), ("اتاق", stay.get("room")), ("خدمات", stay.get("board"))])
        if tour.get("mode") == "dated":
            def mixed(parts): return " + ".join(str(p["amount"])+" "+p["currency"] for p in parts)
            prices = [("قیمت اصلی پکیج", mixed(tour["components"]))]
            prices += [(str(line["count"])+" × "+line["label"], mixed(line["total"])) for line in tour["lines"]]
            prices += [("نرخ هر "+key+" به تومان", value["rate"]) for key,value in tour.get("exchange_rates",{}).items() if key != "IRT"]
            prices += [("معادل پایه به تومان", (tour.get("settlement") or {}).get("cash"))]
            section("تعرفه مسافران و نرخ ارز هنگام خرید", prices)
    if snapshot.get("hotel"):
        hotel = snapshot["hotel"]
        room, stay = hotel.get("room", {}), hotel.get("stay", {})
        if not isinstance(room, dict): room = {"room": room}
        section("اقامت هتل", [("هتل", hotel.get("title")), ("اتاق", room.get("room") or snapshot.get("room")),
            ("خدمات", room.get("board") or snapshot.get("board")), ("ورود", stay.get("checkin")), ("خروج", stay.get("checkout")),
            ("تعداد اتاق", stay.get("rooms")), ("تعداد شب", stay.get("nights")), ("تعداد مهمان", stay.get("guests")),
            ("شرایط اتاق", room.get("conditions")), ("لغو اتاق", room.get("refund_rules")), ("قوانین هتل", hotel.get("rules")),
            ("لغو هتل", hotel.get("refund_rules")), ("هزینه‌های محلی", hotel.get("local_charges"))])
    if snapshot.get("product"):
        section("خدمت انتخاب‌شده", [("خدمت", snapshot["product"].get("title"))])
    if snapshot.get("departure"):
        section("زمان سفر", [("تاریخ رفت", snapshot["departure"].get("departure")), ("تاریخ برگشت", snapshot["departure"].get("return_date"))])
    return sections

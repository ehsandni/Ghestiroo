"""Catalog form presentation and precise validation locations."""
from contextlib import contextmanager
from fastapi import HTTPException

MONEY_KEYS = {"price", "cash_price", "down_payment", "monthly_payment", "monthly_installment", "flight_price", "service_amount", "visa_amount", "child_bed", "child_no_bed", "infant", "nightly_price", "amount", "adult_fare", "child_fare", "infant_seat_fare", "empty_fare", "extra", "double", "single", "flight_adult", "flight_child", "flight_extra"}


@contextmanager
def field_location(field, row=None, column=None):
    try:
        yield
    except HTTPException as exc:
        if exc.status_code in {400, 422} and not getattr(exc, "catalog_errors", None):
            exc.catalog_errors = [dict(field=field, row=row, column=column, message=str(exc.detail))]
        raise


def field_fail(field, message):
    with field_location(field):
        raise HTTPException(400, message)


def configure(catalog, f):
    catalog["airports"] = dict(title="فرودگاه‌ها", singular="فرودگاه", group="اطلاعات سفر", icon="plane", fields=[
        f("country", "کشور", "relation", target="countries", required=True),
        f("city", "شهر", "relation", target="destinations", required=True),
        f("title", "نام فرودگاه؛ اختیاری"),
        f("code", "کد فرودگاه", required=True, pattern="[A-Z]{3}", maxlength=3, uppercase=True),
        f("status", "وضعیت", "select", options=[("draft","پیش‌نویس"),("published","انتشار"),("archived","بایگانی")])])
    catalog["tours"]["fields"] = [field for field in catalog["tours"]["fields"] if field["key"] not in {"latin_title", "passport_notes", "entry_requirements"}]
    catalog["tours"]["fields"].append(f("destination_airport", "کد فرودگاه مقصد", when={"transport": ["flight", "mixed"]}))
    for kind, config in catalog.items():
        for field in config["fields"]:
            if kind=="tours" and field["key"]=="external_id":
                field["help"]="برای شناسایی تور هنگام ورود Excel و همگام‌سازی است؛ خالی بگذارید تا خودکار تولید شود. شناسهٔ تور موجود ثابت می‌ماند."
            if field["type"] == "number" and field["key"] in MONEY_KEYS:
                field["money"] = True
            key = field["key"]
            if kind in {"tours", "tickets"} and key in {"origin", "destination_text"} or kind == "hotels" and key == "city":
                field["city_picker"] = "title"
            if kind in {"tours", "hotels"} and key == "destination": field["city_picker"] = "id"
            if kind in {"tours", "tickets"} and key in {"origin_airport", "destination_airport"}: field["airport_picker"] = True

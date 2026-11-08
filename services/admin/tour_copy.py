"""Populate a new tour form from an existing tour; never update the source."""
from copy import deepcopy
from fastapi import HTTPException
from .models import Catalog


def source_tour(db, identifier):
    source = db.get(Catalog, identifier)
    if not source or source.kind != "tours":
        raise HTTPException(404, "تور انتخاب‌شده برای کپی پیدا نشد.")
    return source


def empty_pricing_details(source):
    details=deepcopy(source.details)
    # Copy the introduction, route, media and payment preferences, not inventory
    # or supplier tariffs belonging to the original tour.
    for key in ("departures", "itinerary", "hotels", "dated_rates", "hotel_options", "transport_options", "packages"):
        details[key]=[]
    for key in ("flight_price", "service_amount", "visa_amount", "down_payment", "monthly_payment"):
        details[key]=0
    for key in ("price_basis", "price_source", "price_valid_until", "inventory_source"):
        details.pop(key,None)
    details.update(price_mode="dated", featured=False)
    return details


def tour_form_values(source):
    return {**empty_pricing_details(source), "title": source.title, "external_id": "",
            "price": 0, "currency": source.currency,
            "status": "draft", "sort_order": 0}


def copied_details(db, data):
    source = source_tour(db, str(data.get("copy_from", "")))
    if data.get("id"):
        raise HTTPException(400, "کپی تور باید به‌عنوان یک تور جدید ذخیره شود.")
    if str(source.version) != str(data.get("copy_version", "")):
        raise HTTPException(409, "تور مبدأ بعد از کپی تغییر کرده است؛ اطلاعات فرم شما حفظ شد. برای دریافت نسخه جدید، دوباره کپی تور را باز کنید.")
    return empty_pricing_details(source)

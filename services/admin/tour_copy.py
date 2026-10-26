"""Populate a new tour form from an existing tour; never update the source."""
from copy import deepcopy
from fastapi import HTTPException
from .models import Catalog


def source_tour(db, identifier):
    source = db.get(Catalog, identifier)
    if not source or source.kind != "tours":
        raise HTTPException(404, "تور انتخاب‌شده برای کپی پیدا نشد.")
    return source


def tour_form_values(source):
    return {**deepcopy(source.details), "title": source.title, "external_id": "",
            "price": source.price, "currency": source.currency,
            "status": source.status, "sort_order": source.sort_order}


def copied_details(db, data):
    source = source_tour(db, str(data.get("copy_from", "")))
    if data.get("id"):
        raise HTTPException(400, "کپی تور باید به‌عنوان یک تور جدید ذخیره شود.")
    if str(source.version) != str(data.get("copy_version", "")):
        raise HTTPException(409, "تور مبدأ بعد از کپی تغییر کرده است؛ اطلاعات فرم شما حفظ شد. برای دریافت نسخه جدید، دوباره کپی تور را باز کنید.")
    return deepcopy(source.details)

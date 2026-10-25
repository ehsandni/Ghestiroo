"""Shared identity and itinerary rules for combined hotel packages."""
from datetime import date

from .finance import fail
from .models import Catalog


def stays_for(db, details, row, departure):
    stays = row.get("stays")
    if not isinstance(stays, list) or not 2 <= len(stays) <= 20 or any(not isinstance(s, dict) for s in stays):
        fail("پکیج ترکیبی باید ۲ تا ۲۰ اقامت مرتب داشته باشد.")
    itinerary = details.get("itinerary", [])
    stages = [s for s in itinerary if s.get("stay_destination") or s.get("nights")]
    if len(stages) != len(stays):
        fail("در برنامه سفر، مقصد و تعداد شب را برای هر اقامت ترکیبی به ترتیب وارد کنید؛ تعداد اقامت‌ها باید با هتل‌های پکیج برابر باشد.")
    result = []
    for index, (stay, stage) in enumerate(zip(stays, stages), 1):
        if set(stay) - {"hotel_id", "room", "board", "location"}:
            fail("اطلاعات اقامت ترکیبی نامعتبر است.")
        hotel = db.get(Catalog, stay.get("hotel_id")) if isinstance(stay.get("hotel_id"), str) else None
        if not hotel or hotel.kind != "hotels" or hotel.details.get("scope") != details.get("scope"):
            fail(f"هتل اقامت {index} باید موجود و هم‌محدوده با تور باشد.")
        destination = db.get(Catalog, stage.get("stay_destination")) if isinstance(stage.get("stay_destination"), str) else None
        nights = stage.get("nights")
        if not destination or destination.kind != "destinations" or destination.status == "archived" or type(nights) is not int or not 1 <= nights <= 90:
            fail(f"مقصد ثبت‌شده و تعداد شب ۱ تا ۹۰ را برای اقامت {index} در برنامه سفر تکمیل کنید.")
        if hotel.details.get("destination") != destination.id:
            fail(f"هتل «{hotel.title}» متعلق به مقصد اقامت {index} «{destination.title}» نیست؛ ترتیب هتل‌ها را بررسی کنید.")
        if not isinstance(stay.get("room"), str) or not 1 <= len(stay["room"].strip()) <= 200 or stay.get("board") not in {"RO", "BB", "HB", "FB", "ALL", "UALL"}:
            fail(f"نوع اتاق و خدمات اقامت {index} معتبر نیست.")
        if not isinstance(stay.get("location", ""), str) or len(stay.get("location", "")) > 2000:
            fail("منطقه اقامت معتبر نیست.")
        result.append({**stay, "hotel": hotel, "destination_id": destination.id, "destination": destination.title, "nights": nights})
    total = sum(s["nights"] for s in result)
    if details.get("nights") != total:
        fail("تعداد شب اقامت تور باید برابر مجموع شب‌های اقامت‌های برنامه سفر باشد.")
    if total > 90 or total != (date.fromisoformat(departure["return_date"]) - date.fromisoformat(departure["departure"])).days:
        fail("مجموع شب‌های اقامت ترکیبی باید با فاصله تاریخ رفت و برگشت نوبت برابر و حداکثر ۹۰ شب باشد.")
    return result


def identity(row):
    from .tour_price_import import normalize
    return tuple((s.get("hotel_id"), normalize(s.get("room")), s.get("board")) for s in row.get("stays", []))


def hotel_ids(row):
    return [s["hotel_id"] for s in row["stays"]] if row.get("stays") else [row["hotel_id"]]

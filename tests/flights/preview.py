"""Disposable flight/admin integration fixture. Never reads the shared database."""
import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
with tempfile.TemporaryDirectory(prefix="ghestiroo-flight-preview-", ignore_cleanup_errors=True) as directory:
    os.environ.update(ADMIN_DATABASE_URL="sqlite:///" + str(Path(directory) / "test.db"), ADMIN_DATA_DIR=directory,
                      WEBSITE_PROFILE_DIR=str(Path(directory) / "profiles"), ADMIN_AUTO_MIGRATE="true", ADMIN_REQUIRE_POSTGRES="false",
                      ADMIN_BOOTSTRAP_USER="flighttest", ADMIN_BOOTSTRAP_PASSWORD="Flight-test-only-Password-4689",
                      ADMIN_BRIDGE_SECRET="flight-test-only-bridge-secret-123456789", ADMIN_SECURE_COOKIES="false",
                      ADMIN_ALLOWED_ORIGINS="http://127.0.0.1:3144")
    from services.admin.initialize import initialize
    from services.admin.db import SessionLocal, engine
    from services.admin.models import Catalog
    from services.admin.flight_rules import validate_flight
    initialize()
    with SessionLocal.begin() as db:
        airline = Catalog(id="flight-test-airline", kind="airlines", title="هواپیمایی آزمایشی", status="published", details={"transport": "flight"})
        db.add(airline)
        for priority, (code, title) in enumerate([("IR", "ایران"), ("TR", "ترکیه")], start=1):
            db.add(Catalog(id="flight-country-" + code, kind="countries", title=title, status="published", sort_order=priority, details={"flag": code}))
        rows = [
            ("kish", "domestic", "کیش", "KIH", "IRT", 3_000_000, 750_000, "08:30", "10:15", 105, 0, "one-way"),
            ("mashhad", "domestic", "مشهد", "MHD", "IRT", 2_400_000, 450_000, "15:00", "16:20", 80, 0, "one-way"),
            ("shiraz", "domestic", "شیراز", "SYZ", "IRT", 4_000_000, 800_000, "19:00", "20:25", 85, 0, "round-trip"),
            ("istanbul", "international", "استانبول", "IST", "USD", 120, 30, "07:30", "10:20", 200, 0, "one-way"),
            ("istanbul-eur", "international", "استانبول", "IST", "EUR", 110, 25, "13:00", "17:00", 270, 1, "one-way"),
            ("dubai", "international", "دبی", "DXB", "IRT", 7_000_000, 1_500_000, "09:00", "11:30", 120, 0, "round-trip"),
        ]
        for index, (slug, scope, destination, airport, currency, deposit, monthly, departure, arrival, duration, stops, trip) in enumerate(rows):
            details = {"scope": scope, "transport": "flight", "origin": "تهران", "destination_text": destination,
                       "origin_airport": "THR" if scope == "domestic" else "IKA", "destination_airport": airport,
                       "origin_country": "flight-country-IR", "destination_country": "flight-country-TR" if scope == "international" else "flight-country-IR",
                       "departure": "2030-01-10", "time": departure, "arrival": arrival, "arrival_date": "2030-01-10",
                       "flight_number": "TEST" + str(index + 100), "airline": airline.id, "class": "اقتصادی", "vehicle": "Airbus A320",
                       "duration_minutes": duration, "stops": stops, "stop_description": "یک توقف در فرودگاه میانی" if stops else "",
                       "luggage": 25, "cabin_baggage": 7, "capacity": 8, "availability": "available", "trip_type": trip,
                       "down_payment": deposit, "monthly_installment": monthly, "price_valid_until": "2030-01-09",
                       "refund_rules": "قوانین استرداد نمونه برای آزمون رابط؛ نرخ واقعی نیست.", "change_rules": "تغییر تاریخ پس از بررسی ظرفیت.",
                       "installment_terms": "طرح آزمایشی: یک پیش‌پرداخت و ۱۲ قسط برابر.", "body": "این پرواز فقط در محیط آزمایش محلی وجود دارد."}
            if trip == "round-trip":
                details.update(return_date="2030-01-15", return_time="18:00", return_arrival="20:00", return_arrival_date="2030-01-15", return_luggage=25, return_class="اقتصادی", return_stops=0, return_duration_minutes=120)
            if slug in {"shiraz", "dubai", "istanbul", "istanbul-eur"}:
                details.update(cash_price={"shiraz":10000000,"dubai":20000000,"istanbul":600,"istanbul-eur":500}[slug], deposit_percent=30, monthly_interest_percent=6, installment_terms="اقساط انتخابی بر اساس دوره انتخاب‌شده؛ پیش‌پرداخت ۳۰ درصد.")
            values = {"currency": currency, "status": "published"}
            validate_flight(details, values)
            db.add(Catalog(id="flight-test-" + slug, kind="tickets", title="پرواز آزمایشی تهران به " + destination, status="published", currency=currency, price=values["price"], sort_order=index, details=details))
        db.add(Catalog(kind="flight-content", title="مقصد را تو انتخاب کن؛ سبک‌تر سفر کن.", status="published", details={"placement": "intro", "scope": "", "summary": "پیش‌نمایش آزمایشی · تمام پروازها و قیمت‌های این محیط نمونه هستند."}))
        for index, (title, body) in enumerate([
            ("مسیرت را پیدا کن", "داخلی یا خارجی را انتخاب کن و پروازهای مسیر دلخواهت را ببین."),
            ("با خیال روشن مقایسه کن", "ساعت، ایرلاین، بار مجاز و قوانین پرواز را در کنار هم بررسی کن."),
            ("پرداختت را برنامه‌ریزی کن", "پیش‌پرداخت و مبلغ هر یک از ۱۲ قسط را پیش از ثبت درخواست ببین."),
        ]):
            db.add(Catalog(kind="flight-content", title=title, status="published", sort_order=index, details={"placement": "guide", "scope": "", "body": body}))
    import uvicorn
    try:
        uvicorn.run("services.admin.app:app", host="127.0.0.1", port=3144, log_level="warning")
    finally:
        engine.dispose()

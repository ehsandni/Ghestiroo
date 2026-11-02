"""Disposable tour CMS for full-stack tests and design review; no production data."""
import os
import sys
import tempfile
import shutil
from hashlib import sha256
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
def image_id(name): return sha256(name.encode()).hexdigest()[:32]


def selectable_package(scope, nights):
    """Known integer prices, scoped relations and two genuinely different departures."""
    domestic = scope == "domestic"
    departure = date.today() + timedelta(days=45)
    later = departure + timedelta(days=14)
    hotel_prefix = "hotel-kish-" if domestic else "hotel-antalya-"
    transports = [
        dict(external_id="T1", departure_id="D1", transport="flight", title="پرواز رفت‌وبرگشت صبح",
             carrier_id="airline-test", outbound_number="TEST-101", outbound_time="08:00", outbound_arrival_time="10:00",
             return_number="TEST-102", return_time="18:00", return_arrival_time="20:00", amount=4_000_000 if domestic else 200,
             availability="available", capacity=9),
        dict(external_id="T4", departure_id="D2", transport="flight", title="پرواز ویژه نوبت دوم",
             carrier_id="airline-test", outbound_number="TEST-201", outbound_time="09:00", outbound_arrival_time="11:00",
             return_number="TEST-202", return_time="19:00", return_arrival_time="21:00", amount=5_000_000 if domestic else 250,
             availability="available", capacity=9),
    ]
    if domestic:
        transports[1:1] = [
            dict(external_id="T2", departure_id="D1", transport="train", title="قطار رفت‌وبرگشت چهار تخته",
                 carrier_id="rail-test", outbound_number="RAIL-101", outbound_time="20:00", outbound_arrival_time="08:00",
                 return_number="RAIL-102", return_time="20:30", return_arrival_time="08:30", amount=2_000_000,
                 availability="available", capacity=9),
            dict(external_id="T3", departure_id="D1", transport="bus", title="اتوبوس رفت‌وبرگشت VIP",
                 carrier_id="bus-test", outbound_number="BUS-101", outbound_time="21:00", outbound_arrival_time="09:00",
                 return_number="BUS-102", return_time="21:30", return_arrival_time="09:30", amount=1_000_000,
                 availability="available", capacity=9),
        ]
    hotels = [
        dict(external_id="H1", departure_id="D1", transport_id="", hotel_id=hotel_prefix+"standard", room="اتاق دوتخته استاندارد",
             board="BB", nights=nights, amount=6_000_000 if domestic else 600, availability="available", capacity=9),
        dict(external_id="H2", departure_id="D1", transport_id="", hotel_id=hotel_prefix+"premium", room="اتاق دوتخته رو به دریا",
             board="HB", nights=nights, amount=10_000_000 if domestic else 800, availability="available", capacity=9),
        dict(external_id="H4", departure_id="D2", transport_id="T4", hotel_id=hotel_prefix+"premium", room="اتاق دوتخته نوبت دوم",
             board="HB", nights=nights, amount=12_000_000 if domestic else 900, availability="available", capacity=9),
    ]
    if domestic:
        hotels.insert(2, dict(external_id="H3", departure_id="D1", transport_id="T3", hotel_id=hotel_prefix+"standard",
                             room="اتاق اقتصادی ویژه اتوبوس", board="BB", nights=nights, amount=5_000_000,
                             availability="available", capacity=9))
    return dict(price_mode="configurable", transport="mixed" if domestic else "flight", deposit_percent=30, monthly_interest_percent=6, default_months=12,
                service_amount=500_000 if domestic else 50, visa_mode="not_required" if domestic else "separate", visa_amount=0 if domestic else 100,
                hotels=[hotel_prefix+"standard", hotel_prefix+"premium"], transport_options=transports, hotel_options=hotels,
                departures=[dict(external_id=identifier, departure=day.isoformat(), return_date=(day+timedelta(days=nights)).isoformat(),
                                 availability="available", capacity=9) for identifier, day in [("D1", departure), ("D2", later)]])

with tempfile.TemporaryDirectory(prefix="ghestiroo-tours-ui-", ignore_cleanup_errors=True) as directory:
    os.environ.update(ADMIN_DATABASE_URL="sqlite:///" + str(Path(directory) / "test.db"), ADMIN_DATA_DIR=directory,
                      WEBSITE_PROFILE_DIR=str(Path(directory) / "profiles"), ADMIN_AUTO_MIGRATE="true", ADMIN_REQUIRE_POSTGRES="false",
                      ADMIN_BOOTSTRAP_USER="tourtest", ADMIN_BOOTSTRAP_PASSWORD="Tour-test-only-Password-4689",
                      ADMIN_BRIDGE_SECRET="tour-test-only-bridge-secret-123456789", ADMIN_SECURE_COOKIES="false",
                      ADMIN_ALLOWED_ORIGINS="http://127.0.0.1:3151,http://127.0.0.1:3150")
    from services.admin.initialize import initialize
    from services.admin.db import SessionLocal, engine
    from services.admin.models import Catalog, ManagedFile
    from services.admin.storage import UPLOADS
    initialize()
    with SessionLocal.begin() as db:
        db.add_all([
            Catalog(id="country-ir", kind="countries", title="ایران", status="published", sort_order=1, details={"flag": "IR"}),
            Catalog(id="country-tr", kind="countries", title="ترکیه", status="published", sort_order=2, details={"flag": "TR"}),
            Catalog(id="country-th", kind="countries", title="تایلند", status="published", sort_order=3, details={"flag": "TH"}),
            Catalog(id="airline-test", kind="airlines", title="شرکت هواپیمایی نمونه", status="published", details={"transport": "flight"}),
            Catalog(id="rail-test", kind="airlines", title="شرکت قطار نمونه", status="published", details={"transport": "train"}),
            Catalog(id="bus-test", kind="airlines", title="شرکت اتوبوس نمونه", status="published", details={"transport": "bus"}),
        ])
        for priority, (slug, title, country) in enumerate([("kish", "کیش", "ir"), ("istanbul", "استانبول", "tr"), ("antalya", "آنتالیا", "tr"), ("phuket", "پوکت", "th")], start=1):
            db.add(Catalog(id="city-"+slug, kind="destinations", title=title, status="published", sort_order=priority, details={"country": "country-"+country}))
        for name, source in [("antalya", "home-tours/hotel-antalya.webp"), ("istanbul", "home-tours/hotel-istanbul.webp"), ("kish", "home-tours/hotel-kish.webp"), ("phuket", "concepts/destination-phuket.webp")]:
            shutil.copyfile(ROOT / "public" / source, UPLOADS / (name+".webp"))
            db.add(ManagedFile(id=image_id(name), name=name+".webp", path=name+".webp", mime="image/webp", size=(UPLOADS/(name+".webp")).stat().st_size, private=False))
        for city, scope, country in [("kish", "domestic", "ir"), ("antalya", "international", "tr")]:
            for kind, title, stars in [("standard", "هتل آرامش", 4), ("premium", "هتل چشم‌انداز", 5)]:
                db.add(Catalog(id=f"hotel-{city}-{kind}", kind="hotels", title=title, status="published", currency="IRT" if scope == "domestic" else "EUR",
                               details=dict(scope=scope, country="country-"+country, destination="city-"+city,
                                            city="کیش" if scope == "domestic" else "آنتالیا", address="نشانی آزمایشی هتل",
                                            stars=stars, image=image_id(city), alt=title, amenities="صبحانه\nاینترنت", body="هتل نمونه برای آزمون انتخاب تور")))
        destinations = [("antalya", "آنتالیا؛ آرامش کنار مدیترانه", "tr", "EUR", 400, 80, 8, 7, "5", "UALL"),
                        ("istanbul", "استانبول؛ شهر و طعم زندگی", "tr", "USD", 300, 50, 6, 5, "4", "BB"),
                        ("kish", "کیش؛ چند روز به رنگ دریا", "ir", "IRT", 12000000, 1500000, 5, 4, "5", "BB"),
                        ("phuket", "پوکت؛ طبیعت و ساحل", "th", "USD", 500, 100, 8, 7, "5", "BB")]
        for index in range(13):
            slug, title, country, currency, down, monthly, days, nights, stars, board = destinations[index % 4]
            suffix = "" if index < 4 else f" · برنامه {index+1}"
            db.add(Catalog(id=f"tour-{index}", kind="tours", title=title+suffix, price=down+12*monthly, currency=currency,
                sort_order=index, status="published", details={
                    "scope": "domestic" if country=="ir" else "international", "destination": "city-"+slug, "country": "country-"+country,
                    "origin": "تهران", "summary": "فرصتی برای کشف مقصد، استراحت و تجربه‌های تازه؛ با اقامت و خدمات برنامه‌ریزی‌شده.",
                    "body": "این محتوای آزمایشی برای بررسی اتصال صفحه تورها به پنل مدیریت است.\n\nزمان آزاد برای بازدید از دیدنی‌ها و استراحت در مقصد در نظر بگیرید.\nخدمات خارج از برنامه:\n— ناهار و شام\n— عوارض خروج از کشور\nمسئولیت کنترل اعتبار گذرنامه بر عهده مسافر است.", "image": image_id(slug), "alt": "تصویر نمونهٔ مقصد",
                    "duration": days, "nights": nights, "hotel_stars": stars, "board": board, "transport": "flight", "airline": "airline-test",
                    "direct_flight": index % 2 == 0, "featured": index < 3, "services": "پرواز رفت و برگشت\nترانسفر فرودگاهی\nبیمه مسافرتی",
                    "price_mode": "installments", "installment_months": 12, "down_payment": down, "monthly_payment": monthly,
                    "price_basis": "هر نفر در اتاق دوتخته", "price_valid_until": (date.today()+timedelta(days=90)).isoformat(), "price_source": "TEST-ONLY-PRIVATE",
                    "departures": [{"external_id": "D1", "departure": (date.today()+timedelta(days=30+index)).isoformat(), "return_date": (date.today()+timedelta(days=30+index+days)).isoformat(), "availability": "available" if index == 0 else "on_request", "capacity": 2 if index == 0 else 0}],
                    "documents": "مدارک شناسایی معتبر", "installment_terms": "یک پیش‌پرداخت و ۱۲ قسط مساوی؛ شرایط نهایی پس از بررسی درخواست.",
                    **(selectable_package("domestic" if country == "ir" else "international", nights) if index in (10, 12) else {}),
                }))
        sections = [
            ("hero-all", "hero", "all", "تورهای داخلی و خارجی", {"eyebrow": "سفرهای دنیا، قسطی مال شما", "summary": "از چند روز آرامش در ایران تا کشف گوشه‌ای تازه از دنیا؛ سفر را انتخاب کن و هزینه‌اش را در ۱۲ ماه بپرداز."}),
            ("hero-domestic", "hero", "domestic", "ایران را جور دیگری ببین", {"summary": "از ساحل تا شهرهای پرخاطره؛ تورهای داخلی را با پرداخت ماهانه مقایسه کن."}),
            ("hero-international", "hero", "international", "دنیا به سفرت نزدیک‌تر است", {"summary": "یک مقصد تازه با اقامت، پرواز و برنامه‌ای که برای تو مناسب باشد."}),
            ("benefits", "benefits", "all", "از انتخاب تا شروع سفر", {"entries": [{"title": "مقصدت را انتخاب کن", "body": "زمان، اقامت و خدمات سفر را مقایسه کن."}, {"title": "برنامه پرداخت را ببین", "body": "یک پیش‌پرداخت و ۱۲ قسط مشخص."}, {"title": "با کارشناس هماهنگ کن", "body": "جزئیات و شرایط سفر را بررسی کن."}]}),
            ("faq", "faq", "all", "پیش از انتخاب تور", {"entries": [{"title": "قیمت تور چطور نمایش داده می‌شود؟", "body": "قیمت کل، پیش‌پرداخت و مبلغ هر یک از ۱۲ قسط را در کارت تور می‌بینی."}, {"title": "اگر تور دلخواهم را پیدا نکردم؟", "body": "برای بررسی مقصد و زمان پیشنهادی با کارشناس در ارتباط باش."}]}),
            ("contact", "cta", "all", "هنوز مقصدت را انتخاب نکرده‌ای؟", {"summary": "از زمان سفر و بودجه‌ات بگو؛ برای یک انتخاب مناسب همراهت هستیم.", "link": "/contact", "link_label": "مشاوره سفر"}),
        ]
        for order, (identifier, section, scope, title, details) in enumerate(sections):
            db.add(Catalog(id="content-"+identifier, kind="tour-content", title=title, status="published", sort_order=order,
                           details={"section": section, "scope": scope, **details}))
    if os.environ.get("TEST_COMBINED_TOURS") == "1":
        from services.admin.models import CatalogLink, Setting
        with SessionLocal.begin() as db:
            start = date.today() + timedelta(days=45)
            exchange=db.get(Setting,"exchange")
            if exchange: exchange.value={"EUR":100000,"updated_at":"2030-01-01T00:00:00Z"}
            else: db.add(Setting(key="exchange",value={"EUR":100000,"updated_at":"2030-01-01T00:00:00Z"}))
            db.add(Catalog(id="hotel-combined-second",kind="hotels",title="Lagoon Singapore",status="published",details={"scope":"international","country":"country-th","destination":"city-phuket","city":"پوکت","stars":5,"image":image_id("phuket"),"body":"اطلاعات اختصاصی هتل دوم پکیج","amenities":"استخر\nصبحانه"}))
            # Exercise both a two-image gallery and a coverflow with more than four images.
            first = db.get(Catalog, "hotel-antalya-standard")
            first.details = {**first.details, "gallery": [image_id(name) for name in ("istanbul", "kish", "phuket")]}
            second = db.get(Catalog, "hotel-combined-second")
            second.details = {**second.details, "gallery": [image_id("antalya")]}
            stays=[dict(hotel_id="hotel-antalya-standard",room="Standard",board="BB",location="LARA"),dict(hotel_id="hotel-combined-second",room="Deluxe",board="UALL",location="Beach")]
            db.add(Catalog(id="tour-combined",kind="tours",title="تور آزمایشی هتل‌های ترکیبی",status="published",details={"scope":"international","country":"country-tr","destination":"city-antalya","origin":"تهران","price_mode":"dated","nights":7,"duration":8,"transport":"flight","airline":"airline-test","deposit_percent":30,"monthly_interest_percent":6,"default_months":12,
                "itinerary":[{"title":"اقامت اول","stay_destination":"city-antalya","nights":3},{"title":"اقامت دوم","stay_destination":"city-phuket","nights":4}],"hotels":[s["hotel_id"] for s in stays],
                "departures":[{"external_id":"D1","departure":start.isoformat(),"return_date":(start+timedelta(days=7)).isoformat(),"availability":"on_request","capacity":0}],
                "dated_rates":[{"external_id":"combined-rate","departure_id":"D1",**stays[0],"stays":stays,"double":"850 EUR","single":"1000 EUR","child_bed":"400 EUR","child_no_bed":"200 EUR","infant":"500000 IRT","flight_adult":"10000000 IRT","flight_child":"8000000 IRT"}]}))
            db.flush()
            for stay in stays: db.add(CatalogLink(source_id="tour-combined",field="hotels",target_id=stay["hotel_id"]))
    import uvicorn
    try:
        uvicorn.run("services.admin.app:app", host="127.0.0.1", port=3151, log_level="warning")
    finally:
        engine.dispose()

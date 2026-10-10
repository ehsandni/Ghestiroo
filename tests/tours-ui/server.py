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
            Catalog(id="country-ir", kind="countries", title="ایران", status="published", details={"flag": "IR"}),
            Catalog(id="country-tr", kind="countries", title="ترکیه", status="published", details={"flag": "TR"}),
            Catalog(id="country-th", kind="countries", title="تایلند", status="published", details={"flag": "TH"}),
            Catalog(id="airline-test", kind="airlines", title="شرکت هواپیمایی نمونه", status="published", details={"transport": "flight"}),
        ])
        for slug, title, country in [("kish", "کیش", "ir"), ("istanbul", "استانبول", "tr"), ("antalya", "آنتالیا", "tr"), ("phuket", "پوکت", "th")]:
            db.add(Catalog(id="city-"+slug, kind="destinations", title=title, status="published", details={"country": "country-"+country}))
        for name, source in [("antalya", "home-tours/hotel-antalya.webp"), ("istanbul", "home-tours/hotel-istanbul.webp"), ("kish", "home-tours/hotel-kish.webp"), ("phuket", "concepts/destination-phuket.webp")]:
            shutil.copyfile(ROOT / "public" / source, UPLOADS / (name+".webp"))
            db.add(ManagedFile(id=image_id(name), name=name+".webp", path=name+".webp", mime="image/webp", size=(UPLOADS/(name+".webp")).stat().st_size, private=False))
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
                    "body": "این محتوای آزمایشی برای بررسی اتصال صفحه تورها به پنل مدیریت است.", "image": image_id(slug), "alt": "تصویر نمونهٔ مقصد",
                    "duration": days, "nights": nights, "hotel_stars": stars, "board": board, "transport": "flight", "airline": "airline-test",
                    "direct_flight": index % 2 == 0, "featured": index < 3, "services": "پرواز رفت و برگشت\nترانسفر فرودگاهی\nبیمه مسافرتی",
                    "price_mode": "installments", "installment_months": 12, "down_payment": down, "monthly_payment": monthly,
                    "price_basis": "هر نفر در اتاق دوتخته", "price_valid_until": (date.today()+timedelta(days=90)).isoformat(), "price_source": "TEST-ONLY-PRIVATE",
                    "departures": [{"external_id": "D1", "departure": (date.today()+timedelta(days=30+index)).isoformat(), "return_date": (date.today()+timedelta(days=30+index+days)).isoformat(), "availability": "available" if index == 0 else "on_request", "capacity": 2 if index == 0 else 0}],
                    "documents": "مدارک شناسایی معتبر", "installment_terms": "یک پیش‌پرداخت و ۱۲ قسط مساوی؛ شرایط نهایی پس از بررسی درخواست.",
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
    import uvicorn
    try:
        uvicorn.run("services.admin.app:app", host="127.0.0.1", port=3151, log_level="warning")
    finally:
        engine.dispose()

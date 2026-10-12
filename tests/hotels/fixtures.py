"""Only used by disposable hotel tests, never by the application catalog."""
from copy import deepcopy
from pathlib import Path
import shutil
import hashlib

def image_id(suffix): return hashlib.md5(("hotel-test-" + suffix).encode()).hexdigest()

USER_ID = "11111111-1111-4111-8111-111111111111"
BRIDGE = "hotel-test-only-bridge-secret-at-least-32-characters"

def room(identifier="double", price=3_000_000, **changes):
    return dict(external_id=identifier, room="اتاق دوتخته رو به باغ", board="اقامت با صبحانه", occupancy=2,
        rooms_available=4, starts="2030-01-01", ends="2030-12-31", nightly_price=price,
        currency="IRT", valid_until="2030-12-01", availability="available", bed="یک تخت دونفره",
        area=32, amenities="اینترنت · چای‌ساز · بالکن", conditions="پذیرش مهمان با مدرک شناسایی معتبر.",
        refund_rules="شرایط لغو آزمایشی؛ فقط برای بررسی رابط.") | changes

def seed(db):
    from services.admin.models import Catalog, CatalogField, ManagedFile, WebsiteUser
    from services.admin.storage import UPLOADS
    db.add(WebsiteUser(id=USER_ID, email="hotel@example.test", name="مسافر آزمایشی", phone="09123456789", password_hash="test-only"))
    db.add(Catalog(id="hotel-country-tr", kind="countries", title="ترکیه", status="published", details={"flag": "TR"}))
    db.add_all([
        CatalogField(kind="hotels", key="custom_view", label="نمای اتاق", field_type="select", options=[["", "انتخاب کنید…"], ["garden", "رو به باغ"]], active=True, public=True),
        CatalogField(kind="hotels", key="custom_private", label="PRIVATE-LABEL", field_type="text", active=True, public=False),
        CatalogField(kind="hotels", key="custom_disabled", label="PRIVATE-DISABLED", field_type="text", active=False, public=True),
    ])
    base = dict(scope="domestic", city="کیش", province="هرمزگان", address="بلوار ساحلی، نشانی آزمایشی", stars=5,
        summary="اقامت آرام در کنار ساحل با صبحانه", body="این هتل و تمام قیمت‌های آن فقط برای تست رابط هستند.",
        amenities="اینترنت\nاستخر\nرستوران\nپارکینگ\nپذیرش شبانه‌روزی", check_in="14:00", check_out="12:00",
        deposit_percent=30, monthly_interest_percent=6, price_source="PRIVATE-HOTEL-SOURCE", internal_note="PRIVATE-HOTEL-NOTE",
        custom_view="garden", custom_private="PRIVATE-VALUE", custom_disabled="PRIVATE-HIDDEN", rules="شرایط پذیرش آزمایشی", room_offers=[room(), room("suite", 4_600_000, room="سوئیت خانوادگی", occupancy=4, area=58, bed="یک تخت دونفره و دو تخت یک‌نفره"), room("closed", room="اتاق تکمیل ظرفیت", availability="sold_out", rooms_available=0)])
    root = Path(__file__).resolve().parents[2]
    for suffix in ("kish", "istanbul", "antalya"):
        filename = f"hotel-{suffix}.webp"
        source = root / "public/home-tours" / filename
        shutil.copyfile(source, UPLOADS / filename)
        db.add(ManagedFile(id=image_id(suffix), name=filename, path=filename, mime="image/webp", size=source.stat().st_size, private=False))
    for identifier, title, changes in [
        ("hotel-kish", "هتل ساحل آرام", dict(image=image_id("kish"), gallery=[image_id("antalya"), image_id("istanbul")])),
        ("hotel-shiraz", "هتل باغ شیراز", dict(city="شیراز", province="فارس", stars=4, image=image_id("antalya"))),
        ("hotel-istanbul", "هتل بسفر استانبول", dict(scope="international", city="استانبول", province="", country="hotel-country-tr", latin_title="Bosphorus Garden Hotel", image=image_id("istanbul"), local_charges="مالیات محلی طبق اعلام هتل جداست.", room_offers=[room(price=120, currency="USD"), room("suite", 160, room="سوئیت با منظره شهر", currency="EUR", occupancy=4)])),
        ("hotel-inquiry", "اقامتگاه سنتی", dict(city="یزد", province="یزد", stars=0, image="", room_offers=[room("inquiry", 0, room="اتاق سنتی", availability="on_request", rooms_available=0)])),
    ]:
        db.add(Catalog(id=identifier, kind="hotels", title=title, status="published", details=deepcopy(base) | changes))
    db.add(Catalog(id="hotel-hidden", kind="hotels", title="هتل پیش‌نویس", status="draft", details=deepcopy(base)))
    db.add(Catalog(kind="hotel-content", title="جایی برای آرام گرفتن؛ با پرداختی به انتخاب تو.", status="published", details={"placement": "intro", "summary": "پیش‌نمایش آزمایشی · تمام هتل‌ها و قیمت‌های این محیط نمونه هستند."}))

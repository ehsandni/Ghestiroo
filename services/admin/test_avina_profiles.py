import base64
import hashlib
import hmac
import io
import json
import time

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from . import avina_profiles, storage
from .catalog_fields import public_details
from .geo_catalog import AVINA_GALLERY, AVINA_IMAGE
from .hotel_routes import register_hotels
from .models import Catalog, CatalogField, CatalogLink, ManagedFile, Setting
from .public_media import published_image

KEY = "ghestiroo-synthetic-profile-signing-key"
COUNTRY = {
    "site": "ghestiroo", "kind": "countries", "id": "be961690-3904-44d0-b29c-1f46f3fcb9fa",
    "name": "ترکیه", "countryCode": "TR",
}
HOTEL = {
    "site": "ghestiroo", "kind": "hotel-profile", "identificationCode": "HTL-AYT-001",
    "name": "هتل نمونه", "cityName": "آنتالیا", "countryName": "ترکیه",
    "countryCode": "TR", "starRating": 4, "description": "شرح هتل", "englishName": "Sample Hotel",
    "facilityNames": "استخر | اسپا",
}
VISA = {
    "site": "ghestiroo", "kind": "visa-profile", "id": "be961690-3904-44d0-b29c-1f46f3fcb9fc",
    "code": "VSA-TR-001", "name": "ویزای نمونه", "englishName": "Sample Visa", "countryName": "ترکیه",
    "countryCode": "TR", "visaType": "Tourist Visa", "referenceValidityDays": 90,
    "referenceValidityMode": "DAYS", "description": "توضیحات ویزا", "requiredDocuments": ["گذرنامه", "عکس پرسنلی"],
    "displayOrder": 3, "active": True,
    "sourceMainImage": f"https://avinaofficial.ir/api/v1/master-data/hotel-images/{'a' * 64}.webp",
    "sourceGalleryImages": [f"https://avinaofficial.ir/api/v1/master-data/hotel-images/{'b' * 64}.webp"],
}


@pytest.fixture
def profiles(tmp_path, monkeypatch):
    uploads = tmp_path / "uploads"
    uploads.mkdir()
    monkeypatch.setattr(storage, "UPLOADS", uploads)
    monkeypatch.setenv("GHESTIROO_CATALOG_WEBHOOK_SECRET", KEY)
    engine = create_engine(f'sqlite:///{tmp_path / "profiles.db"}')
    for model in (Catalog, CatalogField, CatalogLink, ManagedFile, Setting):
        model.__table__.create(engine)
    app = FastAPI()
    app.include_router(avina_profiles.router)
    register_hotels(app)

    def transaction():
        with Session(engine) as db:
            try:
                yield db
                db.commit()
            except BaseException:
                db.rollback()
                for path in db.info.get("new_uploads", []):
                    path.unlink(missing_ok=True)
                raise

    app.dependency_overrides[avina_profiles.session] = transaction
    return TestClient(app), engine, uploads


def send(client, path, profile, *, key=KEY):
    body = json.dumps(profile).encode()
    stamp = str(int(time.time()))
    digest = hmac.new(key.encode(), stamp.encode() + b"." + body, hashlib.sha256).hexdigest()
    return client.post("/internal/avina/" + path, content=body, headers={
        "x-erp-timestamp": stamp, "x-erp-signature": digest,
    })


def png(color="red"):
    image = io.BytesIO()
    Image.new("RGB", (10, 10), color).save(image, "PNG")
    return image.getvalue()


def webp(color="red", size=(10, 10)):
    return webp_bytes(Image.new("RGB", size, color))


def webp_bytes(photo, **options):
    output = io.BytesIO()
    photo.save(output, "WEBP", **options)
    return base64.b64encode(output.getvalue()).decode()


def test_signed_withdrawal_blocks_dependents_and_preserves_archived_rows(profiles):
    client, engine, _ = profiles
    hotel_id = send(client, "hotel-profile", HOTEL).json()["slug"]
    country = {key: value for key, value in COUNTRY.items() if key != "countryCode"}
    country["action"] = "withdraw"
    assert send(client, "profile-withdrawal", country).status_code == 409
    hotel = {
        **country, "kind": "hotels", "name": HOTEL["name"],
        "identificationCode": HOTEL["identificationCode"], "action": "inspect",
    }
    assert send(client, "profile-withdrawal", hotel, key="wrong").status_code == 401
    assert send(client, "profile-withdrawal", hotel).json() == {"linked": True, "blocked": False}
    with Session(engine) as db:
        assert db.get(Catalog, hotel_id).status == "published"
    for _ in range(2):
        assert send(client, "profile-withdrawal", {**hotel, "action": "withdraw"}).json() == {
            "linked": True, "blocked": False,
        }
    with Session(engine) as db:
        assert db.get(Catalog, hotel_id).status == "archived"


def test_hotel_retry_preserves_native_prices_and_reuses_geography(profiles):
    client, engine, _ = profiles
    response = send(client, "hotel-profile", HOTEL)
    assert response.status_code == 200, response.text
    hotel_id = response.json()["slug"]
    with Session(engine) as db, db.begin():
        row = db.get(Catalog, hotel_id)
        row.price = 1234
        row.details = {**row.details, "deposit_percent": 33, "room": "Native room", "service": "BB"}
        db.flush()
        version = row.version
    city = {
        **COUNTRY, "kind": "cities", "id": "be961690-3904-44d0-b29c-1f46f3fcb9fb",
        "name": "آنتالیا", "countryName": "ترکیه",
    }
    assert send(client, "geography-profile", city).status_code == 200
    edited = {
        **HOTEL, "description": "توضیح تازه", "roomTypeNames": "اتاق آوینا",
        "mealServiceNames": "UALL",
    }
    response = send(client, "hotel-profile", edited)
    assert response.json() == {"slug": hotel_id, "identificationCode": HOTEL["identificationCode"],
                               "urlPath": f"/hotels/sample-hotel--{hotel_id}"}
    assert send(client, "hotel-profile", edited).json() == response.json()
    with Session(engine) as db:
        assert len(db.scalars(select(Catalog)).all()) == 3
        row = db.get(Catalog, hotel_id)
        assert row.version == version + 1
        assert row.price == 1234 and row.details["deposit_percent"] == 33
        assert row.details["room"] == "Native room" and row.details["service"] == "BB"
    public = client.get(f"/internal/hotels/{hotel_id}/profile").json()
    assert public["body"] == "توضیح تازه"
    assert public["country"] == "ترکیه" and public["city"] == "آنتالیا"
    assert {field["value"] for field in public["extra_fields"]} == {"اتاق آوینا", "UALL"}


def test_geography_rename_keeps_bound_record_and_legacy_external_id(profiles):
    client, engine, _ = profiles
    assert send(client, "hotel-profile", HOTEL).status_code == 200
    with Session(engine) as db, db.begin():
        db.scalar(select(Catalog).where(Catalog.kind == "destinations")).external_id = "legacy"
    city = {
        **COUNTRY, "kind": "cities", "countryName": "ترکیه", "name": "آنتالیا", "englishName": "Antalya",
    }
    first = send(client, "geography-profile", city)
    assert first.status_code == 200, first.text
    city_id = first.json()["slug"]
    assert first.json()["urlPath"] == f"/destinations/cities/antalya--{city_id}"
    assert send(client, "geography-profile", {**city, "name": "Antalya"}).json() == first.json()
    conflict = send(client, "geography-profile", {
        **city, "name": "Antalya", "id": "be961690-3904-44d0-b29c-1f46f3fcb9fb",
    })
    assert conflict.status_code == 409
    with Session(engine) as db:
        assert len(db.scalars(select(Catalog)).all()) == 3
        record = db.get(Catalog, first.json()["slug"])
        assert record.title == "Antalya"
        assert record.external_id == "legacy"


def test_geography_public_media_keeps_native_images_and_flag_on_sync(profiles):
    client, engine, _ = profiles
    country = {**COUNTRY, "flag": base64.b64encode(png("cyan")).decode()}
    result = send(client, "geography-profile", country)
    assert result.status_code == 200, result.text
    country_id = result.json()["slug"]
    with Session(engine) as db, db.begin():
        row = db.get(Catalog, country_id)
        flag_id = row.details["flag_image"]
        native = storage.save_file(db, "native.webp", png("magenta"), private=False)
        row.details = {**row.details, "image": native, "alt": "Native cover", "gallery": [native]}

    city = {**COUNTRY, "id": "be961690-3904-44d0-b29c-1f46f3fcb9fb", "kind": "cities",
            "countryName": COUNTRY["name"], "name": "آنتالیا", "mainImage": webp("yellow"),
            "galleryImages": [webp("black"), webp("green")]}
    city_response = send(client, "geography-profile", city)
    assert city_response.status_code == 200, city_response.text
    city_id = city_response.json()["slug"]

    profile = {**COUNTRY, "mainImage": webp("red"), "galleryImages": [webp("blue"), webp("blue")]}
    assert send(client, "geography-profile", profile).json() == result.json()
    assert send(client, "geography-profile", profile).json() == result.json()
    assert send(client, "geography-profile", COUNTRY).json() == result.json()
    with Session(engine) as db:
        row = db.get(Catalog, country_id)
        assert row.details["image"] == native and row.details["gallery"] == [native]
        assert row.details["alt"] == "Native cover"
        avina_cover = row.details[AVINA_IMAGE]
        avina_gallery, = row.details[AVINA_GALLERY]
        public = public_details(db, "countries", row.details)
        assert public["image"] == avina_cover and public["gallery"] == [avina_gallery, native]
        assert public["flag_image"] == flag_id and "alt" not in public
        assert AVINA_IMAGE not in public and AVINA_GALLERY not in public
        assert all(published_image(db, asset) for asset in (flag_id, native, avina_cover, avina_gallery))

        public_city = public_details(db, "destinations", db.get(Catalog, city_id).details)
        city_photos = [public_city["image"], *public_city["gallery"]]
        assert len(city_photos) == 3 and all(published_image(db, asset) for asset in city_photos)

    assert send(client, "geography-profile", {**COUNTRY, "mainImage": None, "galleryImages": []}).json() == result.json()
    with Session(engine) as db, db.begin():
        row = db.get(Catalog, country_id)
        public = public_details(db, "countries", row.details)
        assert public["image"] == native and public["alt"] == "Native cover" and public["gallery"] == [native]
        assert published_image(db, native) and published_image(db, flag_id)
        assert not published_image(db, avina_cover) and not published_image(db, avina_gallery)
        row.status = "archived"
    with Session(engine) as db:
        assert not any(published_image(db, asset) for asset in city_photos)


def test_geography_rejects_invalid_media_before_mutating_profile(profiles):
    client, engine, uploads = profiles
    animated = webp_bytes(Image.new("RGB", (10, 10), "red"), save_all=True,
                          append_images=[Image.new("RGB", (10, 10), "blue")], duration=100)
    for invalid in ("!!!!", "https://example.invalid/photo.webp", "data:image/webp;base64," + webp(),
                    base64.b64encode(png()).decode(), webp(size=(1281, 1)), webp(size=(1, 961)), animated):
        response = send(client, "geography-profile", {**COUNTRY, "mainImage": webp(), "galleryImages": [invalid]})
        assert response.status_code == 422, response.text
    assert send(client, "geography-profile", {**COUNTRY, "galleryImages": [webp()] * 7}).status_code == 422
    assert send(client, "geography-profile", {**COUNTRY, "mainImage": "A" * 500_001}).status_code == 422
    assert send(client, "geography-profile", {**COUNTRY, "mainImage": "A" * 4_100_001}).status_code == 413
    with Session(engine) as db:
        assert not db.scalars(select(Catalog)).all()
        assert not db.scalars(select(ManagedFile)).all()
    assert list(uploads.iterdir()) == []


def test_signed_geography_supports_large_gallery_without_expanding_other_profile_limits(profiles):
    client, _, _ = profiles
    sample = webp_bytes(Image.effect_noise((600, 600), 32), quality=80)
    assert 100_000 < len(sample) <= 500_000
    profile = {**COUNTRY, "mainImage": sample, "galleryImages": [sample] * 6}
    assert len(json.dumps(profile).encode()) > avina_profiles.MAX_BODY
    assert send(client, "geography-profile", profile, key="wrong").status_code == 401
    response = send(client, "geography-profile", profile)
    assert response.status_code == 200, response.text
    assert send(client, "hotel-profile", {**HOTEL, "description": sample * 6}).status_code == 413


def test_country_flags_and_photos_are_public_files_reused_on_retry(profiles, monkeypatch):
    client, engine, uploads = profiles
    raw = png()
    flag = {**COUNTRY, "flag": base64.b64encode(raw).decode()}
    first = send(client, "geography-profile", flag)
    assert first.status_code == 200, first.text
    assert send(client, "geography-profile", flag).json() == first.json()

    async def images(_):
        return raw, [raw]

    monkeypatch.setattr(avina_profiles, "hotel_images", images)
    hotel = send(client, "hotel-profile", HOTEL)
    assert hotel.status_code == 200, hotel.text
    with Session(engine) as db:
        country = db.get(Catalog, first.json()["slug"])
        image_id = country.details["flag_image"]
        row = db.get(Catalog, hotel.json()["slug"])
        assert row.details["image"] == image_id == row.details["gallery"][0]
        images = db.scalars(select(ManagedFile)).all()
        assert len(images) == 1 and images[0].private is False
        assert (uploads / images[0].path).read_bytes().startswith(b"RIFF")


def test_bad_input_never_publishes_partial_profile(profiles, monkeypatch):
    client, engine, uploads = profiles
    assert send(client, "hotel-profile", HOTEL, key="another-site").status_code == 401
    assert send(client, "hotel-profile", {**HOTEL, "site": "jahan-bastan"}).status_code == 422
    assert send(client, "hotel-profile", {**HOTEL, "sourceMainImage": "https://untrusted.invalid/photo.png"}).status_code == 422

    async def bad_image(_):
        return png(), [b"not a picture"]

    monkeypatch.setattr(avina_profiles, "hotel_images", bad_image)
    assert send(client, "hotel-profile", HOTEL).status_code == 400
    with Session(engine) as db:
        assert not db.scalars(select(Catalog)).all()
        assert not db.scalars(select(ManagedFile)).all()
    assert list(uploads.iterdir()) == []


def test_jahan_public_media_path_allows_only_numeric_asset(profiles, monkeypatch):
    client, _, _ = profiles
    original = httpx.AsyncClient
    requested = []

    def respond(request):
        requested.append(str(request.url))
        return httpx.Response(200, content=png())

    monkeypatch.setattr(avina_profiles.httpx, "AsyncClient", lambda **options:
                        original(**options, transport=httpx.MockTransport(respond)))
    origin = "https://jahanbastan.ir"
    blocked = {**HOTEL, "sourceMainImage": origin + "/backend-gateway/admin"}
    assert send(client, "hotel-profile", blocked).status_code == 422
    asset = origin + "/backend-gateway/media/42"
    assert send(client, "hotel-profile", {**HOTEL, "sourceMainImage": asset}).status_code == 200
    assert requested == [asset]


def test_visa_receipt_and_country_relation_stay_current_without_resetting_price(profiles, monkeypatch):
    client, engine, _ = profiles
    original = httpx.AsyncClient

    def respond(request):
        assert request.url.host == "avinaofficial.ir"
        return httpx.Response(200, content=png("red" if str(request.url) == VISA["sourceMainImage"] else "blue"))

    monkeypatch.setattr(avina_profiles.httpx, "AsyncClient", lambda **options:
                        original(**options, transport=httpx.MockTransport(respond)))
    first = send(client, "visa-profile", VISA)
    assert first.status_code == 200, first.text
    withdrawal = {key: VISA[key] for key in ("site", "id", "name")}
    for action, linked in (("inspect", True), ("withdraw", True), ("withdraw", False)):
        result = send(client, "profile-withdrawal", {**withdrawal, "kind": "visa-services", "action": action})
        assert result.json() == {"linked": linked, "blocked": False}
    visa_id = first.json()["slug"]
    with Session(engine) as db:
        assert db.get(Catalog, visa_id).status == "archived"
    assert send(client, "visa-profile", VISA).json() == first.json()
    assert first.json() == {"slug": visa_id, "code": VISA["code"], "urlPath": f"/visas/sample-visa--{visa_id}"}
    assert send(client, "visa-profile", VISA).json() == first.json()

    with Session(engine) as db, db.begin():
        row = db.get(Catalog, visa_id)
        assert row.status == "published" and row.sort_order == 3 and row.price == 0
        assert row.details["documents"] == "گذرنامه\nعکس پرسنلی"
        assert row.details["english_name"] == "Sample Visa" and row.details["visa_type"] == "tourist"
        assert row.details["reference_validity_days"] == 90
        country_id = row.details["country"]
        assert db.get(CatalogLink, (visa_id, "country", country_id)) is not None
        image_ids = [row.details["image"], *row.details["gallery"]]
        assert len(set(image_ids)) == 2
        assert all(published_image(db, asset) for asset in image_ids)
        assert len(db.scalars(select(ManagedFile)).all()) == 2
        row.price = 2_000_000
        row.details = {**row.details, "processing": "سه روز کاری"}

    conflict = {**VISA, "countryCode": "AE", "sourceMainImage": None, "sourceGalleryImages": []}
    assert send(client, "visa-profile", conflict).status_code == 409
    updated = {**conflict, "code": "VSA-TR-002", "name": "عنوان جدید",
               "active": False, "referenceValidityMode": "PASSPORT_EXPIRY", "referenceValidityDays": None,
               "sourceMainImage": "https://untrusted.invalid/unavailable.webp"}
    response = send(client, "visa-profile", updated)
    assert response.status_code == 200, response.text
    assert response.json() == {**first.json(), "code": updated["code"]}
    with Session(engine) as db:
        row = db.get(Catalog, visa_id)
        assert row.title == "عنوان جدید" and row.status == "archived"
        assert row.price == 2_000_000 and row.details["processing"] == "سه روز کاری"
        assert row.details["reference_validity_mode"] == "PASSPORT_EXPIRY"
        assert [row.details["image"], *row.details["gallery"]] == image_ids
        assert not any(published_image(db, asset) for asset in image_ids)
        assert len(db.scalars(select(Catalog).where(Catalog.kind == "visas")).all()) == 1
        assert row.details["country"] == country_id
        assert db.get(Catalog, country_id).details["flag"] == "TR"
        assert [link.target_id for link in db.scalars(select(CatalogLink))] == [country_id]


def test_visa_rejects_invalid_signature_gallery_and_image_origin(profiles):
    client, engine, _ = profiles
    assert send(client, "visa-profile", VISA, key="another-site").status_code == 401
    assert send(client, "visa-profile", {**VISA, "sourceGalleryImages": ["/photo.webp"] * 7}).status_code == 422
    assert send(client, "visa-profile", {**VISA, "sourceMainImage": "https://untrusted.invalid/photo.webp",
                                         "sourceGalleryImages": []}).status_code == 422
    with Session(engine) as db:
        assert not db.scalars(select(Catalog)).all()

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
from .hotel_routes import register_hotels
from .models import Catalog, CatalogField, ManagedFile

KEY = "ghestiroo-synthetic-profile-signing-key"
COUNTRY = {
    "site": "ghestiroo", "kind": "countries", "id": "be961690-3904-44d0-b29c-1f46f3fcb9fa",
    "name": "ترکیه", "countryCode": "TR",
}
HOTEL = {
    "site": "ghestiroo", "kind": "hotel-profile", "identificationCode": "HTL-AYT-001",
    "name": "هتل نمونه", "cityName": "آنتالیا", "countryName": "ترکیه",
    "countryCode": "TR", "starRating": 4, "description": "شرح هتل",
    "facilityNames": "استخر | اسپا",
}


@pytest.fixture
def profiles(tmp_path, monkeypatch):
    uploads = tmp_path / "uploads"
    uploads.mkdir()
    monkeypatch.setattr(storage, "UPLOADS", uploads)
    monkeypatch.setenv("GHESTIROO_CATALOG_WEBHOOK_SECRET", KEY)
    engine = create_engine(f'sqlite:///{tmp_path / "profiles.db"}')
    for model in (Catalog, CatalogField, ManagedFile):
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


def png():
    image = io.BytesIO()
    Image.new("RGB", (10, 10), "red").save(image, "PNG")
    return image.getvalue()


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
    assert response.json() == {"slug": hotel_id, "identificationCode": HOTEL["identificationCode"]}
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
        **COUNTRY, "kind": "cities", "countryName": "ترکیه", "name": "آنتالیا",
    }
    first = send(client, "geography-profile", city)
    assert first.status_code == 200, first.text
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

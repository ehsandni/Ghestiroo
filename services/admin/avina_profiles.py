"""Publish signed Avina profiles into the native catalog."""

import asyncio
import base64
import hashlib
import io
import os
import re
import warnings
from typing import Annotated, Literal
from urllib.parse import urljoin, urlsplit
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from PIL import Image
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from .avina_catalog import signed_body
from .avina_tours import country_key, media_url, normalize
from .db import session
from .geo_catalog import AVINA_GALLERY, AVINA_IMAGE, assign_priority, lock_editor
from .models import Catalog, CatalogLink, ManagedFile
from .readable_record_path import record_path
from .storage import LIMIT, save_file

router = APIRouter(prefix="/internal/avina")
MAX_BODY = 600_000
MAX_GEO_PHOTO = 500_000
MAX_GEOGRAPHY_BODY = 4_100_000
PHOTO_HOSTS = {"avinaofficial.ir", "niyayeshseir.com", "niyayeshseir.ir"}
JAHAN_MEDIA = re.compile(r"/backend-gateway/media/[1-9][0-9]{0,19}")


class Profile(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    site: Literal["ghestiroo"]
    name: str = Field(min_length=1, max_length=180)
    countryCode: str | None = Field(default=None, pattern=r"^[A-Z]{2}$")


class Geography(Profile):
    kind: Literal["countries", "cities"]
    id: str = Field(pattern=r"^[A-Fa-f0-9]{8}(?:-[A-Fa-f0-9]{4}){3}-[A-Fa-f0-9]{12}$")
    countryName: str | None = Field(default=None, max_length=100)
    englishName: str | None = Field(default=None, max_length=180)
    flag: str | None = Field(default=None, max_length=500_000)
    mainImage: str | None = Field(default=None, min_length=1, max_length=MAX_GEO_PHOTO)
    galleryImages: list[Annotated[str, Field(min_length=1, max_length=MAX_GEO_PHOTO)]] = Field(default_factory=list, max_length=6)


class Hotel(Profile):
    kind: Literal["hotel-profile"]
    identificationCode: str = Field(min_length=1, max_length=64)
    cityName: str = Field(min_length=1, max_length=180)
    countryName: str = Field(min_length=1, max_length=180)
    starRating: int = Field(ge=1, le=5)
    address: str | None = Field(default=None, max_length=300)
    regionName: str | None = Field(default=None, max_length=120)
    facilityNames: str | None = Field(default=None, max_length=10000)
    mealServiceNames: str | None = Field(default=None, max_length=10000)
    roomTypeNames: str | None = Field(default=None, max_length=10000)
    englishName: str | None = Field(default=None, max_length=180)
    chainName: str | None = Field(default=None, max_length=180)
    checkInTime: str | None = Field(default=None, max_length=40)
    checkOutTime: str | None = Field(default=None, max_length=40)
    website: str | None = Field(default=None, max_length=2000)
    description: str | None = Field(default=None, max_length=20000)
    hotelRules: str | None = Field(default=None, max_length=10000)
    sourceRefundRules: str | None = Field(default=None, max_length=10000)
    sourceMainImage: str | None = Field(default=None, max_length=2000)
    sourceGalleryImages: str | None = Field(default=None, max_length=16000)


class Visa(Profile):
    kind: Literal["visa-profile"]
    id: UUID
    code: str = Field(min_length=1, max_length=64)
    englishName: str | None = Field(max_length=180)
    countryName: str = Field(min_length=1, max_length=180)
    visaType: str = Field(min_length=1, max_length=120)
    referenceValidityDays: int | None = Field(ge=0, le=2_147_483_647)
    referenceValidityMode: Literal["DAYS", "PASSPORT_EXPIRY"]
    description: str | None = Field(max_length=20000)
    requiredDocuments: list[Annotated[str, Field(min_length=1, max_length=500)]] = Field(max_length=100)
    displayOrder: int = Field(ge=0, le=2_147_483_647)
    active: bool
    sourceMainImage: str | None = Field(max_length=2000)
    sourceGalleryImages: list[Annotated[str, Field(min_length=1, max_length=2000)]] = Field(max_length=6)


class ProfileWithdrawal(Profile):
    kind: Literal["hotels", "countries", "cities", "visa-services"]
    action: Literal["inspect", "withdraw"]
    id: str = Field(pattern=r"^[A-Fa-f0-9]{8}(?:-[A-Fa-f0-9]{4}){3}-[A-Fa-f0-9]{12}$")
    countryName: str | None = Field(default=None, max_length=180)
    identificationCode: str | None = Field(default=None, max_length=64)


async def parse(request, model, *, limit=MAX_BODY):
    body = await signed_body(request, limit)
    try:
        return model.model_validate_json(body)
    except ValidationError as exc:
        raise HTTPException(422, "اطلاعات پروفایل معتبر نیست.") from exc


async def download(client, source):
    try:
        url = urljoin("https://avinaofficial.ir", source)
        parts = urlsplit(url)
        extra_hosts = {host.strip().lower() for host in
                       os.getenv("GHESTIROO_AVINA_HOTEL_IMAGE_HOSTS", "").split(",") if host.strip()}
        jahan_photo = (parts.netloc == "jahanbastan.ir" and JAHAN_MEDIA.fullmatch(parts.path)
                       and not parts.query and not parts.fragment)
        if parts.scheme != "https" or (
            parts.netloc.lower() not in PHOTO_HOSTS | extra_hosts
            and not jahan_photo and not media_url(url)
        ):
            raise ValueError("Unapproved image origin")
        async with client.stream("GET", url) as response:
            response.raise_for_status()
            body = bytearray()
            async for chunk in response.aiter_bytes():
                if len(body) + len(chunk) > LIMIT:
                    raise HTTPException(413, "حجم تصویر بیش از حد مجاز است.")
                body.extend(chunk)
            return bytes(body)
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(422, "دریافت تصویر از منبع مجاز انجام نشد.") from exc


async def hotel_images(profile):
    gallery = list(dict.fromkeys(
        source.strip() for source in (profile.sourceGalleryImages or "").split("|")
        if source.strip()
    ))
    if len(gallery) > 6:
        raise HTTPException(422, "گالری هتل حداکثر شش تصویر می‌پذیرد.")
    return await profile_images(profile.sourceMainImage, gallery)


async def profile_images(main, gallery):
    urls = list(dict.fromkeys(filter(None, [main, *gallery])))
    if not urls:
        return None, []
    try:
        async with httpx.AsyncClient(timeout=10, follow_redirects=False, trust_env=False) as client:
            async with asyncio.timeout(35):
                images = await asyncio.gather(
                    *(download(client, url) for url in urls), return_exceptions=True
                )
    except TimeoutError as exc:
        raise HTTPException(504, "دریافت تصاویر به پایان نرسید.") from exc
    for image in images:
        if isinstance(image, BaseException):
            raise image
    by_url = dict(zip(urls, images, strict=True))
    return by_url.get(main), [by_url[url] for url in gallery]


def persistent_image(db, name, raw):
    file_id = hashlib.sha256(b"avina-profile-image\0" + raw).hexdigest()[:32]
    record = db.get(ManagedFile, file_id)
    if record is not None:
        if record.private:
            raise HTTPException(409, "شناسه تصویر با فایل دیگری تداخل دارد.")
        return record.id
    return save_file(db, f"{name}.webp", raw, private=False, file_id=file_id)


def geography_photo(value):
    try:
        raw = base64.b64decode(value, validate=True)
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(raw), formats=("WEBP",)) as photo:
                if photo.is_animated or not (1 <= photo.width <= 1280 and 1 <= photo.height <= 960):
                    raise ValueError("Invalid geography image geometry")
        return raw
    except (OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise HTTPException(422, "برای مقصد یک تصویر ثابت WebP معتبر ارسال کنید.") from exc


def one_match(rows, message):
    if len(rows) > 1:
        raise HTTPException(409, message)
    return rows[0] if rows else None


def publish_country(db, name, code, external_id=None, flag=None):
    countries = db.scalars(select(Catalog).where(Catalog.kind == "countries")).all()
    row = one_match([
        row for row in countries if (external_id and external_id in {
            row.external_id, row.details.get("avina_geography_id")
        })
        or country_key(row.title) == country_key(name)
        or (code and row.details.get("flag") == code)
    ], "نام یا کد کشور با چند رکورد تداخل دارد.")
    if row:
        db.refresh(row, with_for_update=True)
    if row and code and code != row.details.get("flag"):
        raise HTTPException(409, "کد کشور با رکورد موجود تداخل دارد.")
    if not row:
        if not code:
            raise HTTPException(422, "برای کشور جدید کد دوحرفی کشور الزامی است.")
        values = {}
        details = {"flag": code}
        assign_priority(db, "countries", details, values, {}, None)
        row = Catalog(kind="countries", title=name, external_id=external_id,
                      sort_order=values["sort_order"], details=details)
        db.add(row)
    if external_id:
        bind_geography(row, external_id, name)
    if flag:
        row.details = {**row.details, "flag_image": persistent_image(db, name, flag)}
    row.status = "published"
    db.flush()
    return row


def publish_city(db, country, name, external_id=None):
    cities = db.scalars(select(Catalog).where(Catalog.kind == "destinations")).all()
    row = one_match([
        row for row in cities if (external_id and external_id in {
            row.external_id, row.details.get("avina_geography_id")
        })
        or (row.details.get("country") == country.id and normalize(row.title) == normalize(name))
    ], "شهر با چند مقصد تداخل دارد.")
    if row:
        db.refresh(row, with_for_update=True)
    if row and row.details.get("country") != country.id:
        raise HTTPException(409, "شهر به کشور دیگری متصل است.")
    if not row:
        details = {"country": country.id}
        values = {}
        assign_priority(db, "destinations", details, values, {}, None)
        row = Catalog(kind="destinations", title=name, external_id=external_id,
                      sort_order=values["sort_order"], details=details)
        db.add(row)
    if external_id:
        bind_geography(row, external_id, name)
    row.status = "published"
    db.flush()
    return row


def bind_geography(row, external_id, name):
    current = row.details.get("avina_geography_id")
    if current and current != external_id:
        raise HTTPException(409, "رکورد جغرافیایی به شناسهٔ دیگری در آوینا متصل است.")
    row.details = {**row.details, "avina_geography_id": external_id}
    row.title = name


def store_geography(db, profile, flag):
    main = geography_photo(profile.mainImage) if profile.mainImage else None
    gallery = [geography_photo(value) for value in profile.galleryImages]
    lock_editor(db, None)
    external_id = "avina-" + profile.id.lower()
    if profile.kind == "countries":
        row = publish_country(db, profile.name, profile.countryCode, external_id, flag)
    else:
        if not profile.countryName:
            raise HTTPException(422, "کشور شهر الزامی است.")
        country = publish_country(db, profile.countryName, profile.countryCode)
        row = publish_city(db, country, profile.name, external_id)
    details = dict(row.details)
    if profile.englishName:
        details["english_name"] = profile.englishName
    if "mainImage" in profile.model_fields_set:
        if main is None:
            details.pop(AVINA_IMAGE, None)
        else:
            details[AVINA_IMAGE] = persistent_image(db, row.title, main)
    if "galleryImages" in profile.model_fields_set:
        details[AVINA_GALLERY] = list(dict.fromkeys(persistent_image(db, row.title, raw) for raw in gallery))
    row.details = details
    return {"slug": row.id, "urlPath": record_path(f"destinations/{profile.kind}", row.id, row.title, row.details.get("english_name"))}


def store_hotel(db, profile, main, gallery):
    lock_editor(db, None)
    country = publish_country(db, profile.countryName, profile.countryCode)
    city = publish_city(db, country, profile.cityName)
    code = profile.identificationCode
    matches = db.scalars(
        select(Catalog).where(Catalog.kind == "hotels", or_(
            func.lower(Catalog.external_id) == code.lower(),
            func.lower(Catalog.details["identification_code"].as_string()) == code.lower(),
            func.lower(Catalog.details["hotel_code"].as_string()) == code.lower(),
        )).with_for_update()
    ).all()
    row = one_match(matches, "کد شناسایی هتل با چند رکورد تداخل دارد.")
    if not row:
        row = Catalog(kind="hotels", external_id=code, details={})
    fields = {
        "address": profile.address, "district": profile.regionName,
        "amenities": profile.facilityNames, "avina_meal_services": profile.mealServiceNames,
        "avina_room_types": profile.roomTypeNames, "latin_title": profile.englishName,
        "chain_name": profile.chainName, "website": profile.website,
        "check_in": profile.checkInTime, "check_out": profile.checkOutTime,
        "body": profile.description, "rules": profile.hotelRules,
        "refund_rules": profile.sourceRefundRules,
    }
    details = {
        **row.details, "identification_code": code, "country": country.id,
        "destination": city.id, "city": city.title, "stars": profile.starRating,
        "scope": "domestic" if country.details["flag"] == "IR" else "international",
        **{key: value for key, value in fields.items() if value},
    }
    if profile.description:
        details["summary"] = profile.description[:300]
    if profile.facilityNames:
        details["amenities"] = profile.facilityNames.replace("|", "\n")
    if main:
        details["image"] = persistent_image(db, profile.name, main)
        details["alt"] = profile.name
    if gallery:
        details["gallery"] = list(dict.fromkeys(persistent_image(db, profile.name, raw) for raw in gallery))
    row.title = profile.name
    row.status = "published"
    row.details = details
    db.add(row)
    db.flush()
    return {"slug": row.id, "identificationCode": code,
            "urlPath": record_path("hotels", row.id, row.title, details.get("latin_title"))}


def store_visa(db, profile, main, gallery):
    lock_editor(db, None)
    external_id = f"avina-visa-{profile.id}"
    row = db.scalar(select(Catalog).where(
        Catalog.kind == "visas", Catalog.external_id == external_id,
    ).with_for_update())
    if row is None:
        row = Catalog(kind="visas", external_id=external_id, details={})

    visa_type = normalize(profile.visaType).removeprefix("ویزای").removesuffix("visa")
    visa_category = {"tourist": "tourist", "توریستی": "tourist", "گردشگری": "tourist",
                     "business": "business", "تجاری": "business"}.get(visa_type, "other")
    row.title = profile.name
    row.status = "published" if profile.active else "archived"
    row.sort_order = profile.displayOrder
    details = {
        **row.details,
        "code": profile.code,
        "english_name": profile.englishName or "",
        "visa_type": visa_category,
        "visa_type_label": profile.visaType,
        "reference_validity_days": profile.referenceValidityDays,
        "reference_validity_mode": profile.referenceValidityMode,
        "body": profile.description or "",
        "documents": "\n".join(profile.requiredDocuments),
    }
    country = publish_country(db, profile.countryName, profile.countryCode) if profile.active else None
    if country is not None:
        details.update({
            "country": country.id,
            "image": persistent_image(db, profile.name, main) if main else "",
            "alt": profile.name if main else "",
            "gallery": list(dict.fromkeys(persistent_image(db, profile.name, raw) for raw in gallery)),
        })
    row.details = details
    db.add(row)
    db.flush()
    if country is not None:
        db.execute(delete(CatalogLink).where(CatalogLink.source_id == row.id, CatalogLink.field == "country",
                                            CatalogLink.target_id != country.id))
        if db.get(CatalogLink, (row.id, "country", country.id)) is None:
            db.add(CatalogLink(source_id=row.id, field="country", target_id=country.id))
    return {"slug": row.id, "code": profile.code,
            "urlPath": record_path("visas", row.id, row.title, details.get("english_name"))}


@router.post("/geography-profile")
async def geography(request: Request, db: Session = Depends(session, scope="function")):
    profile = await parse(request, Geography, limit=MAX_GEOGRAPHY_BODY)
    flag = None
    if profile.flag:
        if profile.kind != "countries":
            raise HTTPException(422, "پرچم فقط برای کشور قابل ثبت است.")
        try:
            flag = base64.b64decode(profile.flag, validate=True)
        except ValueError as exc:
            raise HTTPException(422, "تصویر پرچم معتبر نیست.") from exc
    return await run_in_threadpool(store_geography, db, profile, flag)


@router.post("/hotel-profile")
async def hotel(request: Request, db: Session = Depends(session, scope="function")):
    profile = await parse(request, Hotel)
    main, gallery = await hotel_images(profile)
    return await run_in_threadpool(store_hotel, db, profile, main, gallery)


@router.post("/visa-profile")
async def visa(request: Request, db: Session = Depends(session, scope="function")):
    profile = await parse(request, Visa)
    main, gallery = None, []
    if profile.active:
        main, gallery = await profile_images(profile.sourceMainImage, profile.sourceGalleryImages)
    return await run_in_threadpool(store_visa, db, profile, main, gallery)


def remove_publication(db, profile):
    if profile.action == "withdraw":
        lock_editor(db, None)
    if profile.kind == "visa-services":
        row = db.scalar(select(Catalog).where(
            Catalog.kind == "visas", Catalog.external_id == f"avina-visa-{profile.id}",
        ))
        linked = row is not None and row.status == "published"
        if linked and profile.action == "withdraw":
            row.status = "archived"
            db.flush()
        return {"linked": linked, "blocked": False}
    rows = db.scalars(select(Catalog).where(
        Catalog.kind.in_(("hotels", "countries", "destinations", "tours"))
    )).all()
    external_id = "avina-" + profile.id.lower()
    if profile.kind == "hotels":
        row = one_match([
            row for row in rows if row.kind == "hotels" and profile.identificationCode
            and normalize(profile.identificationCode) in {
                normalize(row.details.get("identification_code")),
                normalize(row.details.get("hotel_code")),
                normalize(row.external_id),
            }
        ], "تطبیق هتل در قسطی‌رو یکتا نیست.")
        dependencies = []
    elif profile.kind == "countries":
        row = one_match([
            row for row in rows if row.kind == "countries" and (
                external_id in {row.details.get("avina_geography_id"), row.external_id}
                or country_key(row.title) == country_key(profile.name)
            )
        ], "تطبیق کشور در قسطی‌رو یکتا نیست.")
        dependencies = ["country"]
    else:
        country_ids = {
            row.id for row in rows if row.kind == "countries" and profile.countryName
            and country_key(row.title) == country_key(profile.countryName)
        }
        row = one_match([
            row for row in rows if row.kind == "destinations" and (
                external_id in {row.details.get("avina_geography_id"), row.external_id}
                or (row.details.get("country") in country_ids
                    and normalize(row.title) == normalize(profile.name))
            )
        ], "تطبیق شهر در قسطی‌رو یکتا نیست.")
        dependencies = ["destination"]
    if row is None or row.status not in {"published", "archived"}:
        return {"linked": False, "blocked": False}
    blocked = any(
        item.status == "published" and item.details.get(key) == row.id
        for item in rows for key in dependencies
    )
    if profile.kind == "hotels":
        blocked = any(
            item.kind == "tours" and item.status == "published"
            and row.id in (item.details.get("hotels") or [])
            for item in rows
        )
    if profile.action == "withdraw" and blocked:
        raise HTTPException(409, "محتوای منتشرشده به این مقصد وابسته است.")
    if profile.action == "withdraw":
        row.status = "archived"
        db.flush()
    return {"linked": True, "blocked": blocked}


@router.post("/profile-withdrawal")
async def profile_withdrawal(request: Request, db: Session = Depends(session, scope="function")):
    profile = await parse(request, ProfileWithdrawal)
    return await run_in_threadpool(remove_publication, db, profile)

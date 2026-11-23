"""Publish signed Avina hotel and geography profiles into the native catalog."""

import asyncio
import base64
import hashlib
import os
import re
from typing import Literal
from urllib.parse import urljoin, urlsplit

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from .avina_catalog import signed_body
from .avina_tours import country_key, media_url, normalize
from .db import session
from .geo_catalog import assign_priority, lock_editor
from .models import Catalog, ManagedFile
from .storage import LIMIT, save_file

router = APIRouter(prefix="/internal/avina")
MAX_BODY = 600_000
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
    flag: str | None = Field(default=None, max_length=500_000)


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


async def parse(request, model):
    body = await signed_body(request, MAX_BODY)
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
                    raise HTTPException(413, "حجم تصویر هتل بیش از حد مجاز است.")
                body.extend(chunk)
            return bytes(body)
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(422, "دریافت تصویر هتل از منبع مجاز انجام نشد.") from exc


async def hotel_images(profile):
    gallery = list(dict.fromkeys(
        source.strip() for source in (profile.sourceGalleryImages or "").split("|")
        if source.strip()
    ))
    if len(gallery) > 6:
        raise HTTPException(422, "گالری هتل حداکثر شش تصویر می‌پذیرد.")
    urls = list(dict.fromkeys(filter(None, [profile.sourceMainImage, *gallery])))
    if not urls:
        return None, []
    try:
        async with httpx.AsyncClient(timeout=10, follow_redirects=False, trust_env=False) as client:
            async with asyncio.timeout(35):
                images = await asyncio.gather(
                    *(download(client, url) for url in urls), return_exceptions=True
                )
    except TimeoutError as exc:
        raise HTTPException(504, "دریافت تصاویر هتل به پایان نرسید.") from exc
    for image in images:
        if isinstance(image, BaseException):
            raise image
    by_url = dict(zip(urls, images, strict=True))
    return by_url.get(profile.sourceMainImage), [by_url[url] for url in gallery]


def persistent_image(db, name, raw):
    file_id = hashlib.sha256(b"avina-profile-image\0" + raw).hexdigest()[:32]
    record = db.get(ManagedFile, file_id)
    if record is not None:
        if record.private:
            raise HTTPException(409, "شناسه تصویر با فایل دیگری تداخل دارد.")
        return record.id
    return save_file(db, f"{name}.webp", raw, private=False, file_id=file_id)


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
    lock_editor(db, None)
    external_id = "avina-" + profile.id.lower()
    if profile.kind == "countries":
        return publish_country(db, profile.name, profile.countryCode, external_id, flag).id
    if not profile.countryName:
        raise HTTPException(422, "کشور شهر الزامی است.")
    country = publish_country(db, profile.countryName, profile.countryCode)
    return publish_city(db, country, profile.name, external_id).id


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
    return row.id


@router.post("/geography-profile")
async def geography(request: Request, db: Session = Depends(session, scope="function")):
    profile = await parse(request, Geography)
    flag = None
    if profile.flag:
        if profile.kind != "countries":
            raise HTTPException(422, "پرچم فقط برای کشور قابل ثبت است.")
        try:
            flag = base64.b64decode(profile.flag, validate=True)
        except ValueError as exc:
            raise HTTPException(422, "تصویر پرچم معتبر نیست.") from exc
    slug = await run_in_threadpool(store_geography, db, profile, flag)
    return {"slug": slug}


@router.post("/hotel-profile")
async def hotel(request: Request, db: Session = Depends(session, scope="function")):
    profile = await parse(request, Hotel)
    main, gallery = await hotel_images(profile)
    slug = await run_in_threadpool(store_hotel, db, profile, main, gallery)
    return {"slug": slug, "identificationCode": profile.identificationCode}

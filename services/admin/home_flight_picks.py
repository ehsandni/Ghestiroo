"""Editorial origin/destination groups; fares always come from published tickets."""
import json
import re
from uuid import uuid4
from fastapi import Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy import select, text
from .db import session
from .models import Catalog, ManagedFile, Setting, now
from .security import form_data
from .storage import save_upload
from .finance import audit

KEY = "home-flight-picks"


def settings(db):
    row = db.get(Setting, KEY)
    value = row.value if row and isinstance(row.value, dict) else {}
    return dict(version=value.get("version", 0), groups=value.get("groups", []))


def normalize(value):
    return re.sub(r"[\s\u200c\u200d]+", "", value.replace("ي", "ی").replace("ك", "ک")).casefold()


def clean_string(value, limit, label):
    if not isinstance(value, str) or len(value.strip()) > limit:
        raise HTTPException(400, f"{label} معتبر نیست.")
    return value.strip()


def validate(payload):
    if not isinstance(payload, dict) or set(payload) != {"groups"} or not isinstance(payload["groups"], list) or len(payload["groups"]) > 50:
        raise HTTPException(400, "حداکثر ۵۰ باکس مبدأ می‌توانید تعریف کنید.")
    groups, identities, priorities, origins = [], set(), set(), set()
    for item in payload["groups"]:
        if not isinstance(item, dict) or set(item) - {"id", "origin", "scope", "priority", "image", "code", "subtitle", "footer", "routes", "enabled"}:
            raise HTTPException(400, "ساختار باکس پرواز معتبر نیست.")
        identifier = item.get("id") or uuid4().hex
        if not isinstance(identifier, str) or not re.fullmatch(r"[a-f0-9]{32}", identifier) or identifier in identities:
            raise HTTPException(400, "شناسهٔ باکس تکراری یا نامعتبر است.")
        identities.add(identifier)
        origin = clean_string(item.get("origin"), 120, "مبدأ")
        scope, priority = item.get("scope"), item.get("priority")
        if not origin or scope not in {"domestic", "international"} or type(priority) is not int or not 1 <= priority <= 9999:
            raise HTTPException(400, "مبدأ، محدوده و اولویت هر باکس را کامل کنید.")
        if (scope, priority) in priorities or (scope, normalize(origin)) in origins:
            raise HTTPException(400, "مبدأ یا اولویت باکس‌ها در یک محدوده نباید تکراری باشد.")
        priorities.add((scope, priority)); origins.add((scope, normalize(origin)))
        if type(item.get("enabled", True)) is not bool:
            raise HTTPException(400, "وضعیت باکس معتبر نیست.")
        image = clean_string(item.get("image", ""), 32, "تصویر")
        if image and not re.fullmatch(r"[a-f0-9]{32}", image):
            raise HTTPException(400, "تصویر را از کتابخانه انتخاب کنید یا بارگذاری کنید.")
        code = clean_string(item.get("code", ""), 4, "کد فرودگاه").upper()
        if code and not re.fullmatch(r"[A-Z]{3,4}", code):
            raise HTTPException(400, "کد فرودگاه باید ۳ یا ۴ حرف لاتین باشد.")
        routes = item.get("routes")
        if not isinstance(routes, list) or not 1 <= len(routes) <= 4:
            raise HTTPException(400, "برای هر مبدأ بین ۱ تا ۴ مقصد انتخاب کنید.")
        cleaned, destinations, positions = [], set(), set()
        for route in routes:
            if not isinstance(route, dict) or set(route) != {"destination", "priority", "currency"}:
                raise HTTPException(400, "ساختار مقصد منتخب معتبر نیست.")
            destination = clean_string(route.get("destination"), 120, "مقصد")
            position, currency = route.get("priority"), route.get("currency")
            if not destination or normalize(destination) == normalize(origin) or normalize(destination) in destinations:
                raise HTTPException(400, "مقصد باید با مبدأ و سایر مقصدهای همان باکس متفاوت باشد.")
            if type(position) is not int or not 1 <= position <= 4 or position in positions:
                raise HTTPException(400, "اولویت مقصدها باید عددی یکتا بین ۱ تا ۴ باشد.")
            if currency not in {"IRT", "USD", "EUR"} or scope == "domestic" and currency != "IRT":
                raise HTTPException(400, "واحد پول مسیر معتبر نیست؛ پرواز داخلی فقط تومان است.")
            destinations.add(normalize(destination)); positions.add(position)
            cleaned.append(dict(destination=destination, priority=position, currency=currency))
        groups.append(dict(id=identifier, origin=origin, scope=scope, priority=priority, image=image, code=code,
                           subtitle=clean_string(item.get("subtitle", ""), 160, "زیرعنوان فرودگاه"),
                           footer=clean_string(item.get("footer", ""), 180, "متن پایین باکس"),
                           enabled=item.get("enabled", True), routes=sorted(cleaned, key=lambda route: route["priority"])))
    return sorted(groups, key=lambda group: (group["scope"], group["priority"]))


def editor_context(db):
    tickets = db.scalars(select(Catalog).where(Catalog.kind == "tickets", Catalog.status == "published")).all()
    choices = sorted({(item.details.get("scope"), item.details.get("origin"), item.details.get("destination_text"), item.currency)
                      for item in tickets if item.details.get("transport") == "flight" and item.details.get("scope") in {"domestic", "international"}
                      and isinstance(item.details.get("origin"), str) and isinstance(item.details.get("destination_text"), str)})
    images = db.scalars(select(ManagedFile).where(ManagedFile.private.is_(False), ManagedFile.mime.like("image/%")).order_by(ManagedFile.created_at.desc()).limit(500)).all()
    return dict(home_flight_settings=settings(db), home_flight_choices=[dict(scope=scope, origin=origin, destination=destination, currency=currency) for scope, origin, destination, currency in choices],
                home_flight_images=[dict(id=image.id, name=image.name) for image in images])


def register(app):
    @app.get("/internal/home-flight-picks")
    def public(db=Depends(session, scope="function")):
        return JSONResponse(settings(db), headers={"Cache-Control": "no-store"})

    @app.post("/admin/search-boxes/home/flight-picks/save")
    async def update(request: Request, db=Depends(session, scope="function")):
        user, data = await form_data(request, db, "catalog")
        try:
            payload, version = json.loads(data.get("settings", "")), int(data.get("version", "-1"))
        except (ValueError, TypeError):
            raise HTTPException(400, "تنظیمات معتبر نیست؛ تغییرات شما حفظ شده است.")
        groups = validate(payload)
        if db.bind.dialect.name == "postgresql":
            db.execute(text("SELECT pg_advisory_xact_lock(:key)"), dict(key=21472201))
        row = db.scalar(select(Setting).where(Setting.key == KEY).with_for_update().execution_options(populate_existing=True))
        current = row.value.get("version", 0) if row else 0
        if version != current:
            raise HTTPException(409, "این تنظیمات هم‌زمان تغییر کرده است؛ صفحه را تازه کنید. تغییرات فعلی هنوز در فرم باقی است.")
        for group in groups:
            upload = data.get("image_upload_" + group["id"])
            if upload and getattr(upload, "filename", ""):
                group["image"] = await save_upload(db, upload, private=False)
            if group["image"]:
                image = db.get(ManagedFile, group["image"])
                if not image or image.private or not image.mime.startswith("image/"):
                    raise HTTPException(400, "تصویر منتخب باید یک تصویر عمومی در کتابخانه باشد.")
        value = dict(version=current + 1, groups=groups, updated_at=now().isoformat())
        if row: row.value = value
        else: db.add(Setting(key=KEY, value=value))
        audit(db, user.username, "home_flight_picks.saved", "home", json.dumps(dict(groups=len(groups)), ensure_ascii=False))
        db.flush()
        return JSONResponse(dict(ok=True, settings=value, detail="پروازهای منتخب ذخیره شدند."), headers={"Cache-Control": "no-store"})

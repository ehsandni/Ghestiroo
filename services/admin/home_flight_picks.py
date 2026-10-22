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
SERVICES = {
    "flight": dict(key=KEY, label="پرواز", subtitle="فرودگاه", lock=21472201),
    "train": dict(key="home-train-picks", label="قطار", subtitle="ایستگاه راه‌آهن", lock=21472202),
    "bus": dict(key="home-bus-picks", label="اتوبوس", subtitle="پایانه", lock=21472203),
}


def settings(db, service="flight"):
    row = db.get(Setting, SERVICES[service]["key"])
    value = row.value if row and isinstance(row.value, dict) else {}
    return dict(version=value.get("version", 0), groups=value.get("groups", []))


def normalize(value):
    return re.sub(r"[\s\u200c\u200d]+", "", value.replace("ي", "ی").replace("ك", "ک")).casefold()


def clean_string(value, limit, label):
    if not isinstance(value, str) or len(value.strip()) > limit:
        raise HTTPException(400, f"{label} معتبر نیست.")
    return value.strip()


def validate(payload, service="flight"):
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
        if service == "train" and scope != "domestic":
            raise HTTPException(400, "کاتالوگ فعلی قطار فقط مسیرهای داخلی دارد.")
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
        if service != "flight" and code:
            raise HTTPException(400, "کد فرودگاه مخصوص باکس پرواز است.")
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
                raise HTTPException(400, "واحد پول مسیر معتبر نیست؛ مسیر داخلی فقط تومان است.")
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
    from .train_rules import public_offer as train_offer
    from .bus_rules import records, public_offer as bus_offer
    trains = [offer for row in db.scalars(select(Catalog).where(Catalog.kind == "trains", Catalog.status == "published"))
              if (offer := train_offer(db, row)) is not None]
    bus_rows = records(db)
    buses = [offer for row in bus_rows.values() if row.kind == "bus-services" and (offer := bus_offer(row, bus_rows)) is not None]
    service_choices = {
        "flight": choices,
        "train": sorted({("domestic", offer["origin"]["city"], offer["destination"]["city"], "IRT") for offer in trains}),
        "bus": sorted({(offer["scope"], offer["origin"]["city"], offer["destination"]["city"], offer["currency"]) for offer in buses}),
    }
    return dict(home_pick_editors=[dict(service=service, **config, settings=settings(db, service),
                choices=[dict(scope=scope, origin=origin, destination=destination, currency=currency)
                         for scope, origin, destination, currency in service_choices[service]],
                images=[dict(id=image.id, name=image.name) for image in images]) for service, config in SERVICES.items()])


def register(app):
    for service in SERVICES:
        register_service(app, service)


def register_service(app, service):
    config = SERVICES[service]
    @app.get(f"/internal/home-{service}-picks")
    def public(db=Depends(session, scope="function")):
        return JSONResponse(settings(db, service), headers={"Cache-Control": "no-store"})

    @app.post(f"/admin/search-boxes/home/{service}-picks/save")
    async def update(request: Request, db=Depends(session, scope="function")):
        user, data = await form_data(request, db, "catalog")
        try:
            payload, version = json.loads(data.get("settings", "")), int(data.get("version", "-1"))
        except (ValueError, TypeError):
            raise HTTPException(400, "تنظیمات معتبر نیست؛ تغییرات شما حفظ شده است.")
        groups = validate(payload, service)
        if db.bind.dialect.name == "postgresql":
            db.execute(text("SELECT pg_advisory_xact_lock(:key)"), dict(key=config["lock"]))
        row = db.scalar(select(Setting).where(Setting.key == config["key"]).with_for_update().execution_options(populate_existing=True))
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
        else: db.add(Setting(key=config["key"], value=value))
        audit(db, user.username, f"home_{service}_picks.saved", "home", json.dumps(dict(groups=len(groups)), ensure_ascii=False))
        db.flush()
        return JSONResponse(dict(ok=True, settings=value, detail=f"مسیرهای منتخب {config['label']} ذخیره شدند."), headers={"Cache-Control": "no-store"})

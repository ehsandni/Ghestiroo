"""Public office/contact content; staff-only, versioned writes using existing CSRF."""
import json
import math
import re
from pathlib import Path
from fastapi import Depends, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse
from sqlalchemy import select, text
from .db import session
from .models import Setting, now
from .security import require, form_data
from .finance import audit

KEY = "site-contact"
DEFAULTS = json.loads(Path(__file__).with_name("contact_defaults.json").read_text(encoding="utf-8"))
LABELS = dict(office_name="نام دفتر", location_label="عنوان کوتاه محل", address="نشانی کامل", hours="ساعات کاری",
              phone="تلفن دفتر", email="ایمیل", whatsapp="واتساپ", instagram_handle="نام کاربری اینستاگرام",
              map_query="عبارت جست‌وجوی نقشه", latitude="عرض جغرافیایی", longitude="طول جغرافیایی")
LIMITS = dict(office_name=120, location_label=120, address=600, hours=400, phone=40, email=254,
              whatsapp=40, instagram_handle=31, map_query=400, latitude=24, longitude=24)


def settings(db):
    row = db.get(Setting, KEY)
    value = row.value if row and isinstance(row.value, dict) else {}
    return {**DEFAULTS, **{key: value[key] for key in DEFAULTS if isinstance(value.get(key), str)}, "version": value.get("version", 0)}


def validate(data):
    values, errors = {}, {}
    for key, limit in LIMITS.items():
        value = data.get(key, "")
        if not isinstance(value, str) or len(value.strip()) > limit or any(ord(c) < 32 and c not in "\n\r\t" for c in value):
            errors[key] = f"{LABELS[key]} معتبر نیست یا بیشتر از {limit} نویسه است."
            values[key] = ""
        else:
            values[key] = value.strip()
    for key in ("office_name", "location_label", "address", "hours", "phone"):
        if not values[key]: errors[key] = "این مورد الزامی است."
    for key in ("phone", "whatsapp"):
        value = values[key].translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))
        value = re.sub(r"[\s()\-]", "", value)
        if value.startswith("00"): value = "+" + value[2:]
        if value and not re.fullmatch(r"\+[1-9][0-9]{7,14}", value): errors[key] = "شماره را با کد کشور وارد کنید؛ مثلاً ‎+982172075000."
        values[key] = value
    if values["email"] and not re.fullmatch(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}", values["email"]):
        errors["email"] = "ایمیل معتبر وارد کنید."
    values["instagram_handle"] = values["instagram_handle"].removeprefix("@")
    if values["instagram_handle"] and not re.fullmatch(r"[A-Za-z0-9._]{1,30}", values["instagram_handle"]):
        errors["instagram_handle"] = "فقط نام کاربری را وارد کنید؛ مثلاً ghestiroo، بدون لینک."
    if bool(values["latitude"]) != bool(values["longitude"]):
        errors["latitude"] = "عرض و طول جغرافیایی را با هم وارد کنید یا هر دو را خالی بگذارید."
    for key, limit in (("latitude", 90), ("longitude", 180)):
        if values[key]:
            try:
                number = float(values[key])
                if not math.isfinite(number) or not -limit <= number <= limit: raise ValueError
                values[key] = str(number)
            except ValueError: errors[key] = "مختصات معتبر با ارقام لاتین وارد کنید."
    return values, errors


def register(app, render, redirect):
    @app.get("/admin/contact", response_class=HTMLResponse)
    def editor(request: Request, db=Depends(session, scope="function")):
        require(request, db, "catalog")
        return render(request, db, "contact-settings.html", title="اطلاعات تماس و دفتر", active="contact-settings", values=settings(db), errors={}, limits=LIMITS)

    @app.post("/admin/contact", response_class=HTMLResponse)
    async def update(request: Request, db=Depends(session, scope="function")):
        user, data = await form_data(request, db, "catalog")
        values, errors = validate(data)
        try: version = int(data.get("version", "-1"))
        except (ValueError, TypeError): version = -1
        if db.bind.dialect.name == "postgresql":
            db.execute(text("SELECT pg_advisory_xact_lock(:key)"), dict(key=21473101))
        row = db.scalar(select(Setting).where(Setting.key == KEY).with_for_update().execution_options(populate_existing=True))
        current = row.value.get("version", 0) if row else 0
        if version != current:
            errors["version"] = "اطلاعات هم‌زمان تغییر کرده است. تغییرات شما حفظ شد؛ نسخهٔ جدید را در برگهٔ دیگری بررسی و صفحه را تازه کنید."
        if errors:
            response = render(request, db, "contact-settings.html", title="اطلاعات تماس و دفتر", active="contact-settings",
                              values={**{key: str(data.get(key, ""))[:LIMITS[key]] for key in DEFAULTS}, "version": version}, errors=errors, limits=LIMITS)
            response.status_code = 409 if "version" in errors else 400
            return response
        value = dict(**values, version=current + 1, updated_at=now().isoformat())
        if row: row.value = value
        else: db.add(Setting(key=KEY, value=value))
        audit(db, user.username, "site_contact.saved", "contact", json.dumps(dict(fields=list(values)), ensure_ascii=False))
        db.flush()
        return redirect("/admin/contact", "اطلاعات تماس و دفتر ذخیره شد؛ صفحهٔ تماس را تازه کنید تا تغییرات را ببینید.")

    @app.get("/internal/contact-details")
    def public(db=Depends(session, scope="function")):
        return JSONResponse(settings(db), headers={"Cache-Control": "no-store"})

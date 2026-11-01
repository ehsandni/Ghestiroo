"""Four fixed home artworks with independently editable visibility and destinations."""
import json
import re
from pathlib import Path
from urllib.parse import urlsplit
from fastapi import Depends, Request
from fastapi.responses import HTMLResponse, JSONResponse
from sqlalchemy import select, text
from .db import session
from .models import Setting, now
from .security import require, form_data
from .finance import audit

KEY = "home-social-banners"
DEFAULTS = json.loads(Path(__file__).with_name("home_social_defaults.json").read_text(encoding="utf-8"))
HOSTS = {"telegram": {"t.me", "www.t.me", "telegram.me", "www.telegram.me"},
         "whatsapp": {"wa.me", "api.whatsapp.com", "www.whatsapp.com", "whatsapp.com"},
         "instagram": {"instagram.com", "www.instagram.com"}}
HELP = dict(telegram="آیدی با @ یا لینک کامل مانند https://t.me/your_channel",
            whatsapp="شماره با کد کشور مانند +989121234567 یا لینک کامل https://wa.me/989121234567",
            instagram="نام کاربری با @ یا لینک کامل مانند https://www.instagram.com/your_account/",
            webapp="نشانی داخلی مانند /dashboard یا نشانی کامل وب‌اپ با https://")


def link(value, channel):
    if not isinstance(value, str) or len(value) > 600: raise ValueError("لینک حداکثر ۶۰۰ نویسه باشد.")
    value = value.strip()
    if not value: return ""
    if re.search(r"[\x00-\x20\x7f\\]", value): raise ValueError("لینک نباید فاصله، خط جدید یا نویسهٔ نامعتبر داشته باشد.")
    if channel in {"telegram", "instagram"}:
        handle = value.removeprefix("@")
        pattern = r"[A-Za-z][A-Za-z0-9_]{4,31}" if channel == "telegram" else r"[A-Za-z0-9._]{1,30}"
        if re.fullmatch(pattern, handle):
            return ("https://t.me/" if channel == "telegram" else "https://www.instagram.com/") + handle
    if channel == "whatsapp":
        digits = value.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))
        if re.fullmatch(r"\+?[1-9][0-9]{7,14}", digits): return "https://wa.me/" + digits.lstrip("+")
    if channel == "webapp" and value.startswith("/") and not value.startswith("//"): return value
    try:
        parts = urlsplit(value)
        if parts.scheme != "https" or not parts.hostname or parts.username or parts.password: raise ValueError
        if parts.port is not None and not 1 <= parts.port <= 65535: raise ValueError
        if channel in HOSTS and (parts.hostname.lower() not in HOSTS[channel] or parts.port not in {None, 443}): raise ValueError
        if channel in HOSTS and not parts.path.strip("/"): raise ValueError
    except ValueError:
        raise ValueError("لینک معتبر همان سرویس را با https وارد کنید؛ برای وب‌اپ مسیر داخلی هم مجاز است.") from None
    return value


def settings(db):
    row = db.get(Setting, KEY)
    value = row.value if row and isinstance(row.value, dict) else {}
    stored = {item.get("id"): item for item in value.get("items", []) if isinstance(item, dict)}
    items = []
    for default in DEFAULTS["items"]:
        item = stored.get(default["id"], {})
        try: href = link(item.get("href", ""), default["id"])
        except ValueError: href = ""
        items.append({**default, "enabled": item.get("enabled", True) is True, "href": href})
    return dict(enabled=value.get("enabled", True) is True, items=items, version=value.get("version", 0))


def register(app, render, redirect):
    @app.get("/admin/home-banners", response_class=HTMLResponse)
    def editor(request: Request, db=Depends(session, scope="function")):
        require(request, db, "catalog")
        return render(request, db, "home-social.html", title="بنرهای ارتباطی صفحه خانه", active="home-social", values=settings(db), errors={}, help=HELP)

    @app.post("/admin/home-banners", response_class=HTMLResponse)
    async def update(request: Request, db=Depends(session, scope="function")):
        user, data = await form_data(request, db, "catalog")
        errors, items = {}, []
        for default in DEFAULTS["items"]:
            key = default["id"]
            raw = data.get(key + "_href", "")
            try: href = link(raw, key)
            except ValueError as error:
                errors[key] = str(error)
                href = raw[:600] if isinstance(raw, str) else ""
            items.append({**default, "enabled": data.get(key + "_enabled") == "on", "href": href})
        try: version = int(data.get("version", "-1"))
        except (ValueError, TypeError): version = -1
        if db.bind.dialect.name == "postgresql": db.execute(text("SELECT pg_advisory_xact_lock(:key)"), dict(key=21471101))
        row = db.scalar(select(Setting).where(Setting.key == KEY).with_for_update().execution_options(populate_existing=True))
        current = row.value.get("version", 0) if row else 0
        if version != current: errors["version"] = "بنرها هم‌زمان تغییر کرده‌اند. تغییرات شما حفظ شد؛ نسخهٔ جدید را در برگهٔ دیگری بررسی کنید."
        value = dict(enabled=data.get("enabled") == "on", items=items, version=version)
        if errors:
            response = render(request, db, "home-social.html", title="بنرهای ارتباطی صفحه خانه", active="home-social", values=value, errors=errors, help=HELP)
            response.status_code = 409 if "version" in errors else 400
            return response
        value.update(version=current + 1, updated_at=now().isoformat())
        if row: row.value = value
        else: db.add(Setting(key=KEY, value=value))
        audit(db, user.username, "home_social.saved", "home", json.dumps(dict(enabled=value["enabled"], visible=[item["id"] for item in items if item["enabled"]])))
        db.flush()
        return redirect("/admin/home-banners", "بنرها ذخیره شدند؛ صفحه خانه را تازه کنید تا تغییرات را ببینید.")

    @app.get("/internal/home-social-banners")
    def public(db=Depends(session, scope="function")):
        return JSONResponse(settings(db), headers={"Cache-Control": "no-store"})

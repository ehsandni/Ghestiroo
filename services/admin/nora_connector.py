"""Nora's isolated, versioned server-to-server integration boundary."""
import json
import asyncio
import os
import re
import secrets
from datetime import timedelta, timezone
from urllib.parse import urlsplit
from fastapi import Depends, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse
from sqlalchemy import select, delete, update, case as sql_case
from .db import session
from .models import Staff, Catalog, Customer, Case, TravelRequest, LoginSession, now
from .nora_models import NoraConnection, NoraGrant, NoraIdentity, NoraOperation
from .nora_identity import personal_staff
from .catalog import PERMISSIONS
from .security import require, form_data, hash_token, COOKIE
from .finance import audit

PREFIX = "/admin/integration/nora/v1"
SCOPES = {"catalog": ("کاتالوگ", "catalog"), "customers": ("مشتریان", "users"),
          "requests": ("درخواست‌های سفر و پشتیبانی", "support"),
          "cases": ("وضعیت پرونده‌ها", "sales"), "admin": ("ورود به پنل مدیریت", None)}


def utc_iso(value):
    # SQLite fixtures lose tzinfo; production PostgreSQL retains it. The wire
    # contract must always include UTC rather than the consumer's local zone.
    return (value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)).isoformat()


def origin(value):
    try:
        url = urlsplit(value)
        local = os.getenv("NORA_CONNECTOR_ALLOW_LOCAL") == "true" and url.hostname in {"localhost", "127.0.0.1"}
        if (url.scheme != "https" and not (local and url.scheme == "http")) or not url.hostname or url.username or url.password or url.query or url.fragment or url.path not in {"", "/"}:
            raise ValueError()
        hostname = url.hostname.encode("idna").decode("ascii").lower()
        if ":" in hostname: hostname = "["+hostname+"]"
        port = url.port
        authority = hostname if port in {None, 443 if url.scheme == "https" else 80} else f"{hostname}:{port}"
        return f"{url.scheme}://{authority}"
    except ValueError:
        raise HTTPException(422, "نشانی باید مبدأ معتبر HTTPS و بدون مسیر باشد.")


def scopes_for(connection, staff):
    permissions = PERMISSIONS.get(staff.role, set())
    return [key for key in connection.scopes if key in SCOPES and (SCOPES[key][1] is None or SCOPES[key][1] in permissions)]


def authenticate(request, db, scope=None):
    # Browser sessions and the internal customer bridge key never authenticate here.
    raw = request.headers.get("authorization", "")
    identifier = request.headers.get("x-nora-connection", "")
    if request.headers.get("origin") or not raw.startswith("Bearer ") or len(raw) > 200 or not re.fullmatch(r"[a-f0-9]{32}", identifier):
        raise HTTPException(401, "اتصال معتبر نیست.")
    connection = db.scalar(select(NoraConnection).where(NoraConnection.id == identifier,
        NoraConnection.active == True, NoraConnection.expires_at > now(),
        NoraConnection.token_hash == hash_token(raw[7:])))
    staff = db.get(Staff, connection.staff_id) if connection else None
    if not staff or not staff.active:
        raise HTTPException(401, "اتصال معتبر نیست یا لغو شده است.")
    if scope and scope not in scopes_for(connection, staff):
        raise HTTPException(403, "دسترسی این بخش برای اتصال مجاز نیست.")
    instant = now()
    reset = NoraConnection.window_started_at <= instant-timedelta(minutes=1)
    db.execute(update(NoraConnection).where(NoraConnection.id == connection.id).values(
        window_started_at=sql_case((reset, instant), else_=NoraConnection.window_started_at),
        requests_in_window=sql_case((reset, 1), else_=NoraConnection.requests_in_window+1)), execution_options={"synchronize_session": False})
    count = db.scalar(select(NoraConnection.requests_in_window).where(NoraConnection.id == connection.id))
    if count > 120: raise HTTPException(429, "حداکثر ۱۲۰ درخواست در دقیقه مجاز است.")
    return connection, staff


def register_nora(app, render):
    async def management_form(request:Request):
        return await request.form(max_files=20,max_fields=200,max_part_size=10*1024*1024)

    def page(request, db, bundle=None):
        require(request, db, "settings")
        return render(request, db, "nora-connection.html", title="اتصال به نورا", active="nora", bundle=bundle,
            scopes=SCOPES, connections=list(db.scalars(select(NoraConnection).order_by(NoraConnection.created_at.desc()))),
            staff=list(db.scalars(select(Staff))), current_time=now().timestamp(), website_url=os.getenv("NEXT_PUBLIC_APP_URL", ""))

    @app.get("/admin/nora")
    def setup(request: Request, db=Depends(session, scope="function")):
        return page(request, db)

    @app.post("/admin/nora/create")
    def create(request: Request, _form=Depends(management_form), db=Depends(session, scope="function")):
        owner, data = asyncio.run(form_data(request, db, "settings"))
        staff = owner
        scopes = data.getlist("scopes") or list(SCOPES)
        if not staff or not staff.active or not scopes or len(set(scopes)) != len(scopes) or any(s not in SCOPES for s in scopes):
            raise HTTPException(422, "کارمند فعال و دسترسی‌های معتبر را انتخاب کنید.")
        if any(SCOPES[s][1] and SCOPES[s][1] not in PERMISSIONS.get(staff.role, set()) for s in scopes):
            raise HTTPException(422, "کارمند انتخاب‌شده دسترسی لازم را ندارد.")
        site_origin = origin(os.getenv("NEXT_PUBLIC_APP_URL", ""))
        nora_origin = origin(str(data.get("nora_origin", "")))
        secret = secrets.token_urlsafe(48)
        connection = NoraConnection(token_hash=hash_token(secret), staff_id=staff.id,
            nora_origin=nora_origin, scopes=scopes, expires_at=now()+timedelta(days=90))
        db.add(connection); db.flush()
        audit(db, owner.username, "nora.connection.created", connection.id, ",".join(scopes))
        bundle = json.dumps({"contract": "ghestiroo.nora.v1", "origin": site_origin,
            "connectionId": connection.id, "apiKey": secret, "scopes": scopes, "noraOrigin": nora_origin,
            "expiresAt": utc_iso(connection.expires_at)}, ensure_ascii=False, indent=2)
        return page(request, db, bundle)

    @app.post("/admin/nora/{connection_id}/revoke")
    def revoke(request: Request, connection_id: str, _form=Depends(management_form), db=Depends(session, scope="function")):
        owner, _ = asyncio.run(form_data(request, db, "settings"))
        connection = db.scalar(select(NoraConnection).where(NoraConnection.id == connection_id).with_for_update())
        if not connection: raise HTTPException(404)
        connection.active = False
        db.execute(delete(LoginSession).where(LoginSession.token_hash.in_(select(NoraGrant.session_token_hash).where(NoraGrant.connection_id == connection.id, NoraGrant.session_token_hash.is_not(None)))))
        audit(db, owner.username, "nora.connection.revoked", connection.id)
        return RedirectResponse("/admin/nora", status_code=303)

    @app.post("/admin/nora/{connection_id}/delete")
    def remove(request: Request, connection_id: str, _form=Depends(management_form), db=Depends(session, scope="function")):
        owner, _ = asyncio.run(form_data(request, db, "settings"))
        connection=db.scalar(select(NoraConnection).where(NoraConnection.id==connection_id).with_for_update())
        if not connection: raise HTTPException(404)
        connection.active=False
        db.execute(delete(LoginSession).where(LoginSession.token_hash.in_(select(NoraGrant.session_token_hash).where(NoraGrant.connection_id==connection.id,NoraGrant.session_token_hash.is_not(None)))))
        identities=list(db.scalars(select(NoraIdentity).where(NoraIdentity.connection_id==connection.id)))
        for identity in identities:
            staff=db.get(Staff,identity.staff_id)
            if staff: staff.active=False
            db.execute(delete(LoginSession).where(LoginSession.staff_id==identity.staff_id))
        db.execute(delete(NoraGrant).where(NoraGrant.connection_id==connection.id))
        db.execute(delete(NoraIdentity).where(NoraIdentity.connection_id==connection.id))
        db.execute(delete(NoraOperation).where(NoraOperation.connection_id==connection.id))
        audit(db,owner.username,"nora.connection.deleted",connection.id)
        db.delete(connection)
        return RedirectResponse("/admin/nora",status_code=303)

    @app.get(PREFIX+"/capabilities")
    def capabilities(request: Request, db=Depends(session, scope="function")):
        connection, staff = authenticate(request, db)
        return {"contract": "ghestiroo.nora.v1", "connectionId": connection.id,
            "scopes": scopes_for(connection, staff), "expiresAt": utc_iso(connection.expires_at),
            "checkedAt": now().isoformat()}

    async def renewal_payload(request:Request):
        body = bytearray()
        async for chunk in request.stream():
            if len(body)+len(chunk) > 512: raise HTTPException(413)
            body.extend(chunk)
        try:
            data = json.loads(body)
            if not isinstance(data, dict) or set(data) != {"nextApiKey"} or not isinstance(data["nextApiKey"], str) or not re.fullmatch(r"[A-Za-z0-9_-]{64}", data["nextApiKey"]):
                raise ValueError()
        except (ValueError, TypeError):
            raise HTTPException(422, "درخواست تمدید اتصال معتبر نیست.")
        return data

    @app.post(PREFIX+"/renew")
    def renew(request: Request, data=Depends(renewal_payload), db=Depends(session, scope="function")):
        connection, _ = authenticate(request, db)
        # Re-read under the same row lock used by revocation. Authentication
        # may have waited behind a concurrent renewal's rate-limit update.
        connection = db.scalar(select(NoraConnection).where(NoraConnection.id == connection.id).with_for_update().execution_options(populate_existing=True))
        staff = db.get(Staff, connection.staff_id, populate_existing=True)
        if not connection.active or db.scalar(select(NoraConnection.id).where(NoraConnection.id == connection.id, NoraConnection.expires_at > now())) is None or not staff or not staff.active or connection.token_hash != hash_token(request.headers["authorization"][7:]):
            raise HTTPException(401, "اتصال معتبر نیست یا لغو شده است.")
        next_hash = hash_token(data["nextApiKey"])
        if connection.token_hash != next_hash:
            connection.token_hash = next_hash
            connection.expires_at = now()+timedelta(days=90)
            audit(db, staff.username, "nora.connection.renewed", connection.id)
        # Retrying with the candidate key after a lost response acknowledges the
        # original rotation; it never extends expiry again or widens scopes.
        return {"contract": "ghestiroo.nora.v1", "renewal": "rotate.v1",
            "connectionId": connection.id, "noraOrigin": connection.nora_origin,
            "scopes": scopes_for(connection, staff), "expiresAt": utc_iso(connection.expires_at)}

    @app.get(PREFIX+"/resources/{resource}")
    def resources(request: Request, resource: str, after: str = "", db=Depends(session, scope="function")):
        if resource not in {"catalog", "customers", "requests", "cases"}: raise HTTPException(404)
        connection, staff = authenticate(request, db, resource)
        if after and not re.fullmatch(r"[a-f0-9]{32}", after): raise HTTPException(422)
        model, fields = {
            "catalog": (Catalog, ("id", "title", "kind", "status", "version", "price", "currency")),
            "customers": (Customer, ("id", "name", "phone")),
            "requests": (TravelRequest, ("id", "title", "kind", "service", "destination", "status", "version")),
            "cases": (Case, ("id", "code", "title", "state", "booking_state")),
        }[resource]
        rows = list(db.scalars(select(model).where(model.id > after).order_by(model.id).limit(51)))
        items = [{field: str(getattr(row, field)) if field == "price" else getattr(row, field) for field in fields} for row in rows[:50]]
        audit(db, staff.username, "nora.resource.read", connection.id, resource)
        return {"contract": "ghestiroo.nora.v1", "resource": resource, "items": items,
            "nextCursor": rows[49].id if len(rows) > 50 else None}

    @app.post(PREFIX+"/admin-grants")
    def grant(request: Request, db=Depends(session, scope="function")):
        connection, staff = authenticate(request, db, "admin")
        staff = personal_staff(request, db, connection, required=False)
        # Serialize issuance per connection and enforce a database-backed budget.
        db.scalar(select(NoraConnection).where(NoraConnection.id == connection.id).with_for_update())
        db.execute(delete(NoraGrant).where(NoraGrant.expires_at < now()-timedelta(days=1)))
        from sqlalchemy import func
        count = db.scalar(select(func.count()).select_from(NoraGrant).where(NoraGrant.connection_id == connection.id, NoraGrant.created_at > now()-timedelta(minutes=1)))
        if count >= 10: raise HTTPException(429, "تعداد درخواست ورود زیاد است.")
        token = secrets.token_urlsafe(48)
        db.add(NoraGrant(token_hash=hash_token(token), connection_id=connection.id, staff_id=staff.id, expires_at=now()+timedelta(seconds=60)))
        audit(db, staff.username, "nora.admin.grant", connection.id)
        return {"contract": "ghestiroo.nora.v1", "token": token, "expiresIn": 60}

    async def grant_form(request:Request):
        return await request.form(max_fields=1,max_files=0)

    @app.post("/admin/nora-sso")
    def redeem(request: Request, data=Depends(grant_form), db=Depends(session, scope="function")):
        token = str(data.get("token", ""))
        if not re.fullmatch(r"[A-Za-z0-9_-]{64}", token): raise HTTPException(401)
        grant = db.scalar(select(NoraGrant).where(NoraGrant.token_hash == hash_token(token), NoraGrant.expires_at > now(), NoraGrant.used == False))
        # Serialize redemption with revocation so a concurrently revoked key
        # cannot leave a freshly issued admin session behind.
        connection = db.scalar(select(NoraConnection).where(NoraConnection.id == grant.connection_id).with_for_update()) if grant else None
        service_staff = db.get(Staff, connection.staff_id) if connection else None
        staff = db.get(Staff, grant.staff_id or connection.staff_id) if connection else None
        if not connection or not connection.active or not service_staff or not service_staff.active or not staff or not staff.active or "admin" not in scopes_for(connection, service_staff): raise HTTPException(401)
        if db.scalar(select(NoraConnection.id).where(NoraConnection.id == connection.id, NoraConnection.expires_at > now())) is None: raise HTTPException(401)
        if request.headers.get("origin") != connection.nora_origin: raise HTTPException(403)
        login_token = secrets.token_urlsafe(48)
        consumed = db.execute(update(NoraGrant).where(NoraGrant.id == grant.id, NoraGrant.used == False).values(used=True, session_token_hash=hash_token(login_token)))
        if consumed.rowcount != 1: raise HTTPException(401)
        db.add(LoginSession(token_hash=hash_token(login_token), staff_id=staff.id, csrf=secrets.token_urlsafe(32), expires_at=now()+timedelta(hours=1)))
        audit(db, staff.username, "nora.admin.login", connection.id)
        # Finish the cross-site navigation before requesting the protected page.
        # A redirect chain keeps the original cross-site context, withholding
        # SameSite=Strict cookies even after successful grant redemption.
        response = HTMLResponse('''<!doctype html><html lang="fa" dir="rtl">
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ورود امن به قسطی‌رو</title>
<script src="/admin/static/nora-sso.js" defer></script>
<main><h1>ورود امن انجام شد</h1><p><a href="/admin">ادامه به پنل مدیریت قسطی‌رو</a></p></main>
</html>''', headers={"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"})
        response.set_cookie(COOKIE, login_token, httponly=True, secure=os.getenv("ADMIN_SECURE_COOKIES") == "true", samesite="strict", max_age=3600, path="/admin")
        return response

    from .nora_workspace import register_workspace
    register_workspace(app, authenticate)
    from .nora_presence import register_presence
    register_presence(app, authenticate)
    from .nora_dashboard import register_dashboard
    register_dashboard(app, authenticate)

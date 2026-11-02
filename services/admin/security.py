import hashlib
import os
import secrets
from datetime import timedelta
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, InvalidHashError
from fastapi import HTTPException, Request
from sqlalchemy import select, func
from .models import Staff, LoginSession, LoginAttempt, now
from .catalog import PERMISSIONS

passwords = PasswordHasher(time_cost=2, memory_cost=19456, parallelism=1)
DUMMY_HASH = passwords.hash(secrets.token_urlsafe(32))
COOKIE = "ghestiroo_admin"
SESSION_SECONDS = 60 * 60

def hash_token(token): return hashlib.sha256(token.encode()).hexdigest()

def current_staff(request, db):
    token = request.cookies.get(COOKIE, "")
    if not token: return None
    stamp = now()
    login = db.scalar(select(LoginSession).where(LoginSession.token_hash == hash_token(token),
        LoginSession.expires_at > stamp, LoginSession.created_at > stamp-timedelta(seconds=SESSION_SECONDS)))
    user = db.get(Staff, login.staff_id) if login else None
    if not user or not user.active: return None
    request.state.login = login
    return user

def require(request, db, permission=None):
    user = current_staff(request, db)
    if not user: raise HTTPException(401, "برای ادامه وارد پنل شوید.")
    if permission and permission not in PERMISSIONS.get(user.role, set()):
        raise HTTPException(403, "شما به این عملیات دسترسی ندارید.")
    return user

async def form_data(request, db, permission=None):
    user = require(request, db, permission)
    data = await request.form(max_files=20, max_fields=200, max_part_size=10*1024*1024)
    if not secrets.compare_digest(str(data.get("csrf", "")), request.state.login.csrf):
        raise HTTPException(403, "نشست فرم معتبر نیست؛ صفحه را تازه کنید.")
    return user, data

def authenticate(db, username, password, address):
    key = hash_token(username.lower() + ":" + address)
    attempts = db.scalar(select(func.count()).select_from(LoginAttempt).where(LoginAttempt.key == key, LoginAttempt.created_at > now()-timedelta(minutes=15)))
    if attempts >= 8: raise HTTPException(429, "تعداد تلاش‌ها زیاد است؛ ۱۵ دقیقه بعد دوباره تلاش کنید.")
    user = db.scalar(select(Staff).where(Staff.username == username.lower(), Staff.active == True))
    try: valid = passwords.verify(user.password_hash if user else DUMMY_HASH, password)
    except (VerifyMismatchError, InvalidHashError): valid = False
    if not valid or not user:
        db.add(LoginAttempt(key=key)); db.commit()
        return None
    return user

def bridge_customer(request: Request):
    expected = os.getenv("ADMIN_BRIDGE_SECRET", "")
    actual = request.headers.get("authorization", "").removeprefix("Bearer ")
    if len(expected) < 32 or not secrets.compare_digest(expected, actual):
        raise HTTPException(401, "اتصال مشتری معتبر نیست.")
    identifier = request.headers.get("x-customer-id", "")
    if not identifier or len(identifier) > 160: raise HTTPException(401, "هویت مشتری معتبر نیست.")
    return identifier

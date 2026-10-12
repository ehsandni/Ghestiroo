"""Read-only directory of actual website identities, including non-buyers."""
from math import ceil
from datetime import datetime, timedelta, timezone
from uuid import UUID
from urllib.parse import urlencode
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select, func, or_
from sqlalchemy.orm import load_only
from .db import session
from .models import WebsiteUser, WebsiteLoginEvent, Customer, TravelRequest
from .login_history import login_cutoff, RETENTION
from .security import require
from .catalog_service import digits
from .customer_overview import customer_overview, timestamp
from .journey import REQUEST_STATES, SERVICES
from .browsing_history import recent_views

PUBLIC_COLUMNS = (WebsiteUser.id, WebsiteUser.name, WebsiteUser.first_name, WebsiteUser.last_name,
                  WebsiteUser.email, WebsiteUser.phone, WebsiteUser.created_at, WebsiteUser.last_login_at)

REGISTRATION_WINDOWS = {"24h": timedelta(hours=24), "48h": timedelta(hours=48),
                        "7d": timedelta(days=7), "30d": timedelta(days=30)}
USER_FILTERS = {
    "accounts": {
        "name": "registered", "label": "بازهٔ ثبت‌نام",
        "options": [("", "همهٔ زمان‌ها"), ("24h", "۲۴ ساعت اخیر"), ("48h", "۴۸ ساعت اخیر"),
                    ("7d", "۱ هفتهٔ اخیر"), ("30d", "۱ ماه اخیر (۳۰ روز)")],
        "hint": "این بازه فقط بر اساس زمان ساخت حساب است؛ ۲۴ ساعت، ۴۸ ساعت، ۷ روز و ۳۰ روز از همین لحظه به عقب محاسبه می‌شوند.",
    },
    "history": {
        "name": "activity", "label": "بازهٔ ورود",
        "options": [("", "همهٔ ورودهای نگهداری‌شده (۷ روز)"), ("today", "امروز از نیمه‌شب"),
                    ("48h", "۴۸ ساعت اخیر"), ("7d", "۷ روز اخیر")],
        "hint": "«امروز» از ساعت ۰۰:۰۰ تهران محاسبه می‌شود؛ ۴۸ ساعت و ۷ روز، بازه‌های شناور تا همین لحظه‌اند. فقط سابقهٔ ۷ روز اخیر نگهداری می‌شود.",
    },
}


def account_payload(account):
    return dict(id=account.id, name=account.name, first_name=account.first_name, last_name=account.last_name,
                email=account.email, phone=account.phone, created_at=timestamp(account.created_at),
                last_login_at=timestamp(account.last_login_at))


def page_number(value):
    try:
        return max(1, min(int(value), 1_000_000))
    except (ValueError, TypeError):
        return 1


def users_url(q="", period="", view="accounts", page=1):
    values = {key: value for key, value in {"q": q, USER_FILTERS[view]["name"]: period,
              "view": view if view == "history" else "", "page": page if page > 1 else ""}.items() if value}
    return "/admin/users" + ("?" + urlencode(values) if values else "")


def register_website_users(app, render):
    @app.get("/admin/users")
    def users(request: Request, db=Depends(session, scope="function")):
        require(request, db, "users")
        q = str(request.query_params.get("q", "")).strip()[:160]
        view = "history" if request.query_params.get("view") == "history" else "accounts"
        filters = USER_FILTERS[view]
        period = request.query_params.get(filters["name"], "")
        if period not in {value for value, _ in filters["options"]}:
            period = ""
        at = datetime.now(timezone.utc)
        conditions = []
        if q:
            # Escape wildcards: searching for '%' means a literal percent sign.
            term = "%" + digits(q).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
            conditions.append(or_(*(column.ilike(term, escape="\\") for column in
                                   (WebsiteUser.name, WebsiteUser.first_name, WebsiteUser.last_name, WebsiteUser.email, WebsiteUser.phone))))
        if view == "history":
            cutoff = login_cutoff(period, at)
            # Visibility expires immediately; physical cleanup runs every minute.
            conditions.extend([WebsiteLoginEvent.occurred_at >= (cutoff or at - RETENTION), WebsiteLoginEvent.occurred_at <= at])
            source = WebsiteLoginEvent.__table__.join(WebsiteUser.__table__, WebsiteLoginEvent.user_id == WebsiteUser.id)
            query = select(WebsiteUser, WebsiteLoginEvent.occurred_at).select_from(source).order_by(WebsiteLoginEvent.occurred_at.desc(), WebsiteLoginEvent.id.desc())
        else:
            if period:
                conditions.extend([WebsiteUser.created_at >= at - REGISTRATION_WINDOWS[period], WebsiteUser.created_at <= at])
            source = WebsiteUser
            query = select(WebsiteUser).order_by(WebsiteUser.created_at.desc(), WebsiteUser.id)
        total = db.scalar(select(func.count()).select_from(source).where(*conditions))
        pages = max(1, ceil(total / 30))
        page = min(page_number(request.query_params.get("page")), pages)
        rows = db.execute(query.options(load_only(*PUBLIC_COLUMNS, raiseload=True)).where(*conditions).offset((page - 1) * 30).limit(30))
        accounts = [{**account_payload(row[0]), "event_at": timestamp(row[1]) if view == "history" else None} for row in rows]
        fragment = request.headers.get("x-users-fragment") == "1"
        response = render(request, db, "website_users_results.html" if fragment else "website_users.html", title="کاربران سایت", active="users",
                          accounts=accounts, q=q, period=period, view=view, total=total, page=page, pages=pages,
                          user_filters=USER_FILTERS, filters=filters,
                          canonical_url=users_url(q,period,view,page),
                          previous=users_url(q,period,view,page-1) if page>1 else None,
                          next_page=users_url(q,period,view,page+1) if page<pages else None)
        response.headers["Vary"] = "X-Users-Fragment"
        if fragment:
            response.headers["X-Users-Fragment"] = "1"
        return response

    @app.get("/admin/users/{user_id}")
    def user_detail(request: Request, user_id: str, db=Depends(session, scope="function")):
        require(request, db, "users")
        try:
            identifier = str(UUID(user_id))
        except ValueError:
            raise HTTPException(404, "کاربر پیدا نشد.")
        account = db.scalar(select(WebsiteUser).options(load_only(*PUBLIC_COLUMNS, WebsiteUser.profile_data, raiseload=True)).where(WebsiteUser.id == identifier))
        if not account:
            raise HTTPException(404, "کاربر پیدا نشد.")
        customer = db.scalar(select(Customer).where(Customer.external_user_id == identifier))
        overview = customer_overview(db, customer)
        requests = list(db.scalars(select(TravelRequest).where(TravelRequest.customer_id == customer.id).order_by(TravelRequest.created_at.desc()))) if customer else []
        return render(request, db, "website_user.html", title="حساب «" + account.name + "»", active="users",
                      account=account_payload(account), profile=account.profile_data or {}, customer=customer,
                      overview=overview, requests=requests, request_states=REQUEST_STATES, services=SERVICES,
                      browsing_history=recent_views(db, identifier))

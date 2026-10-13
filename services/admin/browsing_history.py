"""Minimal, account-scoped history of travel pages the customer actually opened."""
import hashlib
import json
from datetime import timedelta, timezone
from typing import Literal
from uuid import UUID

from fastapi import Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import delete, select

from .customer_overview import timestamp
from .db import session
from .models import Catalog, WebsiteBrowsingEvent, WebsiteUser, now
from .security import bridge_customer

LIMIT = 10
REPEAT_WINDOW = timedelta(seconds=60)
KINDS = {"tour": "تور", "hotel": "هتل", "ticket": "بلیط"}
TRANSPORTS = {"flight": "هواپیما", "train": "قطار", "bus": "اتوبوس"}
PLACE_KINDS = {"destinations", "countries", "train-stations", "bus-cities", "bus-terminals"}


class BrowsingInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    kind: Literal["tour", "hotel", "ticket"]
    item_id: str | None = Field(default=None, alias="itemId", min_length=1, max_length=32)
    transport: Literal["flight", "train", "bus"] | None = None
    origin: str = Field(default="", max_length=160)
    destination: str = Field(default="", max_length=160)
    scope: Literal["domestic", "international"] | None = None

    @model_validator(mode="after")
    def route_requires_destination(self):
        if not self.item_id and (self.kind != "ticket" or not self.transport or not self.destination):
            raise ValueError("جستجوی مسیر به نوع بلیط و مقصد نیاز دارد.")
        return self


def plain(value, limit=160):
    """Keep printable text only; templates escape all stored labels on output."""
    if not isinstance(value, str):
        return ""
    return " ".join("".join(c for c in value if c >= " " and c not in "\u007f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069").split())[:limit]


def related(db, identifier, kinds):
    if not isinstance(identifier, str) or not identifier:
        return None
    return db.scalar(select(Catalog).where(Catalog.id == identifier, Catalog.kind.in_(kinds), Catalog.status == "published"))


def place_label(db, item):
    if item.kind == "train-stations":
        return plain(item.details.get("city")) or plain(item.title)
    if item.kind == "bus-terminals":
        city = related(db, item.details.get("city"), {"bus-cities"})
        return plain(city.title if city else item.title)
    return plain(item.title)


def route_label(db, value):
    value = plain(value)
    if not value:
        return ""
    match = db.scalar(select(Catalog).where(Catalog.status == "published", Catalog.kind.in_(PLACE_KINDS),
                                          (Catalog.id == value) | (Catalog.title == value)).order_by(Catalog.id).limit(1))
    if not match and len(value) == 3 and value.isascii() and value.isalpha():
        match = db.scalar(select(Catalog).where(Catalog.kind == "destinations", Catalog.status == "published",
                                               Catalog.details["airport"].as_string() == value.upper()).order_by(Catalog.id).limit(1))
    return place_label(db, match) if match else value


def snapshot(db, data):
    if not data.item_id:
        origin, destination = route_label(db, data.origin), route_label(db, data.destination)
        if not destination:
            raise HTTPException(422, "مقصد جستجو معتبر نیست.")
        return dict(kind="ticket", item_id=None, transport=data.transport, scope=data.scope or "",
                    title="جستجوی بلیط " + TRANSPORTS[data.transport], origin=origin, destination=destination)

    allowed = {"tour": {"tours"}, "hotel": {"hotels"}, "ticket": {"tickets", "trains", "bus-services"}}[data.kind]
    item = related(db, data.item_id, allowed)
    if not item:
        raise HTTPException(404, "خدمت منتشرشده پیدا نشد.")
    details = item.details or {}
    scope = details.get("scope") if details.get("scope") in {"domestic", "international"} else ""
    transport, origin, destination = "", "", ""
    if item.kind in {"tours", "hotels"}:
        target = related(db, details.get("destination"), {"destinations"})
        country = related(db, details.get("country"), {"countries"})
        destination = plain(target.title if target else details.get("city")) or plain(country.title if country else "")
        origin = plain(details.get("origin")) if item.kind == "tours" else ""
    elif item.kind == "tickets":
        transport = details.get("transport", "flight")
        if transport not in TRANSPORTS:
            raise HTTPException(404, "نوع بلیط معتبر نیست.")
        origin, destination = plain(details.get("origin")), plain(details.get("destination_text"))
    elif item.kind == "trains":
        transport = "train"
        # The dedicated rail catalogue currently supplies domestic schedules.
        scope = scope or "domestic"
        for key in ("origin_station", "destination_station"):
            station = related(db, details.get(key), {"train-stations"})
            label = place_label(db, station) if station else ""
            if key == "origin_station": origin = label
            else: destination = label
    else:
        transport = "bus"
        for key in ("origin", "destination"):
            terminal = related(db, details.get(key), {"bus-terminals"})
            label = place_label(db, terminal) if terminal else ""
            if key == "origin": origin = label
            else: destination = label
    return dict(kind=data.kind, item_id=item.id, transport=transport, scope=scope,
                title=plain(item.title, 240), origin=origin, destination=destination)


def record_view(db, user_id, values, at=None):
    """Caller holds the user row lock until transaction commit (also serializes pruning)."""
    at = at or now()
    identity = {k: values[k] for k in ("kind", "item_id", "transport", "scope", "origin", "destination")}
    if values["item_id"]:
        identity = {"kind": values["kind"], "item_id": values["item_id"]}
    key = hashlib.sha256(json.dumps(identity, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    latest = db.scalar(select(WebsiteBrowsingEvent).where(WebsiteBrowsingEvent.user_id == user_id)
                       .order_by(WebsiteBrowsingEvent.occurred_at.desc(), WebsiteBrowsingEvent.id.desc()).limit(1))
    previous_at = latest.occurred_at.replace(tzinfo=timezone.utc) if latest and latest.occurred_at.tzinfo is None else latest.occurred_at if latest else None
    if latest and latest.target_key == key and timedelta(0) <= at - previous_at <= REPEAT_WINDOW:
        latest.occurred_at = at
        for field, value in values.items():
            setattr(latest, field, value)
    else:
        db.add(WebsiteBrowsingEvent(user_id=user_id, target_key=key, occurred_at=at, **values))
    db.flush()
    expired = list(db.scalars(select(WebsiteBrowsingEvent.id).where(WebsiteBrowsingEvent.user_id == user_id)
                             .order_by(WebsiteBrowsingEvent.occurred_at.desc(), WebsiteBrowsingEvent.id.desc()).offset(LIMIT)))
    if expired:
        db.execute(delete(WebsiteBrowsingEvent).where(WebsiteBrowsingEvent.user_id == user_id, WebsiteBrowsingEvent.id.in_(expired)))


def recent_views(db, user_id):
    rows = db.scalars(select(WebsiteBrowsingEvent).where(WebsiteBrowsingEvent.user_id == user_id)
                      .order_by(WebsiteBrowsingEvent.occurred_at.desc(), WebsiteBrowsingEvent.id.desc()).limit(LIMIT))
    return [dict(id=row.id, kind=row.kind, kind_label=KINDS[row.kind], item_id=row.item_id,
                 transport_label=TRANSPORTS.get(row.transport, ""), title=row.title,
                 scope_label={"domestic": "داخلی", "international": "خارجی"}.get(row.scope, ""),
                 origin=row.origin, destination=row.destination, occurred_at=timestamp(row.occurred_at)) for row in rows]


def register_browsing_history(app):
    @app.post("/internal/customer/browsing-history", status_code=204)
    def add_view(request: Request, data: BrowsingInput, db=Depends(session, scope="function")):
        identifier = bridge_customer(request)
        try:
            identifier = str(UUID(identifier))
            version = int(request.headers.get("x-customer-session-version", ""))
            if version < 0: raise ValueError()
        except ValueError:
            raise HTTPException(401, "هویت کاربر معتبر نیست.")
        # Select only identity metadata; never load password hashes or create sales customers.
        account = db.execute(select(WebsiteUser.id, WebsiteUser.session_version).where(WebsiteUser.id == identifier).with_for_update()).first()
        if not account or account.session_version != version:
            raise HTTPException(401, "حساب یا نشست کاربر معتبر نیست.")
        record_view(db, identifier, snapshot(db, data))
        return Response(status_code=204)

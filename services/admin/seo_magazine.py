"""Brand-scoped SEO service and the published magazine projection."""
from datetime import datetime, timezone
from hashlib import sha256
import hmac
import json
import os
import re
from typing import Annotated, Any, Literal
from urllib.parse import quote, unquote, urlsplit
from uuid import uuid4

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator
from sqlalchemy import DateTime, Integer, JSON, String, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Mapped, Session, mapped_column

from .avina_catalog import SITE, Snapshot, current_tours
from .db import Base, session
from .readable_record_path import record_path

router = APIRouter()
ORIGIN = "https://ghestiroo.ir"

class Article(Base):
    __tablename__ = "seo_articles"
    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    slug: Mapped[str] = mapped_column(String(160), unique=True)
    version: Mapped[int] = mapped_column(Integer)
    state: Mapped[str] = mapped_column(String(12), index=True)
    content: Mapped[dict] = mapped_column(JSON)
    modified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

class Receipt(Base):
    __tablename__ = "seo_article_changes"
    request_id: Mapped[str] = mapped_column(String(128), primary_key=True)
    fingerprint: Mapped[str] = mapped_column(String(64))
    resource_id: Mapped[str | None] = mapped_column(String(128), index=True)
    before: Mapped[dict | None] = mapped_column(JSON)
    result: Mapped[dict | None] = mapped_column(JSON)

class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)

class Link(Contract):
    label: str = Field(min_length=1, max_length=240)
    href: str = Field(min_length=1, max_length=1800)

    @field_validator("href")
    @classmethod
    def internal_link(cls, value):
        parsed = urlsplit(value)
        decoded = unquote(value)
        if (not value.startswith("/") or decoded.startswith("//") or "\\" in decoded
                or parsed.netloc or parsed.scheme or any(ord(ch) < 32 for ch in decoded)):
            raise ValueError("Expected a site-local absolute path")
        return value

class Content(Contract):
    kind: Literal["article"] = "article"
    title: str = Field(min_length=1, max_length=240)
    slug: str = Field(min_length=1, max_length=160)
    summary: str = Field(default="", max_length=2400)
    body: str = Field(min_length=1, max_length=120000)
    author: str = Field(default="تحریریه قسطی‌رو", min_length=1, max_length=180)
    metaTitle: str = Field(default="", max_length=240)
    metaDescription: str = Field(default="", max_length=2400)
    links: list[Link] = Field(default_factory=list, max_length=100)

    @field_validator("slug")
    @classmethod
    def stable_slug(cls, value):
        if not re.fullmatch(r"[\w]+(?:-[\w]+)*", value):
            raise ValueError("Expected a single hyphenated slug")
        return value

class Command(Contract):
    site: Literal["ghestiroo"]
    requestId: str | None = Field(default=None, min_length=1, max_length=128)
    resourceId: str | None = Field(default=None, min_length=1, max_length=128)
    expectedVersion: str | None = Field(default=None, max_length=128)
    data: dict[str, Any] = Field(default_factory=dict)

def authorize(authorization: Annotated[str | None, Header()] = None):
    token = os.environ.get("SEO_SERVICE_TOKEN", "")
    if len(token) < 32:
        raise HTTPException(503, "SEO service is not configured")
    if not hmac.compare_digest((authorization or "").encode(), ("Bearer " + token).encode()):
        raise HTTPException(401, "Service credential required")

def article_record(row):
    return {"resourceId": row.id, "version": str(row.version),
            "url": ORIGIN + "/articles/" + quote(row.slug, safe=""),
            "data": {**row.content, "state": row.state}}

def require_article(db, identifier):
    row = db.get(Article, identifier) if identifier else None
    if row is None:
        raise HTTPException(404, "Article not found")
    return row

def inventory(db, cursor):
    if not isinstance(cursor, str) or len(cursor) > 128:
        raise HTTPException(422, "Invalid cursor")
    rows = db.scalars(select(Article).where(Article.id > cursor).order_by(Article.id).limit(101)).all()
    return {"items": [article_record(row) for row in rows[:100]],
            "nextCursor": rows[99].id if len(rows) > 100 else None}

def catalog_context(db, cmd):
    snapshot = db.get(Snapshot, SITE)
    if not snapshot:
        raise HTTPException(503, "No local catalog revision received")
    products = {}
    for tour in current_tours(snapshot):
        periods = [p for p in tour["periods"] if not p.get("preview")]
        if not periods:
            continue
        if cmd.resourceId and cmd.resourceId != tour["id"] and not any(
                p.get("resourceId") == cmd.resourceId or p.get("publicationId") == cmd.resourceId for p in periods):
            continue
        path = record_path("tours", tour["id"], tour["title"], tour.get("englishName"))
        # One public package can contain several deliveries/departures.
        product = products.setdefault(tour["id"], {"id": tour["id"], "kind": tour["kind"],
            "url": ORIGIN + path, "title": tour["title"], "summary": tour["summary"], "salesStopped": True})
        product["salesStopped"] &= all(bool(p.get("stopped")) for p in periods)
    if cmd.resourceId and not products:
        raise HTTPException(404, "Published catalog entry not found")
    cursor = cmd.data.get("cursor") or ""
    if not isinstance(cursor, str):
        raise HTTPException(422, "Invalid cursor")
    ids = sorted(key for key in products if key > cursor)
    received_at = snapshot.received_at
    if received_at.tzinfo is None:
        received_at = received_at.replace(tzinfo=timezone.utc)
    return {"resourceId": cmd.resourceId or "catalog", "url": ORIGIN + "/tours", "version": str(snapshot.revision),
            "data": {"site": SITE, "revision": str(snapshot.revision), "receivedAt": received_at.isoformat(),
                     "products": [products[key] for key in ids[:100]],
                     "nextCursor": ids[99] if len(ids) > 100 else None}}

def content_fields(values):
    try:
        return Content.model_validate(values).model_dump()
    except ValidationError as error:
        raise HTTPException(422, "Invalid article fields: " + ", ".join(
            ".".join(map(str, issue["loc"])) for issue in error.errors())) from error

def claim(db, cmd, operation):
    if not cmd.requestId:
        raise HTTPException(422, "requestId required")
    fingerprint = sha256(json.dumps([operation,cmd.model_dump()], sort_keys=True,
                                    separators=(",", ":"), ensure_ascii=False).encode()).hexdigest()
    insert = sqlite_insert if db.get_bind().dialect.name == "sqlite" else pg_insert
    table = Receipt.__table__
    inserted = db.execute(insert(table).values(request_id=cmd.requestId, fingerprint=fingerprint)
        .on_conflict_do_nothing(index_elements=[table.c.request_id]).returning(table.c.request_id)).scalar_one_or_none()
    receipt = db.get(Receipt, cmd.requestId)
    if not inserted and receipt.fingerprint != fingerprint:
        raise HTTPException(409, "requestId already used for a different operation")
    return receipt

def change(db, operation, cmd):
    receipt = claim(db, cmd, operation)
    if receipt.result is not None:
        return receipt.result
    now = datetime.now(timezone.utc)
    values = dict(cmd.data)
    requested_state = values.pop("state", None)
    if operation == "draft":
        if cmd.expectedVersion or requested_state not in (None, "draft"):
            raise HTTPException(422, "Draft creation requires draft state and no base version")
        if "slug" not in values:
            title = values.get("title", "")
            if isinstance(title, str):
                values["slug"] = re.sub(r"[^\w]+", "-", title.lower()).strip("-")[:160].rstrip("-")
        content = content_fields(values)
        row = Article(id=cmd.resourceId or uuid4().hex, version=1, state="draft", content=content,
                      slug=content["slug"], modified_at=now)
        db.add(row)
        db.flush()
    else:
        row = require_article(db, cmd.resourceId)
        if cmd.expectedVersion != str(row.version):
            raise HTTPException(409, "Current version does not match expectedVersion")
        before = {"content": row.content, "state": row.state}
        state, content = row.state, row.content
        if operation == "publish":
            if values or requested_state not in (None, "published"):
                raise HTTPException(422, "Publish the reviewed version without new content")
            state = "published"
        elif operation == "update":
            if requested_state not in (None, state):
                raise HTTPException(422, "Cannot change publication state via update")
            content = content_fields({**content, **values})
            if content["slug"] != row.slug:
                raise HTTPException(422, "Article slug is immutable")
        else:
            change_id = values.pop("changeId", None)
            if change_id is not None and (not isinstance(change_id, str) or not change_id):
                raise HTTPException(422, "Invalid changeId")
            if values or requested_state is not None:
                raise HTTPException(422, "Rollback targets the current version")
            previous = db.scalar(select(Receipt).where(Receipt.resource_id == row.id,
                Receipt.result["version"].as_string() == str(row.version)))
            if previous is None or previous.before is None or (change_id and previous.request_id != change_id):
                raise HTTPException(409, "No previous article version")
            content, state = previous.before["content"], previous.before["state"]
        receipt.before = before
        # Compare-and-swap is authoritative even when two workers read the same initial row.
        count = db.execute(update(Article).where(Article.id == row.id, Article.version == row.version)
            .values(content=content, state=state, modified_at=now, version=row.version+1)
            .execution_options(synchronize_session=False)).rowcount
        if count != 1:
            raise HTTPException(409, "Article changed concurrently")
        db.refresh(row)
    result = article_record(row)
    receipt.resource_id = row.id
    receipt.result = result
    db.flush()
    return result

@router.post("/internal/seo/{operation}", dependencies=[Depends(authorize)])
def seo_operation(operation: Literal["inventory","context","read","receipt","draft","publish","update","rollback"],
                  cmd: Command, db: Session = Depends(session, scope="function")):
    if operation == "inventory":
        return inventory(db, cmd.data.get("cursor") or "")
    if operation == "read":
        return article_record(require_article(db, cmd.resourceId))
    if operation == "receipt":
        if not cmd.requestId:
            raise HTTPException(422, "requestId required")
        receipt = db.get(Receipt, cmd.requestId)
        if receipt is None or receipt.result is None:
            raise HTTPException(404, "Change not recorded")
        return receipt.result
    if operation == "context":
        return catalog_context(db, cmd)
    return change(db, operation, cmd)

@router.get("/internal/public-magazine")
def public_magazine(after: Annotated[str, Query(max_length=128)] = "", db: Session = Depends(session, scope="function")):
    rows = db.scalars(select(Article).where(Article.state == "published", Article.id > after)
                      .order_by(Article.id).limit(101)).all()
    return {"items": [{"slug": row.slug, "title": row.content["title"], "summary": row.content["summary"],
                       "updatedAt": row.modified_at} for row in rows[:100]],
            "nextCursor": rows[99].id if len(rows) > 100 else None}

@router.get("/internal/public-magazine/{slug}")
def public_article(slug: str, db: Session = Depends(session, scope="function")):
    row = db.scalar(select(Article).where(Article.state == "published", Article.slug == slug))
    if row is None:
        raise HTTPException(404)
    return {**row.content, "updatedAt": row.modified_at}

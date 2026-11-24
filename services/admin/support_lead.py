"""Keep anonymous support identity in a signed event until Avina acknowledges it."""
import hashlib
import hmac
import json
import os
import re
from collections import deque
from datetime import datetime, timezone
from time import monotonic, time
from uuid import uuid4

import httpx
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, ValidationError

router = APIRouter(prefix="/internal/support")
TARGET = "https://avinaofficial.ir/api/v1/site-commerce/ghestiroo/support-lead"
BODY_LIMIT = 2048
TOKEN_PATTERN = r"([a-f0-9]{32})\.([0-9]{10})\.([a-f0-9]{64})"
DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
ATTEMPT_WINDOW = 600
ATTEMPT_LIMIT = 300
PHONE_LIMIT = 12
attempts = deque(maxlen=ATTEMPT_LIMIT)


class Identity(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)
    fullName: str = Field(min_length=1, max_length=150, pattern=r"^[^\x00-\x1f\x7f]+$")
    phone: str = Field(min_length=1, max_length=40)


class Submission(Identity):
    token: str = Field(pattern=f"^{TOKEN_PATTERN}$")


async def read_identity(request, model):
    expected = os.getenv("ADMIN_BRIDGE_SECRET", "")
    actual = request.headers.get("authorization", "")
    if len(expected) < 32 or not hmac.compare_digest(actual.encode(), f"Bearer {expected}".encode()):
        raise HTTPException(401)
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > BODY_LIMIT:
            raise HTTPException(413)
        body.extend(chunk)
    try:
        identity = model.model_validate_json(body)
    except ValidationError as error:
        raise HTTPException(422) from error
    phone = re.sub(r"[\s-]", "", identity.phone.translate(DIGITS))
    phone = re.sub(r"^(?:\+98|0098|98)(?=9)", "0", phone)
    if not re.fullmatch(r"09[0-9]{9}", phone):
        raise HTTPException(422)
    secret = os.getenv("GHESTIROO_CATALOG_WEBHOOK_SECRET", "")
    if len(secret) < 32:
        raise HTTPException(503)
    identity.phone = phone
    return identity, secret.encode()


def signature(secret, data):
    return hmac.new(secret, data, hashlib.sha256).hexdigest()


def event_signature(secret, event, identity):
    values = json.dumps([event, identity.fullName, identity.phone], ensure_ascii=False, separators=(",", ":"))
    return signature(secret, f"support-event.v1.ghestiroo.{values}".encode())


def allow_forward(secret, phone):
    now = monotonic()
    key = signature(secret, f"support-limit.v1.ghestiroo.{phone}".encode())
    while attempts and attempts[0][0] <= now - ATTEMPT_WINDOW:
        attempts.popleft()
    if len(attempts) >= ATTEMPT_LIMIT or sum(stored == key for _, stored in attempts) >= PHONE_LIMIT:
        raise HTTPException(429)
    attempts.append((now, key))


@router.post("/event")
async def prepare_event(request: Request):
    identity, secret = await read_identity(request, Identity)
    event = f"{uuid4().hex}.{int(time())}"
    return {"token": f"{event}.{event_signature(secret, event, identity)}"}


@router.post("/lead")
async def deliver_lead(request: Request):
    identity, secret = await read_identity(request, Submission)
    question_id, taken_at, supplied = identity.token.split(".")
    event = f"{question_id}.{taken_at}"
    if not hmac.compare_digest(supplied, event_signature(secret, event, identity)):
        raise HTTPException(422)
    allow_forward(secret, identity.phone)
    asked_at = datetime.fromtimestamp(int(taken_at), timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    body = json.dumps({"questionId": question_id, "fullName": identity.fullName, "phone": identity.phone,
                       "askedAt": asked_at}, ensure_ascii=False, separators=(",", ":")).encode()
    stamp = str(int(time()))
    headers = {"Content-Type": "application/json", "x-erp-timestamp": stamp,
               "x-erp-signature": signature(secret, f"support-lead.v1.ghestiroo.{stamp}.".encode() + body)}
    try:
        async with httpx.AsyncClient(timeout=7, follow_redirects=False) as client:
            async with client.stream("POST", TARGET, content=body, headers=headers) as upstream:
                if not upstream.is_success:
                    raise HTTPException(503)
    except httpx.HTTPError as error:
        raise HTTPException(503) from error
    return Response(status_code=204)

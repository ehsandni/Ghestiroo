"""One Avina support conversation per authenticated customer account."""

import os
from datetime import UTC, datetime
from hashlib import sha256
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from .avina_orders import Avina
from .security import bridge_customer

router = APIRouter(prefix="/internal/avina/support")


class Reply(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    key: UUID
    text: str = Field(min_length=2, max_length=2000)


def account_ticket(request: Request) -> str:
    if os.getenv("AVINA_SUPPORT_SYNC_ENABLED") != "true":
        raise HTTPException(404)
    account = bridge_customer(request)
    return f"support-{sha256(account.encode()).hexdigest()}"


@router.get("")
def read_support(request: Request):
    ticket = account_ticket(request)
    with Avina() as erp:
        return erp.call("GET", f"{ticket}/conversation", missing_ok=True, support=True)


@router.post("")
def send_support(reply: Reply, request: Request):
    ticket = account_ticket(request)
    now = datetime.now(UTC).isoformat()
    with Avina() as erp:
        current = erp.call(
            "GET", f"{ticket}/conversation", missing_ok=True, support=True
        )
        if current is None:
            try:
                erp.call(
                    "POST",
                    "",
                    {
                        "externalId": ticket,
                        "subject": "درخواست پشتیبانی قسطی‌رو",
                        "description": "گفت‌وگوی مشتری از پنل حساب کاربری",
                        "occurredAt": now,
                    },
                    support=True,
                )
            except HTTPException as error:
                if error.status_code != 409:
                    raise
                current = erp.call(
                    "GET", f"{ticket}/conversation", missing_ok=True, support=True
                )
                if current is None:
                    raise
        erp.call(
            "POST",
            f"{ticket}/comments",
            {
                "externalCommentId": str(reply.key),
                "text": reply.text,
                "occurredAt": now,
            },
            support=True,
        )
        return erp.call("GET", f"{ticket}/conversation", support=True)

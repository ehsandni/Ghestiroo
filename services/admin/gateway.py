"""Real payment-provider boundary. Demo payments use a separate, opt-in operation.

Future adapters must create idempotently using merchant_order_id, verify through
the provider's authenticated server API, and normalize money to integer IRT.
Browser callback parameters are hints only and must never construct Verification.
The eventual provider callback route must call verify_attempt below, not accept
payment status/amount from the browser or the customer finance bridge.
"""
import hashlib
import re
from dataclasses import dataclass
from datetime import timedelta, timezone
from typing import Protocol
from urllib.parse import urlsplit

from fastapi import HTTPException
from sqlalchemy import select, text
from .models import GatewayAttempt, Payment, now
from .finance import audit, deposited, fail, is_checkout_case, lock_case, notify, payment_kind, payment_received

UNAVAILABLE = "درگاه پرداخت هنوز متصل نشده است. پس از فعال‌سازی درگاه می‌توانید پرداخت این خرید را انجام دهید."


@dataclass(frozen=True)
class PaymentSession:
    authority: str
    redirect_url: str


@dataclass(frozen=True)
class Verification:
    paid: bool
    merchant_order_id: str
    authority: str
    amount: int
    currency: str
    reference: str


class Provider(Protocol):
    name: str
    available: bool

    async def create(self, *, merchant_order_id: str, amount: int, currency: str) -> PaymentSession: ...
    async def verify(self, *, merchant_order_id: str, authority: str) -> Verification: ...
    def allows_redirect(self, url: str) -> bool: ...


class UnavailableProvider:
    name = "unconfigured"
    available = False

    async def create(self, **kwargs):
        raise HTTPException(503, UNAVAILABLE)

    async def verify(self, **kwargs):
        raise HTTPException(503, UNAVAILABLE)

    def allows_redirect(self, url):
        return False


def get_provider() -> Provider:
    # An integration must explicitly provide an audited adapter. Demo actions
    # never replace this provider, and customer input never selects an adapter.
    return UnavailableProvider()


def metadata():
    from .demo_payments import enabled
    provider = get_provider()
    return dict(available=provider.available, reason="" if provider.available else UNAVAILABLE, demo_available=enabled())


def aware(value):
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


async def start_payment(db, case, submission_key, actor):
    # Caller owns and locks the case; re-lock so other server callers are safe.
    case = lock_case(db, case.id)
    if not is_checkout_case(case): fail("این پرونده از مسیر پرداخت خرید جدید استفاده نمی‌کند.")
    if not case.checkout_snapshot.get("accepted_at") or case.checkout_snapshot.get("awaiting_consent"):
        fail("ابتدا خلاصه و شرایط خرید را تأیید کنید.")
    if not isinstance(submission_key, str) or not re.fullmatch(r"[A-Za-z0-9-]{16,64}", submission_key):
        fail("شناسه تلاش پرداخت معتبر نیست.")
    from .booking_review import passengers_before_payment
    passengers_before_payment(db, case)
    provider = get_provider()
    if not provider.available: raise HTTPException(503, UNAVAILABLE)
    if case.state not in {"awaiting_deposit", "awaiting_payment"} or deposited(db, case):
        fail("مرحله پیش‌پرداخت این خرید بسته است.")
    if db.scalar(select(GatewayAttempt.id).where(GatewayAttempt.case_id == case.id, GatewayAttempt.status == "review").limit(1)):
        raise HTTPException(409, "یک پرداخت این سفارش نیازمند بررسی مالی است؛ پیش از پرداخت دوباره با پشتیبانی تماس بگیرید.")
    existing = db.scalar(select(GatewayAttempt).where(GatewayAttempt.case_id == case.id, GatewayAttempt.submission_key == submission_key))
    if existing:
        if existing.status == "pending" and aware(existing.expires_at) > now():
            return dict(ok=True, attempt_id=existing.id, redirect_url=existing.redirect_url)
        raise HTTPException(409, "این تلاش پرداخت تعیین تکلیف شده؛ وضعیت سفارش را تازه کنید.")
    pending = db.scalar(select(GatewayAttempt).where(GatewayAttempt.case_id == case.id, GatewayAttempt.status.in_(["pending", "created"])).order_by(GatewayAttempt.created_at.desc()))
    if pending:
        if pending.status == "pending" and aware(pending.expires_at) > now():
            return dict(ok=True, attempt_id=pending.id, redirect_url=pending.redirect_url)
        raise HTTPException(409, "نتیجه تلاش قبلی پرداخت هنوز مشخص نیست؛ پیش از پرداخت دوباره، وضعیت آن باید بررسی شود.")
    # Deterministic order ID lets an adapter safely retry after a lost response
    # or DB rollback, without creating a second remote payment intent.
    identifier = hashlib.sha256((case.id + ":" + submission_key).encode()).hexdigest()[:32]
    item = GatewayAttempt(id=identifier, case_id=case.id, submission_key=submission_key,
        provider=provider.name, amount=case.down_payment, currency="IRT", expires_at=now()+timedelta(minutes=30))
    db.add(item); db.flush()
    session = await provider.create(merchant_order_id=item.id, amount=item.amount, currency=item.currency)
    url = urlsplit(session.redirect_url)
    if not session.authority or len(session.authority) > 160 or url.scheme != "https" or not url.netloc or url.username or url.password or not provider.allows_redirect(session.redirect_url):
        raise HTTPException(502, "پاسخ درگاه معتبر نیست؛ دوباره تلاش کنید.")
    item.authority = session.authority
    item.redirect_url = session.redirect_url
    item.status = "pending"
    audit(db, actor, "gateway.started", case.id, "attempt="+item.id)
    return dict(ok=True, attempt_id=item.id, redirect_url=item.redirect_url)


async def verify_attempt(db, attempt_id, authority):
    """Server-only hook for a future real provider callback; never trusts return status.

    Returns pending/review instead of raising after verified monetary exceptions,
    so the caller's transaction durably records reconciliation work.
    """
    existing = db.get(GatewayAttempt, attempt_id)
    if not existing: raise HTTPException(404, "تلاش پرداخت پیدا نشد.")
    case = lock_case(db, existing.case_id)
    item = db.scalar(select(GatewayAttempt).where(GatewayAttempt.id == attempt_id).with_for_update().execution_options(populate_existing=True))
    if not isinstance(authority, str) or authority != item.authority:
        raise HTTPException(400, "شناسه بازگشت درگاه معتبر نیست.")
    if item.status == "verified": return dict(ok=True, status="verified", case_id=case.id)
    if item.status == "review": return dict(ok=False, status="review", case_id=case.id)
    provider = get_provider()
    if not provider.available or provider.name != item.provider: raise HTTPException(503, UNAVAILABLE)
    result = await provider.verify(merchant_order_id=item.id, authority=item.authority)
    if result.paid is not True:
        item.status = "failed"
        item.failure_reason = "وصول وجه از سوی درگاه تأیید نشد."
        audit(db, "gateway:"+provider.name, "gateway.failed", case.id, "attempt="+item.id)
        return dict(ok=False, status="failed", case_id=case.id)
    valid = (result.merchant_order_id == item.id and result.authority == item.authority
             and type(result.amount) is int and result.amount == item.amount == case.down_payment
             and result.currency == item.currency == "IRT"
             and isinstance(result.reference, str) and 1 <= len(result.reference) <= 160
             and is_checkout_case(case) and case.state in {"awaiting_deposit", "awaiting_payment"} and deposited(db, case) == 0)
    # Serialize the same bank receipt across DIFFERENT cases, not just retries
    # of one case. The unique constraint remains a final database backstop.
    if isinstance(result.reference, str) and result.reference and db.bind.dialect.name == "postgresql":
        key = int.from_bytes(hashlib.sha256((item.provider + ":" + result.reference).encode()).digest()[:8], "big", signed=True)
        db.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": key})
    duplicate = db.scalar(select(GatewayAttempt.id).where(GatewayAttempt.provider == item.provider, GatewayAttempt.reference == result.reference, GatewayAttempt.id != item.id)) if isinstance(result.reference, str) and result.reference else None
    if not valid or duplicate:
        item.status = "review"
        item.failure_reason = "مغایرت شناسه، مبلغ، ارز یا وضعیت سفارش؛ نیازمند تطبیق مالی و در صورت لزوم استرداد."
        audit(db, "gateway:"+provider.name, "gateway.reconciliation_required", case.id, "attempt="+item.id)
        notify(db, case, "نتیجه پرداخت نیازمند بررسی مالی است؛ از پرداخت دوباره خودداری کنید و با پشتیبانی تماس بگیرید.")
        return dict(ok=False, status="review", case_id=case.id)
    payment = Payment(case_id=case.id, kind=payment_kind(case), amount=item.amount,
        reference="gateway:"+item.id, status="approved", approved_at=now(), note="وصول وجه با استعلام مستقیم از درگاه تأیید شد.")
    db.add(payment); db.flush()
    item.reference = result.reference
    item.payment_id = payment.id
    item.verified_at = now()
    item.status = "verified"
    item.failure_reason = ""
    payment_received(db, case)
    audit(db, "gateway:"+provider.name, "gateway.verified", case.id, "attempt="+item.id+"; payment="+payment.id)
    return dict(ok=True, status="verified", case_id=case.id)

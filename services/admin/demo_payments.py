"""Explicit, reversible configuration for demos; never pretends to verify a bank."""
import hashlib
import os
from fastapi import HTTPException
from sqlalchemy import select
from .models import GatewayAttempt, Payment, now
from .finance import audit, deposited, fail, is_checkout_case, lock_case, notify, payment_kind, payment_received

DEMO_NOTE = "آزمایشی؛ بدون انتقال وجه. این ثبت، تأیید بانک یا وصول واقعی نیست."


def enabled():
    from .gateway import get_provider
    # A configured real provider takes precedence, even if an old demo flag remains.
    return os.getenv("ADMIN_DEMO_PAYMENTS", "false") == "true" and not get_provider().available


def simulate_deposit(db, case, actor, accepted):
    if not enabled():
        raise HTTPException(404, "پرداخت آزمایشی فعال نیست.")
    if accepted != "yes":
        fail("آزمایشی بودن پرداخت و عدم انتقال وجه را تأیید کنید.")
    case = lock_case(db, case.id)
    if not is_checkout_case(case) or not case.checkout_snapshot.get("accepted_at") or case.checkout_snapshot.get("awaiting_consent"):
        fail("ابتدا مشتری باید شرایط خرید را تأیید کند.")
    from .booking_review import passengers_before_payment
    passengers_before_payment(db, case)
    identifier = hashlib.sha256(("demo-deposit:"+case.id).encode()).hexdigest()[:32]
    existing = db.get(GatewayAttempt, identifier)
    if existing and existing.status == "simulated" and existing.payment_id:
        return dict(ok=True, demo=True, attempt_id=existing.id, case_id=case.id)
    if case.state not in {"awaiting_deposit", "awaiting_payment"} or deposited(db, case):
        fail("مرحله پیش‌پرداخت این پرونده بسته است.")
    if db.scalar(select(GatewayAttempt.id).where(GatewayAttempt.case_id == case.id, GatewayAttempt.status != "failed").limit(1)):
        fail("تلاش پرداخت تعیین‌تکلیف‌نشده وجود دارد؛ ابتدا نتیجه آن را بررسی کنید.")
    if db.scalar(select(Payment.id).where(Payment.case_id == case.id, Payment.kind == payment_kind(case)).limit(1)):
        fail("این پرونده سابقه پیش‌پرداخت دارد؛ امکان تبدیل آن به پرداخت آزمایشی نیست.")
    stamp = now()
    payment = Payment(case_id=case.id, kind=payment_kind(case), amount=case.down_payment,
                      reference="demo:"+identifier, status="approved", approved_at=stamp, note=DEMO_NOTE)
    db.add(payment); db.flush()
    # Distinct provider AND status keep this out of actual bank verification records.
    attempt = GatewayAttempt(id=identifier, case_id=case.id, submission_key="demo-deposit-"+case.id,
        provider="demo", amount=case.down_payment, currency="IRT", status="simulated",
        reference="DEMO-"+identifier, expires_at=stamp, payment_id=payment.id)
    db.add(attempt)
    case.checkout_snapshot = {**case.checkout_snapshot, "demo_payment": True, "demo_payment_at": stamp.isoformat()}
    payment_received(db, case)
    audit(db, actor, "demo."+payment_kind(case)+".simulated", case.id, DEMO_NOTE+" attempt="+identifier)
    notify(db, case, "پرداخت آزمایشی ثبت شد؛ هیچ وجهی منتقل نشده است. ادامه مراحل از پرونده خرید قابل پیگیری است.")
    return dict(ok=True, demo=True, attempt_id=identifier, case_id=case.id)

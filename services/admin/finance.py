import calendar
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo
from fastapi import HTTPException
from sqlalchemy import select, func, and_, or_
from .models import Case, Payment, GatewayAttempt, Guarantee, Installment, Allocation, Activity, Notification, Refund, now

def fail(message): raise HTTPException(400, message)

INSTALLMENT_MONTHS = (3, 4, 6, 9, 12)

def is_cash_case(case):
    return case.payment_mode == "cash"

def payment_kind(case):
    return "full" if is_cash_case(case) else "deposit"

def payment_received(db, case):
    """A verified payment advances to the appropriate, irreversible review stage."""
    case.state = "cash_review" if is_cash_case(case) else "awaiting_guarantee"
    notify(db, case, "پرداخت کامل ثبت شد؛ خرید نقدی منتظر بررسی مالی و صدور است." if is_cash_case(case) else "پیش‌پرداخت تأیید شد. اکنون اطلاعات و تصویر چک ضمانت را بارگذاری کنید.")

def is_checkout_case(case):
    return isinstance(case.checkout_snapshot, dict) and case.checkout_snapshot.get("version") == 1


def is_demo_case(case):
    return is_checkout_case(case) and case.checkout_snapshot.get("demo_payment") is True


def credited_attempt(attempt, case):
    return (attempt.status == "verified" and attempt.provider != "demo" or
            is_demo_case(case) and attempt.provider == "demo" and attempt.status == "simulated")

def month_after(day, offset=1):
    month = day.month - 1 + offset
    year, month = day.year + month // 12, month % 12 + 1
    return date(year, month, min(day.day, calendar.monthrange(year, month)[1]))

def create_installments(db, case):
    """Called only inside the locked activation transaction, once per case."""
    if is_cash_case(case): fail("خرید نقدی برنامه اقساط ندارد.")
    if db.scalar(select(Installment.id).where(Installment.case_id == case.id).limit(1)):
        fail("برنامه اقساط این پرونده قبلاً فعال شده است.")
    amount = case.total - case.down_payment + case.fee
    if amount < case.months or case.months <= 0: fail("برنامه اقساط معتبر نیست.")
    regular, extra = divmod(amount, case.months)
    for n in range(case.months):
        db.add(Installment(case_id=case.id, number=n+1, due=month_after(case.first_due, n),
                           amount=regular+(extra if n == case.months-1 else 0)))

def activate_checkout(db, user, case):
    if is_cash_case(case): fail("خرید نقدی از مسیر تأیید پرداخت کامل انجام می‌شود.")
    from .catalog import PERMISSIONS
    if "approve" not in PERMISSIONS.get(user.role, set()):
        raise HTTPException(403, "تأیید نهایی خرید به دسترسی تأیید مالی نیاز دارد.")
    from .booking_review import final_review_required
    final_review_required(case)
    snapshot = case.checkout_snapshot
    if snapshot.get("first_due_rule") != "one_calendar_month_after_guarantee_approval":
        fail("قاعده سررسید این خرید ثبت نشده است.")
    try:
        accepted = datetime.fromisoformat(snapshot["accepted_at"])
        if accepted.tzinfo is None: accepted = accepted.replace(tzinfo=timezone.utc)
    except (ValueError, KeyError, TypeError): fail("پذیرش شرایط خرید ثبت نشده است.")
    activation = now()
    if accepted > activation: fail("زمان پذیرش شرایط خرید معتبر نیست.")
    case.first_due = month_after(activation.astimezone(ZoneInfo("Asia/Tehran")).date())
    create_installments(db, case)
    case.financial_approved_by = user.id
    case.contract_accepted_at = accepted
    case.activated_at = activation
    case.state = "contracted"
    audit(db, user.username, "checkout.activated", case.id, "تأیید ضمانت و فعال‌سازی اقساط؛ اولین سررسید یک ماه پس از تأیید.")
    notify(db, case, "چک ضمانت تأیید و خرید به اقساط من منتقل شد. برنامه سررسیدها در حساب شما قابل مشاهده است؛ صدور سند سفر جداگانه پیگیری می‌شود.")

def installment_quote(cash, deposit_bps=3000, interest_bps=600, upfront_extra=0, final_down=None, final_monthly=None, *, months=12, use_rounded_balance=False):
    """Integer money, round-half-up, simple interest on the ORIGINAL balance.

    One group quotation is calculated once. The monthly amount uses the exact
    unrounded balance ratio: P * (1 - deposit) * (1 + rate * months) / months.
    Existing callers retain the twelve-month default.
    This does not alter existing contracts or their settlement schedule.
    """
    if any(type(n) is not int for n in (cash, deposit_bps, interest_bps, upfront_extra, months)):
        fail("مبلغ و پارامتر مالی باید عدد صحیح باشند.")
    if months not in INSTALLMENT_MONTHS: fail("مدت اقساط معتبر نیست.")
    if not 0 <= cash <= 9_000_000_000_000 or not 0 <= upfront_extra <= 9_000_000_000_000 or not 1 <= deposit_bps <= 10000 or not 0 <= interest_bps <= 10000:
        fail("پارامتر مالی خارج از محدوده مجاز است.")
    def rounded(numerator, denominator): return (2 * numerator + denominator) // (2 * denominator)
    down = rounded(cash * deposit_bps, 10000)
    # Bus plans charge interest on the actual remainder after the rounded deposit.
    # Preserve the original ratio calculation for existing flight/train callers.
    balance_ratio = (cash-down)*10000 if use_rounded_balance else cash*(10000-deposit_bps)
    monthly = rounded(balance_ratio * (10000+interest_bps*months), 10000*10000*months)
    if final_down is not None or final_monthly is not None:
        if type(final_down) is not int or type(final_monthly) is not int or final_down <= 0 or final_monthly <= 0:
            fail("مبالغ نهایی مصوب باید پیش‌پرداخت و اقساط مثبت داشته باشند.")
        down, monthly = final_down, final_monthly
    total = down + monthly * months + upfront_extra
    if total > 9_000_000_000_000: fail("جمع مبلغ از سقف مجاز بیشتر است.")
    return dict(cash=cash, down_payment=down, monthly_installment=monthly, months=months, upfront_extra=upfront_extra, total=total)

def simple_installment_quote(principal, deposit_bps=3000, interest_bps=600, months=6, upfront=0):
    """Train-specific validation and response shape over the shared quote engine."""
    if any(type(n) is not int for n in (principal, deposit_bps, interest_bps, months, upfront)) or not 0 < principal <= 9_000_000_000_000 or not 0 < deposit_bps < 10000 or not 0 <= interest_bps <= 10000 or months not in INSTALLMENT_MONTHS or not 0 <= upfront <= 9_000_000_000_000:
        fail("پارامترهای محاسبه اقساط معتبر نیست.")
    quote = installment_quote(principal, deposit_bps, interest_bps, upfront, months=months)
    if not quote["down_payment"] or not quote["monthly_installment"]:
        fail("مبلغ طرح اقساط خارج از محدوده مجاز است.")
    return dict(principal=principal, upfront_extras=upfront, down_payment=quote["down_payment"]+upfront, monthly_installment=quote["monthly_installment"], months=months, total=quote["total"], currency="IRT")

def audit(db, actor, action, target, detail=""):
    db.add(Activity(actor=actor, action=action, target=target, detail=detail))

def lock_case(db, case_id):
    case = db.scalar(select(Case).where(Case.id == case_id).with_for_update().execution_options(populate_existing=True))
    if not case: raise HTTPException(404, "پرونده پیدا نشد.")
    return case

def notify(db, case, text):
    db.add(Notification(customer_id=case.customer_id, case_id=case.id, text=text))

def deposited(db, case):
    """Credited initial payment: full cash price or the agreed installment deposit."""
    query = select(func.coalesce(func.sum(Payment.amount),0)).where(Payment.case_id == case.id,Payment.kind == payment_kind(case),Payment.status == "approved")
    if is_checkout_case(case):
        query = query.join(GatewayAttempt, GatewayAttempt.payment_id == Payment.id).where(
            or_(and_(GatewayAttempt.status == "verified", GatewayAttempt.provider != "demo"),
                and_(GatewayAttempt.status == "simulated", GatewayAttempt.provider == "demo", is_demo_case(case))),
            GatewayAttempt.case_id == case.id)
    return db.scalar(query)

def latest_guarantee(db, case):
    return db.scalar(select(Guarantee).where(Guarantee.case_id == case.id).order_by(Guarantee.revision.desc()))

def deposit_gate(db, case):
    if case.state == "cancelled" or deposited(db,case) < case.down_payment:
        if is_cash_case(case): fail("ابتدا پرداخت کامل قیمت نقدی باید از درگاه تأیید شود.")
        fail("ابتدا پرداخت کامل پیش‌پرداخت باید از درگاه تأیید شود." if is_checkout_case(case) else "ابتدا وصول کامل پیش‌پرداخت باید توسط واحد مالی تأیید شود.")

def review_payment(db, user, payment_id, decision, note):
    payment = db.get(Payment, payment_id)
    if not payment: raise HTTPException(404)
    case = lock_case(db, payment.case_id)
    db.refresh(payment)
    if is_checkout_case(case) and payment.kind in {"deposit", "full"}:
        fail("پرداخت این خرید فقط با استعلام معتبر درگاه تأیید می‌شود؛ بررسی دستی مجاز نیست.")
    if payment.status != "pending": fail("این پرداخت قبلاً تعیین تکلیف شده است.")
    if decision not in {"approved","rejected"}: fail("تصمیم نامعتبر است.")
    if not note.strip(): fail("شرح تطبیق بانکی یا علت رد را وارد کنید.")
    if case.state == "cancelled": fail("پرونده لغو شده است؛ مبلغ را از مسیر استرداد تعیین تکلیف کنید.")
    if decision == "approved" and payment.kind == "deposit" and deposited(db,case)+payment.amount > case.down_payment:
        fail("مبلغ از مانده پیش‌پرداخت بیشتر است؛ ابتدا مغایرت بانکی را تعیین تکلیف کنید.")
    if decision == "approved" and payment.kind == "installment":
        installments = list(db.scalars(select(Installment).where(Installment.case_id == case.id).order_by(Installment.number)))
        if not installments: fail("برنامهٔ اقساط فعال نشده است.")
        if payment.amount > sum(i.amount-i.paid for i in installments): fail("مبلغ از مانده اقساط بیشتر است.")
        remaining = payment.amount
        for item in installments:
            applied = min(remaining,item.amount-item.paid)
            if applied:
                item.paid += applied; remaining -= applied
                db.add(Allocation(payment_id=payment.id,installment_id=item.id,amount=applied))
        if all(i.paid == i.amount for i in installments): case.state = "settled"
    payment.status = decision; payment.note = note.strip(); payment.reviewed_by = user.id
    if decision == "approved": payment.approved_at = now()
    db.flush()
    if payment.kind == "deposit" and case.state in {"awaiting_deposit","deposit_review"}:
        pending=db.scalar(select(func.count()).select_from(Payment).where(Payment.case_id==case.id,Payment.kind=="deposit",Payment.status=="pending"))
        case.state = "awaiting_guarantee" if deposited(db,case) >= case.down_payment else ("deposit_review" if pending else "awaiting_deposit")
    audit(db,user.username,"payment."+decision,case.id,f"payment={payment.id}; amount={payment.amount}; {note}")
    notify(db,case,"پرداخت شما تأیید شد." if decision == "approved" else "پرداخت نیازمند پیگیری است: " + note)

def review_guarantee(db,user,guarantee_id,decision,note,original,registry):
    item = db.get(Guarantee,guarantee_id)
    if not item: raise HTTPException(404)
    case = lock_case(db,item.case_id); db.refresh(item)
    deposit_gate(db,case)
    if case.state not in {"guarantee_review","correction","guarantee_rejected"}: fail("پرونده در مرحله بررسی ضمانت نیست.")
    if latest_guarantee(db,case).id != item.id: fail("نسخه جدیدتری از چک وجود دارد.")
    if item.status != "pending": fail("این نسخه قبلاً بررسی شده؛ برای بررسی دوباره نسخه جدید ارسال شود.")
    if decision not in {"approved","correction","rejected"}: fail("تصمیم نامعتبر است.")
    if not note.strip(): fail("نتیجه بررسی و علت تصمیم را بنویسید.")
    if decision == "approved":
        if is_checkout_case(case):
            from .catalog import PERMISSIONS
            if "approve" not in PERMISSIONS.get(user.role, set()):
                raise HTTPException(403, "تأیید نهایی ضمانت این خرید به دسترسی تأیید مالی نیاز دارد.")
        if item.amount != case.guarantee_amount: fail("مبلغ چک با مبلغ ضمانت پرونده مطابقت ندارد.")
        if not registry: fail("تطبیق ثبت صیادی و مشخصات چک را انجام دهید.")
        if case.original_required and not original: fail("دریافت اصل چک برای این پرونده الزامی است.")
    item.status=decision; item.note=note; item.original_received=original; item.registry_checked=registry; item.reviewed_by=user.id
    if decision == "rejected": item.active_sayad=None
    case.state={"approved":"ready","correction":"correction","rejected":"guarantee_rejected"}[decision]
    audit(db,user.username,"guarantee."+decision,case.id,f"revision={item.revision}; {note}")
    if decision == "approved" and is_checkout_case(case):
        activate_checkout(db, user, case)
    else:
        notify(db,case,"چک ضمانت تأیید شد؛ پرونده منتظر تأیید نهایی مالی است." if decision == "approved" else "نتیجه بررسی ضمانت: "+note)

def approve_case(db,user,case_id):
    case=lock_case(db,case_id); deposit_gate(db,case)
    if is_cash_case(case):
        from .booking_review import final_review_required
        from .catalog import PERMISSIONS
        if "approve" not in PERMISSIONS.get(user.role, set()): raise HTTPException(403)
        if case.state != "cash_review": fail("خرید در مرحله تأیید پرداخت کامل نیست.")
        final_review_required(case)
        try: accepted = datetime.fromisoformat(case.checkout_snapshot["accepted_at"])
        except (ValueError, KeyError, TypeError): fail("پذیرش شرایط خرید ثبت نشده است.")
        case.financial_approved_by = user.id
        case.contract_accepted_at = accepted
        case.activated_at = now()
        case.state = "settled"
        audit(db, user.username, "cash.approved", case.id, "پرداخت کامل؛ بدون سود، چک و اقساط")
        notify(db, case, "خرید نقدی تسویه و تأیید شد؛ اسناد پس از بررسی مسافران توسط عملیات صادر می‌شود.")
        return
    if is_checkout_case(case): fail("تأیید نهایی این خرید هم‌زمان با تأیید چک ضمانت انجام می‌شود.")
    if case.state != "ready": fail("پرونده هنوز آماده تأیید نهایی مالی نیست.")
    guarantee=latest_guarantee(db,case)
    if not guarantee or guarantee.status != "approved" or guarantee.amount != case.guarantee_amount or not guarantee.registry_checked or (case.original_required and not guarantee.original_received):
        fail("تمام شرایط ضمانت باید تأیید شده باشند.")
    case.state="approved"; case.financial_approved_by=user.id
    audit(db,user.username,"case.financial_approval",case.id)
    notify(db,case,"تأیید نهایی مالی انجام شد. برای پذیرش قرارداد و ادامه رزرو به پرونده مراجعه کنید.")

def accept_contract(db,case,actor):
    if is_cash_case(case): fail("شرایط خرید نقدی هنگام تأیید سفارش پذیرفته شده است؛ تأیید پرداخت و صدور را پیگیری کنید.")
    if is_checkout_case(case): fail("شرایط این خرید هنگام تأیید سفارش پذیرفته شده؛ فعال‌سازی پس از تأیید چک انجام می‌شود.")
    if case.state != "approved" or not case.financial_approved_by: fail("پذیرش قرارداد فقط پس از تأیید نهایی مالی امکان‌پذیر است.")
    deposit_gate(db,case)
    guarantee=latest_guarantee(db,case)
    if not guarantee or guarantee.status != "approved": fail("ضمانت تأیید نشده است.")
    case.contract_accepted_at=now(); case.activated_at=now(); case.state="contracted"
    create_installments(db, case)
    audit(db,actor,"contract.accepted",case.id,"شرایط ثابت پرونده پذیرفته شد و برنامه اقساط فعال شد.")
    notify(db,case,"قرارداد پذیرفته شد؛ پرونده برای رزرو در کارتابل عملیات قرار گرفت.")

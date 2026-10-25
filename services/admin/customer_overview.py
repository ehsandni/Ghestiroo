"""One read model for the customer portal and the staff account view."""
from collections import defaultdict
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from sqlalchemy import select
from .models import Case, Payment, Installment, ManagedFile, Refund, Guarantee, Setting, Notification, GatewayAttempt, Allocation
from .catalog import STATES
from .journey import passenger_payload
from .finance import is_checkout_case, is_demo_case, credited_attempt, is_cash_case, payment_kind
from .gateway import metadata as gateway_metadata
from .case_presentation import service_details


def timestamp(value):
    if value is None:
        return None
    # SQLite test/legacy timestamps are naive UTC; PostgreSQL returns aware values.
    return value.replace(tzinfo=timezone.utc).isoformat() if value.tzinfo is None else value.isoformat()


def customer_overview(db, customer):
    today = datetime.now(ZoneInfo("Asia/Tehran")).date()
    summary = dict(purchases=0, cases=0, outstanding=0, overdue=0, paid=0,
                   pending_payments=0, refunded=0, pending_refunds=0, next_due=None, demo_cases=0)
    if not customer:
        return dict(cases=[], summary=summary, bank={}, notifications=[], gateway=gateway_metadata())
    cases = list(db.scalars(select(Case).where(Case.customer_id == customer.id).order_by(Case.created_at.desc(), Case.id)))
    grouped = {}
    for model in (Payment, Installment, ManagedFile, Refund, Guarantee, GatewayAttempt):
        rows = defaultdict(list)
        # Join rather than an unbounded IN list for long customer histories.
        for row in db.scalars(select(model).join(Case, model.case_id == Case.id).where(Case.customer_id == customer.id)):
            rows[row.case_id].append(row)
        grouped[model] = rows
    paid_times = defaultdict(list)
    for allocation, payment in db.execute(select(Allocation, Payment).join(Payment, Allocation.payment_id == Payment.id).join(Case, Payment.case_id == Case.id).where(Case.customer_id == customer.id, Payment.status == "approved")):
        # Legacy receipts have no approval time: submission is not payment time.
        paid_times[allocation.installment_id].append(timestamp(payment.approved_at))
    records = []
    future_due = []
    for case in cases:
        payments = sorted(grouped[Payment][case.id], key=lambda p: (p.created_at, p.id), reverse=True)
        installments = sorted(grouped[Installment][case.id], key=lambda i: i.number)
        refunds = sorted(grouped[Refund][case.id], key=lambda r: (r.created_at, r.id), reverse=True)
        guarantee = max(grouped[Guarantee][case.id], key=lambda g: g.revision, default=None)
        checkout = is_checkout_case(case)
        demo = is_demo_case(case)
        requires_confirmation = checkout and not case.checkout_snapshot.get("accepted_at")
        attempts = sorted(grouped[GatewayAttempt][case.id], key=lambda a: (a.created_at, a.id), reverse=True)
        gateway_review = any(a.status == "review" for a in attempts)
        verified_payments = {a.payment_id for a in attempts if credited_attempt(a, case)}
        cash = is_cash_case(case)
        received = sum(p.amount for p in payments if p.kind == payment_kind(case) and p.status == "approved" and (not checkout or p.id in verified_payments))
        is_unpaid = case.state != "cancelled" and (not case.financial_approved_by if cash else not installments)
        stage = ("cancelled" if case.state == "cancelled" else "confirmation" if requires_confirmation else "installments" if installments else
                 "paid" if cash and case.financial_approved_by else "deposit" if case.state in {"awaiting_deposit", "deposit_review", "awaiting_payment"} else
                 "guarantee" if case.state in {"awaiting_guarantee", "correction", "guarantee_rejected"} else "review") if checkout else "legacy"
        outstanding = sum(i.amount - i.paid for i in installments) if case.state != "cancelled" else 0
        overdue = sum(i.amount - i.paid for i in installments if i.due < today) if case.state != "cancelled" else 0
        if case.state != "cancelled" and not demo:
            future_due.extend(i.due.isoformat() for i in installments if i.amount > i.paid and i.due >= today)
        approved = sum(p.amount for p in payments if p.status == "approved")
        pending = sum(p.amount for p in payments if p.status == "pending")
        refunded = sum(r.amount for r in refunds if r.status == "paid")
        summary["demo_cases"] += int(demo)
        summary["purchases"] += int(bool(case.contract_accepted_at) and case.state != "cancelled" and not demo)
        for key, value in dict(outstanding=outstanding, overdue=overdue, paid=approved,
                               pending_payments=pending, refunded=refunded,
                               pending_refunds=sum(r.amount for r in refunds if r.status in {"pending", "approved"})).items():
            if not demo: summary[key] += value
        people = passenger_payload(db, case)
        people_ready = not (case.checkout_snapshot or {}).get("booking_flow") or people["status"] not in {"missing", "correction"}
        records.append(dict(
            id=case.id, code=case.code, title=case.title, state=case.state, state_label=STATES[case.state], payment_mode=case.payment_mode,
            buyer=dict(name=customer.name, phone=customer.phone),
            workflow="checkout_v1" if checkout else "legacy", stage=stage, is_unpaid=is_unpaid, demo=demo,
            booking_flow=bool((case.checkout_snapshot or {}).get("booking_flow")),
            requires_confirmation=requires_confirmation, request_id=case.checkout_snapshot.get("source_request_id") if checkout else None,
            checkout_snapshot=case.checkout_snapshot, activated_at=timestamp(case.activated_at),
            service_details=service_details(case),
            gateway={**gateway_metadata(), "status": "review" if gateway_review else attempts[0].status if attempts else None},
            can_pay_deposit=checkout and not requires_confirmation and case.state in {"awaiting_deposit", "awaiting_payment"} and not received and not gateway_review and people_ready,
            can_upload_guarantee=not cash and case.state in {"awaiting_guarantee", "correction", "guarantee_rejected"} and received >= case.down_payment,
            created_at=timestamp(case.created_at), contract_accepted_at=timestamp(case.contract_accepted_at),
            total=case.total, down_payment=case.down_payment, fee=case.fee, months=case.months,
            guarantee_amount=case.guarantee_amount, original_required=case.original_required, terms=case.terms,
            received=received,
            first_due=case.first_due.isoformat() if case.first_due else None, contract_accepted=bool(case.contract_accepted_at),
            booking_state=case.booking_state, guarantee_note=guarantee.note if guarantee else "",
            guarantee_status=guarantee.status if guarantee else None,
            outstanding=outstanding, overdue=overdue, approved_payments=approved, refunded=refunded,
            payments=[dict(id=p.id, kind=p.kind, amount=p.amount, status=p.status, note=p.note,
                           reference=p.reference, created_at=timestamp(p.created_at), approved_at=timestamp(p.approved_at)) for p in payments],
            installments=[dict(id=i.id, number=i.number, due=i.due.isoformat(), amount=i.amount, paid=i.paid,
                               paid_at=max(paid_times[i.id], default=None) if i.paid == i.amount and all(paid_times[i.id]) else None,
                               overdue=i.due < today and i.paid < i.amount and case.state != "cancelled") for i in installments],
            refunds=[dict(amount=r.amount, status=r.status, reason=r.reason, reference=r.reference,
                          created_at=timestamp(r.created_at)) for r in refunds],
            files=[dict(id=f.id, name=f.name) for f in grouped[ManagedFile][case.id]],
            travel_date=case.travel_date, travel_snapshot=case.travel_snapshot, passenger_submission=people))
    summary["cases"] = len(cases)
    summary["next_due"] = min(future_due, default=None)
    bank = db.get(Setting, "bank")
    notifications = list(db.scalars(select(Notification).where(Notification.customer_id == customer.id).order_by(Notification.created_at.desc()).limit(30)))
    return dict(cases=records, summary=summary, bank=bank.value if bank else {}, notifications=[n.text for n in notifications], gateway=gateway_metadata())

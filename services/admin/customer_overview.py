"""One read model for the customer portal and the staff account view."""
from collections import defaultdict
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from sqlalchemy import select
from .models import Case, Payment, Installment, ManagedFile, Refund, Guarantee, Setting, Notification
from .catalog import STATES
from .journey import passenger_payload


def timestamp(value):
    if value is None:
        return None
    # SQLite test/legacy timestamps are naive UTC; PostgreSQL returns aware values.
    return value.replace(tzinfo=timezone.utc).isoformat() if value.tzinfo is None else value.isoformat()


def customer_overview(db, customer):
    today = datetime.now(ZoneInfo("Asia/Tehran")).date()
    summary = dict(purchases=0, cases=0, outstanding=0, overdue=0, paid=0,
                   pending_payments=0, refunded=0, pending_refunds=0, next_due=None)
    if not customer:
        return dict(cases=[], summary=summary, bank={}, notifications=[])
    cases = list(db.scalars(select(Case).where(Case.customer_id == customer.id).order_by(Case.created_at.desc(), Case.id)))
    grouped = {}
    for model in (Payment, Installment, ManagedFile, Refund, Guarantee):
        rows = defaultdict(list)
        # Join rather than an unbounded IN list for long customer histories.
        for row in db.scalars(select(model).join(Case, model.case_id == Case.id).where(Case.customer_id == customer.id)):
            rows[row.case_id].append(row)
        grouped[model] = rows
    records = []
    future_due = []
    for case in cases:
        payments = sorted(grouped[Payment][case.id], key=lambda p: (p.created_at, p.id), reverse=True)
        installments = sorted(grouped[Installment][case.id], key=lambda i: i.number)
        refunds = sorted(grouped[Refund][case.id], key=lambda r: (r.created_at, r.id), reverse=True)
        guarantee = max(grouped[Guarantee][case.id], key=lambda g: g.revision, default=None)
        outstanding = sum(i.amount - i.paid for i in installments) if case.state != "cancelled" else 0
        overdue = sum(i.amount - i.paid for i in installments if i.due < today) if case.state != "cancelled" else 0
        if case.state != "cancelled":
            future_due.extend(i.due.isoformat() for i in installments if i.amount > i.paid and i.due >= today)
        approved = sum(p.amount for p in payments if p.status == "approved")
        pending = sum(p.amount for p in payments if p.status == "pending")
        refunded = sum(r.amount for r in refunds if r.status == "paid")
        summary["purchases"] += int(bool(case.contract_accepted_at) and case.state != "cancelled")
        for key, value in dict(outstanding=outstanding, overdue=overdue, paid=approved,
                               pending_payments=pending, refunded=refunded,
                               pending_refunds=sum(r.amount for r in refunds if r.status in {"pending", "approved"})).items():
            summary[key] += value
        records.append(dict(
            id=case.id, code=case.code, title=case.title, state=case.state, state_label=STATES[case.state],
            created_at=timestamp(case.created_at), contract_accepted_at=timestamp(case.contract_accepted_at),
            total=case.total, down_payment=case.down_payment, fee=case.fee, months=case.months,
            guarantee_amount=case.guarantee_amount, original_required=case.original_required, terms=case.terms,
            received=sum(p.amount for p in payments if p.kind == "deposit" and p.status == "approved"),
            first_due=case.first_due.isoformat(), contract_accepted=bool(case.contract_accepted_at),
            booking_state=case.booking_state, guarantee_note=guarantee.note if guarantee else "",
            guarantee_status=guarantee.status if guarantee else None,
            outstanding=outstanding, overdue=overdue, approved_payments=approved, refunded=refunded,
            payments=[dict(id=p.id, kind=p.kind, amount=p.amount, status=p.status, note=p.note,
                           reference=p.reference, created_at=timestamp(p.created_at)) for p in payments],
            installments=[dict(number=i.number, due=i.due.isoformat(), amount=i.amount, paid=i.paid,
                               overdue=i.due < today and i.paid < i.amount and case.state != "cancelled") for i in installments],
            refunds=[dict(amount=r.amount, status=r.status, reason=r.reason, reference=r.reference,
                          created_at=timestamp(r.created_at)) for r in refunds],
            files=[dict(id=f.id, name=f.name) for f in grouped[ManagedFile][case.id]],
            travel_date=case.travel_date, travel_snapshot=case.travel_snapshot, passenger_submission=passenger_payload(db, case)))
    summary["cases"] = len(cases)
    summary["next_due"] = min(future_due, default=None)
    bank = db.get(Setting, "bank")
    notifications = list(db.scalars(select(Notification).where(Notification.customer_id == customer.id).order_by(Notification.created_at.desc()).limit(30)))
    return dict(cases=records, summary=summary, bank=bank.value if bank else {}, notifications=[n.text for n in notifications])

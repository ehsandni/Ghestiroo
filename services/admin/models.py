from datetime import datetime, timezone
from uuid import uuid4
from sqlalchemy import String, Text, Integer, BigInteger, Boolean, DateTime, Date, ForeignKey, JSON, UniqueConstraint, CheckConstraint, Uuid, Index
from sqlalchemy.orm import Mapped, mapped_column
from .db import Base

def uid(): return uuid4().hex
def now(): return datetime.now(timezone.utc)

class Record:
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class Staff(Record, Base):
    __tablename__ = "admin_staff"
    username: Mapped[str] = mapped_column(String(100), unique=True)
    name: Mapped[str] = mapped_column(String(160))
    password_hash: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(String(30), default="content")
    active: Mapped[bool] = mapped_column(Boolean, default=True)

class WebsiteUser(Base):
    """The existing Next.js authentication repository's database contract."""
    __tablename__ = "users"
    __table_args__ = (UniqueConstraint("email", name="users_email_key"), Index("users_phone_unique", "phone", unique=True))
    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True)
    email: Mapped[str] = mapped_column(Text)
    name: Mapped[str] = mapped_column(Text)
    phone: Mapped[str | None] = mapped_column(Text, nullable=True)
    password_hash: Mapped[str] = mapped_column(Text)
    session_version: Mapped[int] = mapped_column(Integer, server_default="0")
    mfa_secret: Mapped[str | None] = mapped_column(Text, nullable=True)
    mfa_enabled: Mapped[bool] = mapped_column(Boolean, server_default="false")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class LoginSession(Record, Base):
    __tablename__ = "admin_sessions"
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    staff_id: Mapped[str] = mapped_column(ForeignKey("admin_staff.id"))
    csrf: Mapped[str] = mapped_column(String(80))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

class LoginAttempt(Record, Base):
    __tablename__ = "admin_login_attempts"
    key: Mapped[str] = mapped_column(String(64), index=True)

class Customer(Record, Base):
    __tablename__ = "finance_customers"
    external_user_id: Mapped[str | None] = mapped_column(String(160), unique=True, nullable=True)
    name: Mapped[str] = mapped_column(String(160))
    phone: Mapped[str] = mapped_column(String(20), unique=True)
    national_id: Mapped[str] = mapped_column(String(20), default="")
    address: Mapped[str] = mapped_column(Text, default="")

class Catalog(Record, Base):
    __tablename__ = "travel_records"
    __table_args__ = (UniqueConstraint("kind", "external_id"), CheckConstraint("price >= 0"))
    kind: Mapped[str] = mapped_column(String(40), index=True)
    title: Mapped[str] = mapped_column(String(240))
    external_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="draft")
    price: Mapped[int] = mapped_column(BigInteger, default=0)
    currency: Mapped[str] = mapped_column(String(10), default="IRT")
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
    details: Mapped[dict] = mapped_column(JSON, default=dict)
    version: Mapped[int] = mapped_column(Integer, default=1)
    __mapper_args__ = {"version_id_col": version}

class CatalogLink(Base):
    __tablename__ = "travel_relations"
    source_id: Mapped[str] = mapped_column(ForeignKey("travel_records.id"), primary_key=True)
    field: Mapped[str] = mapped_column(String(50), primary_key=True)
    target_id: Mapped[str] = mapped_column(ForeignKey("travel_records.id"), primary_key=True)

class Departure(Record, Base):
    __tablename__ = "tour_departures"
    __table_args__ = (UniqueConstraint("tour_id", "external_id"), CheckConstraint("capacity >= 0"))
    tour_id: Mapped[str] = mapped_column(ForeignKey("travel_records.id"))
    external_id: Mapped[str] = mapped_column(String(120))
    departure: Mapped[str] = mapped_column(String(30))
    return_date: Mapped[str] = mapped_column(String(30), default="")
    capacity: Mapped[int] = mapped_column(Integer, default=0)
    details: Mapped[dict] = mapped_column(JSON, default=dict)

class Rate(Record, Base):
    __tablename__ = "travel_price_rates"
    record_id: Mapped[str] = mapped_column(ForeignKey("travel_records.id"))
    starts: Mapped[str] = mapped_column(String(30))
    ends: Mapped[str] = mapped_column(String(30))
    amount: Mapped[int] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(10), default="IRT")
    details: Mapped[dict] = mapped_column(JSON, default=dict)

class Policy(Record, Base):
    __tablename__ = "installment_policies"
    name: Mapped[str] = mapped_column(String(160))
    months: Mapped[int] = mapped_column(Integer)
    original_required: Mapped[bool] = mapped_column(Boolean, default=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    terms: Mapped[str] = mapped_column(Text, default="")

class Case(Record, Base):
    __tablename__ = "installment_cases"
    __table_args__ = (CheckConstraint("total > 0 AND down_payment > 0 AND down_payment < total"), CheckConstraint("months > 0 AND fee >= 0 AND guarantee_amount > 0"))
    code: Mapped[str] = mapped_column(String(40), unique=True)
    customer_id: Mapped[str] = mapped_column(ForeignKey("finance_customers.id"), index=True)
    product_id: Mapped[str | None] = mapped_column(ForeignKey("travel_records.id"), nullable=True)
    title: Mapped[str] = mapped_column(String(240))
    total: Mapped[int] = mapped_column(BigInteger)
    down_payment: Mapped[int] = mapped_column(BigInteger)
    fee: Mapped[int] = mapped_column(BigInteger, default=0)
    months: Mapped[int] = mapped_column(Integer)
    guarantee_amount: Mapped[int] = mapped_column(BigInteger)
    original_required: Mapped[bool] = mapped_column(Boolean, default=True)
    state: Mapped[str] = mapped_column(String(30), default="awaiting_deposit")
    booking_state: Mapped[str] = mapped_column(String(30), default="pending")
    travel_date: Mapped[str] = mapped_column(String(30), default="")
    first_due: Mapped[datetime] = mapped_column(Date)
    terms: Mapped[str] = mapped_column(Text)
    contract_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    financial_approved_by: Mapped[str | None] = mapped_column(ForeignKey("admin_staff.id"), nullable=True)
    supplier_reference: Mapped[str] = mapped_column(String(120), default="")
    version: Mapped[int] = mapped_column(Integer, default=1)
    __mapper_args__ = {"version_id_col": version}

class Payment(Record, Base):
    __tablename__ = "finance_payments"
    __table_args__ = (CheckConstraint("amount > 0"),)
    case_id: Mapped[str] = mapped_column(ForeignKey("installment_cases.id"), index=True)
    kind: Mapped[str] = mapped_column(String(20), default="deposit")
    amount: Mapped[int] = mapped_column(BigInteger)
    reference: Mapped[str] = mapped_column(String(160), unique=True)
    status: Mapped[str] = mapped_column(String(20), default="pending")
    file_id: Mapped[str | None] = mapped_column(ForeignKey("managed_files.id"), nullable=True)
    reviewed_by: Mapped[str | None] = mapped_column(ForeignKey("admin_staff.id"), nullable=True)
    note: Mapped[str] = mapped_column(Text, default="")

class Guarantee(Record, Base):
    __tablename__ = "cheque_guarantees"
    __table_args__ = (UniqueConstraint("case_id", "revision"), CheckConstraint("amount > 0"), Index("uq_cheque_active_sayad", "active_sayad", unique=True))
    case_id: Mapped[str] = mapped_column(ForeignKey("installment_cases.id"), index=True)
    revision: Mapped[int] = mapped_column(Integer, default=1)
    holder: Mapped[str] = mapped_column(String(160))
    national_id: Mapped[str] = mapped_column(String(20))
    bank: Mapped[str] = mapped_column(String(100))
    sayad: Mapped[str] = mapped_column(String(16))
    active_sayad: Mapped[str | None] = mapped_column(String(16), nullable=True)
    amount: Mapped[int] = mapped_column(BigInteger)
    due: Mapped[str] = mapped_column(String(30))
    beneficiary: Mapped[str] = mapped_column(String(160))
    file_id: Mapped[str] = mapped_column(ForeignKey("managed_files.id"))
    status: Mapped[str] = mapped_column(String(20), default="pending")
    original_received: Mapped[bool] = mapped_column(Boolean, default=False)
    registry_checked: Mapped[bool] = mapped_column(Boolean, default=False)
    reviewed_by: Mapped[str | None] = mapped_column(ForeignKey("admin_staff.id"), nullable=True)
    note: Mapped[str] = mapped_column(Text, default="")
    released_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

class Installment(Record, Base):
    __tablename__ = "finance_installments"
    __table_args__ = (UniqueConstraint("case_id", "number"), CheckConstraint("amount >= 0 AND paid >= 0 AND paid <= amount"))
    case_id: Mapped[str] = mapped_column(ForeignKey("installment_cases.id"), index=True)
    number: Mapped[int] = mapped_column(Integer)
    due: Mapped[datetime] = mapped_column(Date)
    amount: Mapped[int] = mapped_column(BigInteger)
    paid: Mapped[int] = mapped_column(BigInteger, default=0)

class Allocation(Record, Base):
    __tablename__ = "finance_allocations"
    __table_args__ = (UniqueConstraint("payment_id", "installment_id"),)
    payment_id: Mapped[str] = mapped_column(ForeignKey("finance_payments.id"))
    installment_id: Mapped[str] = mapped_column(ForeignKey("finance_installments.id"))
    amount: Mapped[int] = mapped_column(BigInteger)

class Refund(Record, Base):
    __tablename__ = "finance_refunds"
    case_id: Mapped[str] = mapped_column(ForeignKey("installment_cases.id"))
    amount: Mapped[int] = mapped_column(BigInteger)
    reason: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="pending")
    reference: Mapped[str | None] = mapped_column(String(160), unique=True, nullable=True)
    reviewed_by: Mapped[str | None] = mapped_column(ForeignKey("admin_staff.id"), nullable=True)

class ManagedFile(Record, Base):
    __tablename__ = "managed_files"
    name: Mapped[str] = mapped_column(String(240))
    path: Mapped[str] = mapped_column(String(120))
    mime: Mapped[str] = mapped_column(String(80))
    size: Mapped[int] = mapped_column(Integer)
    private: Mapped[bool] = mapped_column(Boolean, default=True)
    case_id: Mapped[str | None] = mapped_column(ForeignKey("installment_cases.id", use_alter=True), nullable=True)

class Activity(Record, Base):
    __tablename__ = "admin_audit_events"
    actor: Mapped[str] = mapped_column(String(160))
    action: Mapped[str] = mapped_column(String(100))
    target: Mapped[str] = mapped_column(String(160), index=True)
    detail: Mapped[str] = mapped_column(Text, default="")

class Note(Record, Base):
    __tablename__ = "case_notes"
    case_id: Mapped[str] = mapped_column(ForeignKey("installment_cases.id"))
    actor: Mapped[str] = mapped_column(String(160))
    body: Mapped[str] = mapped_column(Text)
    internal: Mapped[bool] = mapped_column(Boolean, default=True)

class Notification(Record, Base):
    __tablename__ = "customer_notifications"
    customer_id: Mapped[str] = mapped_column(ForeignKey("finance_customers.id"))
    case_id: Mapped[str] = mapped_column(ForeignKey("installment_cases.id"))
    text: Mapped[str] = mapped_column(Text)

class Setting(Base):
    __tablename__ = "admin_settings"
    key: Mapped[str] = mapped_column(String(100), primary_key=True)
    value: Mapped[dict] = mapped_column(JSON)

class ImportBatch(Record, Base):
    __tablename__ = "catalog_import_batches"
    kind: Mapped[str] = mapped_column(String(40))
    actor: Mapped[str] = mapped_column(ForeignKey("admin_staff.id"))
    status: Mapped[str] = mapped_column(String(20), default="preview")
    rows: Mapped[list] = mapped_column(JSON)

class Integration(Record, Base):
    __tablename__ = "integration_sources"
    name: Mapped[str] = mapped_column(String(160))
    kind: Mapped[str] = mapped_column(String(40))
    url: Mapped[str] = mapped_column(Text, default="")
    mapping: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(30), default="configured")

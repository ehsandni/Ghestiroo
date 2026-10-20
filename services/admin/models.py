from datetime import date, datetime, timezone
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
    first_name: Mapped[str | None] = mapped_column(Text, nullable=True)
    last_name: Mapped[str | None] = mapped_column(Text, nullable=True)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    profile_data: Mapped[dict | None] = mapped_column(JSON(none_as_null=True), nullable=True)
    phone: Mapped[str | None] = mapped_column(Text, nullable=True)
    password_hash: Mapped[str] = mapped_column(Text)
    session_version: Mapped[int] = mapped_column(Integer, server_default="0")
    mfa_secret: Mapped[str | None] = mapped_column(Text, nullable=True)
    mfa_enabled: Mapped[bool] = mapped_column(Boolean, server_default="false")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class WebsiteLoginEvent(Base):
    __tablename__ = "website_login_events"
    __table_args__ = (Index("website_login_events_time", "occurred_at", "id"),
                      Index("website_login_events_user_time", "user_id", "occurred_at"))
    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=lambda: str(uuid4()))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class WebsiteBrowsingEvent(Base):
    """Bounded snapshots of authenticated travel detail views and route searches."""
    __tablename__ = "website_browsing_events"
    __table_args__ = (
        Index("website_browsing_events_user_time", "user_id", "occurred_at", "id"),
        CheckConstraint("kind IN ('tour', 'hotel', 'ticket')", name="website_browsing_kind"),
        CheckConstraint("transport IN ('', 'flight', 'train', 'bus')", name="website_browsing_transport"),
        CheckConstraint("scope IN ('', 'domestic', 'international')", name="website_browsing_scope"),
    )
    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True, default=lambda: str(uuid4()))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    kind: Mapped[str] = mapped_column(String(10))
    # No catalogue FK: an archived/deleted product must not rewrite the viewed snapshot.
    item_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    transport: Mapped[str] = mapped_column(String(20), default="")
    scope: Mapped[str] = mapped_column(String(20), default="")
    title: Mapped[str] = mapped_column(String(240))
    origin: Mapped[str] = mapped_column(String(160), default="")
    destination: Mapped[str] = mapped_column(String(160), default="")
    target_key: Mapped[str] = mapped_column(String(64))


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

class CatalogField(Record, Base):
    __tablename__ = "catalog_fields"
    __table_args__ = (UniqueConstraint("kind", "key", name="uq_catalog_field_key"),)
    kind: Mapped[str] = mapped_column(String(40))
    key: Mapped[str] = mapped_column(String(80))
    label: Mapped[str] = mapped_column(String(160))
    field_type: Mapped[str] = mapped_column(String(20), default="text")
    required: Mapped[bool] = mapped_column(Boolean, default=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    public: Mapped[bool] = mapped_column(Boolean, default=True)
    scope: Mapped[str] = mapped_column(String(20), default="")
    transport: Mapped[str] = mapped_column(String(20), default="")
    options: Mapped[list] = mapped_column(JSON, default=list)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)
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
    __table_args__ = (
        CheckConstraint("payment_mode IN ('installments', 'cash')", name="ck_case_payment_mode"),
        CheckConstraint("total > 0 AND ((payment_mode = 'installments' AND down_payment > 0 AND down_payment < total AND months > 0 AND fee >= 0 AND guarantee_amount > 0 AND first_due IS NOT NULL) OR (payment_mode = 'cash' AND down_payment = total AND months = 0 AND fee = 0 AND guarantee_amount = 0 AND first_due IS NULL AND original_required = false))", name="ck_case_payment_terms"),
    )
    payment_mode: Mapped[str] = mapped_column(String(20), default="installments", server_default="installments")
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
    first_due: Mapped[date | None] = mapped_column(Date, nullable=True)
    terms: Mapped[str] = mapped_column(Text)
    contract_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    financial_approved_by: Mapped[str | None] = mapped_column(ForeignKey("admin_staff.id"), nullable=True)
    supplier_reference: Mapped[str] = mapped_column(String(120), default="")
    traveler_count: Mapped[int] = mapped_column(Integer, default=1, server_default="1")
    passport_required: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    travel_snapshot: Mapped[dict] = mapped_column(JSON, default=dict, server_default="{}")
    checkout_snapshot: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    activated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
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
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

class GatewayAttempt(Record, Base):
    """Server-owned payment intent; a browser return never proves payment."""
    __tablename__ = "gateway_attempts"
    __table_args__ = (UniqueConstraint("case_id", "submission_key"),
                     UniqueConstraint("provider", "authority"),
                     UniqueConstraint("provider", "reference"), CheckConstraint("amount > 0"))
    case_id: Mapped[str] = mapped_column(ForeignKey("installment_cases.id"), index=True)
    submission_key: Mapped[str] = mapped_column(String(64))
    provider: Mapped[str] = mapped_column(String(40))
    amount: Mapped[int] = mapped_column(BigInteger)
    currency: Mapped[str] = mapped_column(String(10), default="IRT")
    status: Mapped[str] = mapped_column(String(30), default="created")
    authority: Mapped[str | None] = mapped_column(String(160), nullable=True)
    reference: Mapped[str | None] = mapped_column(String(160), nullable=True)
    redirect_url: Mapped[str] = mapped_column(Text, default="")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    payment_id: Mapped[str | None] = mapped_column(ForeignKey("finance_payments.id"), nullable=True, unique=True)
    failure_reason: Mapped[str] = mapped_column(Text, default="")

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

class TravelRequest(Record, Base):
    __tablename__ = "travel_requests"
    __table_args__ = (UniqueConstraint("customer_id", "submission_key"), CheckConstraint("travelers > 0 AND travelers <= 20"))
    customer_id: Mapped[str] = mapped_column(ForeignKey("finance_customers.id"), index=True)
    submission_key: Mapped[str] = mapped_column(String(64))
    kind: Mapped[str] = mapped_column(String(20), default="travel")
    title: Mapped[str] = mapped_column(String(240))
    service: Mapped[str] = mapped_column(String(30), default="tour")
    destination: Mapped[str] = mapped_column(String(160), default="")
    travel_date: Mapped[str] = mapped_column(String(30), default="")
    travelers: Mapped[int] = mapped_column(Integer, default=1)
    budget: Mapped[int] = mapped_column(BigInteger, default=0)
    flight_details: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    train_details: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    bus_details: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    tour_details: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="new", index=True)
    assigned_to: Mapped[str | None] = mapped_column(ForeignKey("admin_staff.id"), nullable=True)
    follow_up: Mapped[datetime | None] = mapped_column(Date, nullable=True)
    case_id: Mapped[str | None] = mapped_column(ForeignKey("installment_cases.id"), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    version: Mapped[int] = mapped_column(Integer, default=1)
    __mapper_args__ = {"version_id_col": version}

class RequestMessage(Record, Base):
    __tablename__ = "travel_request_messages"
    request_id: Mapped[str] = mapped_column(ForeignKey("travel_requests.id"), index=True)
    author_kind: Mapped[str] = mapped_column(String(20))
    author_name: Mapped[str] = mapped_column(String(160))
    body: Mapped[str] = mapped_column(Text)
    internal: Mapped[bool] = mapped_column(Boolean, default=False)

class PassengerSubmission(Record, Base):
    __tablename__ = "passenger_submissions"
    __table_args__ = (UniqueConstraint("case_id", "revision"),)
    case_id: Mapped[str] = mapped_column(ForeignKey("installment_cases.id"), index=True)
    revision: Mapped[int] = mapped_column(Integer)
    passengers: Mapped[list] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(20), default="pending")
    note: Mapped[str] = mapped_column(Text, default="")
    reviewed_by: Mapped[str | None] = mapped_column(ForeignKey("admin_staff.id"), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

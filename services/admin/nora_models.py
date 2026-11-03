"""Credentials contain only a hash; browser grants are one-use across workers."""
from datetime import datetime
from sqlalchemy import String, JSON, Boolean, DateTime, ForeignKey, Integer, Index, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from .db import Base
from .models import Record, now


class NoraConnection(Record, Base):
    __tablename__ = "nora_connections"
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    staff_id: Mapped[str] = mapped_column(ForeignKey("admin_staff.id"))
    nora_origin: Mapped[str] = mapped_column(String(300))
    scopes: Mapped[list] = mapped_column(JSON)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    window_started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    requests_in_window: Mapped[int] = mapped_column(Integer, default=0)


class NoraGrant(Record, Base):
    __tablename__ = "nora_sso_grants"
    __table_args__ = (Index("ix_nora_grants_connection_created", "connection_id", "created_at"),)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    connection_id: Mapped[str] = mapped_column(ForeignKey("nora_connections.id"))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    used: Mapped[bool] = mapped_column(Boolean, default=False)
    session_token_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    staff_id: Mapped[str | None] = mapped_column(ForeignKey("admin_staff.id"), nullable=True)


class NoraIdentity(Record, Base):
    __tablename__ = "nora_identities"
    __table_args__ = (UniqueConstraint("connection_id", "subject", "branch_id", name="uq_nora_identity"),)
    connection_id: Mapped[str] = mapped_column(ForeignKey("nora_connections.id"))
    subject: Mapped[str] = mapped_column(String(36))
    branch_id: Mapped[str] = mapped_column(String(36))
    staff_id: Mapped[str] = mapped_column(ForeignKey("admin_staff.id"), unique=True)


class NoraPresence(Base):
    __tablename__ = "nora_browser_presence"
    browser_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    section: Mapped[str] = mapped_column(String(32))
    seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class NoraPageView(Base):
    __tablename__ = 'nora_page_views'
    __table_args__ = (Index('ix_nora_views_browser_time', 'browser_hash', 'occurred_at'),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    browser_hash: Mapped[str] = mapped_column(String(64))
    section: Mapped[str] = mapped_column(String(32))
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class NoraOperation(Record, Base):
    __tablename__ = "nora_operations"
    __table_args__ = (UniqueConstraint("connection_id","staff_id","command",name="uq_nora_operation"),)
    connection_id: Mapped[str] = mapped_column(ForeignKey("nora_connections.id"))
    staff_id: Mapped[str] = mapped_column(ForeignKey("admin_staff.id"))
    command: Mapped[str] = mapped_column(String(36))
    payload_hash: Mapped[str] = mapped_column(String(64))
    result: Mapped[dict] = mapped_column(JSON)

"""Versioned checkout consent and verified, idempotent gateway intents."""
from alembic import op
import sqlalchemy as sa

revision = "20261012_purchase_lifecycle"
down_revision = "20261012_tour_intake"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("installment_cases", sa.Column("checkout_snapshot", sa.JSON(), nullable=True))
    op.add_column("installment_cases", sa.Column("activated_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("finance_payments", sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True))
    op.create_table("gateway_attempts",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("case_id", sa.String(32), sa.ForeignKey("installment_cases.id"), nullable=False),
        sa.Column("submission_key", sa.String(64), nullable=False),
        sa.Column("provider", sa.String(40), nullable=False),
        sa.Column("amount", sa.BigInteger(), nullable=False),
        sa.Column("currency", sa.String(10), nullable=False),
        sa.Column("status", sa.String(30), nullable=False),
        sa.Column("authority", sa.String(160), nullable=True),
        sa.Column("reference", sa.String(160), nullable=True),
        sa.Column("redirect_url", sa.Text(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("payment_id", sa.String(32), sa.ForeignKey("finance_payments.id"), nullable=True),
        sa.Column("failure_reason", sa.Text(), nullable=False),
        sa.UniqueConstraint("case_id", "submission_key"),
        sa.UniqueConstraint("provider", "authority"),
        sa.UniqueConstraint("provider", "reference"),
        sa.UniqueConstraint("payment_id"), sa.CheckConstraint("amount > 0"))
    op.create_index("ix_gateway_attempts_case_id", "gateway_attempts", ["case_id"])


def downgrade():
    op.drop_index("ix_gateway_attempts_case_id", "gateway_attempts")
    op.drop_table("gateway_attempts")
    op.drop_column("finance_payments", "approved_at")
    op.drop_column("installment_cases", "activated_at")
    op.drop_column("installment_cases", "checkout_snapshot")

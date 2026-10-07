"""Travel requests, conversations, passenger review and immutable travel selections."""
from alembic import op
import sqlalchemy as sa

revision = "20261005_journey"
down_revision = "20261005_identity"
branch_labels = None
depends_on = None

def base_columns():
    return [sa.Column("id", sa.String(32), primary_key=True), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False)]

def upgrade():
    op.add_column("installment_cases", sa.Column("traveler_count", sa.Integer(), nullable=False, server_default="1"))
    op.add_column("installment_cases", sa.Column("passport_required", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("installment_cases", sa.Column("travel_snapshot", sa.JSON(), nullable=False, server_default="{}"))
    op.create_table("travel_requests", *base_columns(),
        sa.Column("customer_id", sa.String(32), sa.ForeignKey("finance_customers.id"), nullable=False),
        sa.Column("submission_key", sa.String(64), nullable=False),
        sa.Column("kind", sa.String(20), nullable=False), sa.Column("title", sa.String(240), nullable=False),
        sa.Column("service", sa.String(30), nullable=False), sa.Column("destination", sa.String(160), nullable=False),
        sa.Column("travel_date", sa.String(30), nullable=False), sa.Column("travelers", sa.Integer(), nullable=False),
        sa.Column("budget", sa.BigInteger(), nullable=False), sa.Column("status", sa.String(30), nullable=False),
        sa.Column("assigned_to", sa.String(32), sa.ForeignKey("admin_staff.id"), nullable=True),
        sa.Column("follow_up", sa.Date(), nullable=True),
        sa.Column("case_id", sa.String(32), sa.ForeignKey("installment_cases.id"), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False), sa.Column("version", sa.Integer(), nullable=False),
        sa.UniqueConstraint("customer_id", "submission_key"), sa.CheckConstraint("travelers > 0 AND travelers <= 20"))
    op.create_index("ix_travel_requests_customer_id", "travel_requests", ["customer_id"])
    op.create_index("ix_travel_requests_status", "travel_requests", ["status"])
    op.create_table("travel_request_messages", *base_columns(),
        sa.Column("request_id", sa.String(32), sa.ForeignKey("travel_requests.id"), nullable=False),
        sa.Column("author_kind", sa.String(20), nullable=False), sa.Column("author_name", sa.String(160), nullable=False),
        sa.Column("body", sa.Text(), nullable=False), sa.Column("internal", sa.Boolean(), nullable=False))
    op.create_index("ix_travel_request_messages_request_id", "travel_request_messages", ["request_id"])
    op.create_table("passenger_submissions", *base_columns(),
        sa.Column("case_id", sa.String(32), sa.ForeignKey("installment_cases.id"), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False), sa.Column("passengers", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False), sa.Column("note", sa.Text(), nullable=False),
        sa.Column("reviewed_by", sa.String(32), sa.ForeignKey("admin_staff.id"), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True), sa.UniqueConstraint("case_id", "revision"))
    op.create_index("ix_passenger_submissions_case_id", "passenger_submissions", ["case_id"])

def downgrade():
    op.drop_table("passenger_submissions")
    op.drop_table("travel_request_messages")
    op.drop_table("travel_requests")
    for column in ["travel_snapshot", "passport_required", "traveler_count"]:
        op.drop_column("installment_cases", column)

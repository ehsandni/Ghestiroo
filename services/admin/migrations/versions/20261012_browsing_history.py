"""Add bounded travel browsing snapshots without changing existing accounts."""
from alembic import op
import sqlalchemy as sa

revision = "20261012_browsing_history"
down_revision = "20261012_tour_intake"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "website_browsing_events",
        sa.Column("id", sa.Uuid(as_uuid=False), primary_key=True),
        sa.Column("user_id", sa.Uuid(as_uuid=False), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("kind", sa.String(10), nullable=False),
        sa.Column("item_id", sa.String(32), nullable=True),
        sa.Column("transport", sa.String(20), nullable=False),
        sa.Column("scope", sa.String(20), nullable=False),
        sa.Column("title", sa.String(240), nullable=False),
        sa.Column("origin", sa.String(160), nullable=False),
        sa.Column("destination", sa.String(160), nullable=False),
        sa.Column("target_key", sa.String(64), nullable=False),
        sa.CheckConstraint("kind IN ('tour', 'hotel', 'ticket')", name="website_browsing_kind"),
        sa.CheckConstraint("transport IN ('', 'flight', 'train', 'bus')", name="website_browsing_transport"),
        sa.CheckConstraint("scope IN ('', 'domestic', 'international')", name="website_browsing_scope"),
    )
    op.create_index("website_browsing_events_user_time", "website_browsing_events", ["user_id", "occurred_at", "id"])


def downgrade():
    op.drop_index("website_browsing_events_user_time", table_name="website_browsing_events")
    op.drop_table("website_browsing_events")

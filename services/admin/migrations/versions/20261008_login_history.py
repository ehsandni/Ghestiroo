"""Short-lived successful login events; users.last_login_at stays permanent."""
from alembic import op
import sqlalchemy as sa

revision = "20261008_logins"
down_revision = "20261008_names"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("website_login_events",
                    sa.Column("id", sa.Uuid(as_uuid=False), primary_key=True),
                    sa.Column("user_id", sa.Uuid(as_uuid=False), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
                    sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False))
    op.create_index("website_login_events_time", "website_login_events", ["occurred_at", "id"])
    op.create_index("website_login_events_user_time", "website_login_events", ["user_id", "occurred_at"])
    op.create_index("users_last_login_id", "users", ["last_login_at", "id"])


def downgrade():
    op.drop_index("users_last_login_id", table_name="users")
    op.drop_table("website_login_events")

"""Scoped Nora credentials and one-use admin grants; existing data unchanged."""
from alembic import op
import sqlalchemy as sa

revision = "20261101_nora_connector"
down_revision = "20261021_geo_priorities"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("nora_connections",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("staff_id", sa.String(32), sa.ForeignKey("admin_staff.id"), nullable=False),
        sa.Column("nora_origin", sa.String(300), nullable=False),
        sa.Column("scopes", sa.JSON(), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("window_started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("requests_in_window", sa.Integer(), nullable=False))
    op.create_table("nora_sso_grants",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("connection_id", sa.String(32), sa.ForeignKey("nora_connections.id"), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used", sa.Boolean(), nullable=False),
        sa.Column("session_token_hash", sa.String(64), nullable=True))
    op.create_index("ix_nora_sso_grants_expires_at", "nora_sso_grants", ["expires_at"])
    op.create_index("ix_nora_grants_connection_created", "nora_sso_grants", ["connection_id", "created_at"])


def downgrade():
    op.drop_table("nora_sso_grants")
    op.drop_table("nora_connections")

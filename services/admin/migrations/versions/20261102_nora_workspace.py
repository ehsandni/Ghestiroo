"""Individual Nora actors and bounded anonymous browser presence."""
from alembic import op
import sqlalchemy as sa
revision = "20261102_nora_workspace"
down_revision = "20261101_nora_connector"
branch_labels = None
depends_on = None

def upgrade():
    with op.batch_alter_table("nora_sso_grants") as batch:
        batch.add_column(sa.Column("staff_id", sa.String(32), nullable=True))
        batch.create_foreign_key("fk_nora_grant_staff", "admin_staff", ["staff_id"], ["id"])
    op.create_table("nora_identities",sa.Column("id",sa.String(32),primary_key=True),sa.Column("created_at",sa.DateTime(timezone=True),nullable=False),sa.Column("connection_id",sa.String(32),sa.ForeignKey("nora_connections.id"),nullable=False),sa.Column("subject",sa.String(36),nullable=False),sa.Column("branch_id",sa.String(36),nullable=False),sa.Column("staff_id",sa.String(32),sa.ForeignKey("admin_staff.id"),nullable=False,unique=True),sa.UniqueConstraint("connection_id","subject","branch_id",name="uq_nora_identity"))
    op.create_table("nora_browser_presence",sa.Column("browser_hash",sa.String(64),primary_key=True),sa.Column("section",sa.String(32),nullable=False),sa.Column("seen_at",sa.DateTime(timezone=True),nullable=False))
    op.create_index("ix_nora_browser_presence_seen_at","nora_browser_presence",["seen_at"])
    op.create_table("nora_operations",sa.Column("id",sa.String(32),primary_key=True),sa.Column("created_at",sa.DateTime(timezone=True),nullable=False),sa.Column("connection_id",sa.String(32),sa.ForeignKey("nora_connections.id"),nullable=False),sa.Column("staff_id",sa.String(32),sa.ForeignKey("admin_staff.id"),nullable=False),sa.Column("command",sa.String(36),nullable=False),sa.Column("payload_hash",sa.String(64),nullable=False),sa.Column("result",sa.JSON(),nullable=False),sa.UniqueConstraint("connection_id","staff_id","command",name="uq_nora_operation"))

def downgrade():
    op.drop_table("nora_operations")
    op.drop_table("nora_browser_presence")
    op.drop_table("nora_identities")
    op.drop_constraint("fk_nora_grant_staff","nora_sso_grants",type_="foreignkey")
    op.drop_column("nora_sso_grants","staff_id")

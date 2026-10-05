"""Website identity and unique active cheque claims."""
from alembic import op
import sqlalchemy as sa

revision = "20261005_identity"
down_revision = "23c489fde1ac"
branch_labels = None
depends_on = None

def upgrade():
    op.create_table("users",
        sa.Column("id", sa.Uuid(as_uuid=False), primary_key=True),
        sa.Column("email", sa.Text(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("phone", sa.Text(), nullable=True),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("session_version", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("mfa_secret", sa.Text(), nullable=True),
        sa.Column("mfa_enabled", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("email", name="users_email_key"))
    op.create_index("users_phone_unique", "users", ["phone"], unique=True)
    op.add_column("cheque_guarantees", sa.Column("active_sayad", sa.String(16), nullable=True))
    op.create_index("uq_cheque_active_sayad", "cheque_guarantees", ["active_sayad"], unique=True)
    if op.get_bind().dialect.name == "postgresql":
        op.create_foreign_key("fk_file_case", "managed_files", "installment_cases", ["case_id"], ["id"])

def downgrade():
    if op.get_bind().dialect.name == "postgresql":
        op.drop_constraint("fk_file_case", "managed_files", type_="foreignkey")
    op.drop_index("uq_cheque_active_sayad", table_name="cheque_guarantees")
    op.drop_column("cheque_guarantees", "active_sayad")
    op.drop_table("users")

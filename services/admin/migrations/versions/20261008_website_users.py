"""Website identity metadata; existing credentials and timestamps stay intact."""
from alembic import op
import sqlalchemy as sa

revision = "20261008_users"
down_revision = "20261007_fields"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("first_name", sa.Text(), nullable=True))
    op.add_column("users", sa.Column("last_name", sa.Text(), nullable=True))
    op.add_column("users", sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("users", sa.Column("profile_data", sa.JSON(none_as_null=True), nullable=True))
    op.create_index("users_created_id", "users", ["created_at", "id"])


def downgrade():
    op.drop_index("users_created_id", table_name="users")
    for column in ["profile_data", "last_login_at", "last_name", "first_name"]:
        op.drop_column("users", column)

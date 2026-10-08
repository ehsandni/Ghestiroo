"""Recover the boundary in legacy two-word registrations without guessing compounds."""
from alembic import op
import sqlalchemy as sa

revision = "20261008_names"
down_revision = "20261008_users"
branch_labels = None
depends_on = None


def upgrade():
    users = sa.table("users", sa.column("id", sa.Uuid(as_uuid=False)), sa.column("name", sa.Text()),
                     sa.column("first_name", sa.Text()), sa.column("last_name", sa.Text()))
    connection = op.get_bind()
    # The original registration form required two nonempty inputs. A two-word
    # full name therefore has one possible boundary. Compound names do not.
    rows = connection.execute(sa.select(users.c.id, users.c.name).where(users.c.first_name.is_(None), users.c.last_name.is_(None)))
    for identifier, full_name in rows:
        parts = full_name.split()
        if len(parts) != 2 or any(not 2 <= len(part) <= 40 for part in parts):
            continue
        connection.execute(users.update().where(users.c.id == identifier, users.c.first_name.is_(None), users.c.last_name.is_(None))
                           .values(first_name=parts[0], last_name=parts[1]))


def downgrade():
    # Preserve recovered names; a data-only rollback must not erase identity data.
    pass

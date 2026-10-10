"""Store the selected flight and preliminary passenger details with its request."""
from alembic import op
import sqlalchemy as sa

revision = "20261010_flight_intake"
down_revision = "20261008_logins"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("travel_requests", sa.Column("flight_details", sa.JSON(), nullable=True))


def downgrade():
    op.drop_column("travel_requests", "flight_details")

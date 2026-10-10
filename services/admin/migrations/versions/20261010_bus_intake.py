"""Preserve bus offer, rules, prices and preliminary passengers per request."""
from alembic import op
import sqlalchemy as sa

revision = "20261010_bus_intake"
down_revision = "20261010_flight_intake"
branch_labels = None
depends_on = None

def upgrade():
    op.add_column("travel_requests", sa.Column("bus_details", sa.JSON(), nullable=True))

def downgrade():
    op.drop_column("travel_requests", "bus_details")

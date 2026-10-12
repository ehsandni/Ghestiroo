"""Preserve the chosen tour combination and accepted installment quote."""
from alembic import op
import sqlalchemy as sa

revision = "20261012_tour_intake"
down_revision = "20261010_train_bus_merge"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("travel_requests", sa.Column("tour_details", sa.JSON(), nullable=True))


def downgrade():
    op.drop_column("travel_requests", "tour_details")

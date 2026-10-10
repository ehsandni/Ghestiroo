"""Immutable rail quotation and preliminary passenger snapshot."""
from alembic import op
import sqlalchemy as sa
revision = "20261010_train_intake"
down_revision = "20261010_flight_intake"
branch_labels = None
depends_on = None

def upgrade():
    op.add_column("travel_requests", sa.Column("train_details", sa.JSON(), nullable=True))

def downgrade():
    op.drop_column("travel_requests", "train_details")

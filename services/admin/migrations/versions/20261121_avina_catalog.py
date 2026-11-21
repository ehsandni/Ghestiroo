"""Store the latest authenticated Avina flight catalog snapshot."""

from alembic import op
import sqlalchemy as sa

revision = '20261121_avina_catalog'
down_revision = '20261102_nora_analytics'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'avina_catalog_snapshots',
        sa.Column('site', sa.String(40), primary_key=True),
        sa.Column('revision', sa.BigInteger, nullable=False),
        sa.Column('digest', sa.String(64), nullable=False),
        sa.Column('received_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('flights', sa.JSON, nullable=False),
        sa.Column('logos', sa.JSON, nullable=False),
    )


def downgrade():
    op.drop_table('avina_catalog_snapshots')

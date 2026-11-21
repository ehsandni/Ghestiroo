"""Persist customer-owned Avina draft tracking and resumable dispatch."""

from alembic import op
import sqlalchemy as sa

revision = '20261121_avina_drafts'
down_revision = '20261121_avina_catalog'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'avina_flight_drafts',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('buyer_id', sa.Uuid, sa.ForeignKey('users.id'), nullable=False),
        sa.Column('fingerprint', sa.String(64), nullable=False),
        sa.Column('route', sa.String(320), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('prepared', sa.LargeBinary, nullable=True),
        sa.Column('result', sa.JSON, nullable=True),
    )
    op.create_index('ix_avina_flight_drafts_buyer_id', 'avina_flight_drafts', ['buyer_id'])


def downgrade():
    op.drop_table('avina_flight_drafts')

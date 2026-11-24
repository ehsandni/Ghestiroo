"""Store private pre-invoices for Avina tour applications."""

from alembic import op
import sqlalchemy as sa

revision = '20261124_tour_applications'
down_revision = '20261122_avina_tours'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'avina_tour_applications',
        sa.Column('id', sa.String(32), primary_key=True),
        sa.Column('buyer_id', sa.Uuid, sa.ForeignKey('users.id'), nullable=False),
        sa.Column('request_key', sa.String(36), nullable=False),
        sa.Column('fingerprint', sa.String(64), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('summary', sa.JSON, nullable=False),
        sa.Column('prepared', sa.LargeBinary, nullable=False),
        sa.UniqueConstraint('buyer_id', 'request_key'),
    )
    op.create_index('ix_avina_tour_applications_buyer_id', 'avina_tour_applications', ['buyer_id'])


def downgrade():
    op.drop_table('avina_tour_applications')

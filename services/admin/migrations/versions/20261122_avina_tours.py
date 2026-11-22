"""Store tours in the same atomic snapshot as Avina flights."""

import sqlalchemy as sa
from alembic import op

revision = '20261122_avina_tours'
down_revision = '20261121_avina_drafts'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('avina_catalog_snapshots',
                  sa.Column('tours', sa.JSON(), server_default='[]', nullable=False))


def downgrade():
    op.drop_column('avina_catalog_snapshots', 'tours')

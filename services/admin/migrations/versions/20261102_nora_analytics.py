"""Anonymous idempotent page views; no historical visits are invented."""
from datetime import datetime, timezone
from alembic import op
import sqlalchemy as sa
revision = '20261102_nora_analytics'
down_revision = '20261102_nora_workspace'
branch_labels = None
depends_on = None

def upgrade():
    op.create_table('nora_page_views',sa.Column('id',sa.String(32),primary_key=True),sa.Column('browser_hash',sa.String(64),nullable=False),sa.Column('section',sa.String(32),nullable=False),sa.Column('occurred_at',sa.DateTime(timezone=True),nullable=False))
    op.create_index('ix_nora_page_views_occurred_at','nora_page_views',['occurred_at'])
    op.create_index('ix_nora_views_browser_time','nora_page_views',['browser_hash','occurred_at'])
    table=sa.table('admin_settings',sa.column('key',sa.String),sa.column('value',sa.JSON))
    op.bulk_insert(table,[{'key':'nora_analytics_started_at','value':{'startedAt':datetime.now(timezone.utc).isoformat()}}])

def downgrade():
    op.execute("DELETE FROM admin_settings WHERE key = 'nora_analytics_started_at'")
    op.drop_table('nora_page_views')

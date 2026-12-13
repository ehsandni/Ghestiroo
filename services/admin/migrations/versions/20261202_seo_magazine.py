"""Published travel articles and transactional mutation receipts."""
from alembic import op
import sqlalchemy as sa

revision = "20261202_seo_magazine"
down_revision = "20261124_tour_applications"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("seo_articles",
        sa.Column("id", sa.String(128), primary_key=True),
        sa.Column("slug", sa.String(160), unique=True, nullable=False),
        sa.Column("version", sa.Integer, nullable=False),
        sa.Column("state", sa.String(12), nullable=False),
        sa.Column("content", sa.JSON, nullable=False),
        sa.Column("modified_at", sa.DateTime(timezone=True), nullable=False))
    op.create_index("ix_seo_articles_state", "seo_articles", ["state"])
    op.create_table("seo_article_changes",
        sa.Column("request_id", sa.String(128), primary_key=True),
        sa.Column("fingerprint", sa.String(64), nullable=False),
        sa.Column("resource_id", sa.String(128)),
        sa.Column("before", sa.JSON), sa.Column("result", sa.JSON))
    op.create_index("ix_seo_article_changes_resource_id", "seo_article_changes", ["resource_id"])


def downgrade():
    op.drop_table("seo_article_changes")
    op.drop_table("seo_articles")

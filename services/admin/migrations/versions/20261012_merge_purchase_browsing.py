"""Merge the independent purchase lifecycle and browsing history revisions.

Revision ID: 20261012_merge_purchase_browsing
Revises: 20261012_purchase_lifecycle, 20261012_browsing_history
"""

revision = "20261012_merge_purchase_browsing"
down_revision = ("20261012_purchase_lifecycle", "20261012_browsing_history")
branch_labels = None
depends_on = None


def upgrade():
    pass


def downgrade():
    pass

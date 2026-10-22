"""Unique country priorities and city priorities within each country."""
from alembic import op
import sqlalchemy as sa

revision = "20261021_geo_priorities"
down_revision = "20261019_cash_purchases"
branch_labels = None
depends_on = None


def upgrade():
    connection = op.get_bind()
    # Preserve the old relative order, including archived rows, while repairing
    # legacy zero/duplicate priorities. No records, relations or images removed.
    connection.execute(sa.text("""
        WITH ranked AS (
          SELECT id, ROW_NUMBER() OVER (
            PARTITION BY kind, CASE WHEN kind = 'destinations' THEN coalesce(details ->> 'country', '') ELSE '' END
            ORDER BY sort_order, created_at, id
          ) AS position FROM travel_records WHERE kind IN ('countries', 'destinations')
        ) UPDATE travel_records SET sort_order = (SELECT position FROM ranked WHERE ranked.id = travel_records.id),
            version = version + 1 WHERE id IN (SELECT id FROM ranked)
    """))
    connection.execute(sa.text("CREATE UNIQUE INDEX uq_country_priority ON travel_records (sort_order) WHERE kind = 'countries'"))
    connection.execute(sa.text("CREATE UNIQUE INDEX uq_destination_priority ON travel_records ((coalesce(details ->> 'country', '')), sort_order) WHERE kind = 'destinations'"))


def downgrade():
    op.drop_index("uq_destination_priority", table_name="travel_records")
    op.drop_index("uq_country_priority", table_name="travel_records")

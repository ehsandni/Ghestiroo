"""Explicit cash purchases; preserve existing installment contracts."""
import hashlib
import re
from alembic import op
import sqlalchemy as sa

revision = "20261019_cash_purchases"
down_revision = "20261012_merge_purchase_browsing"
branch_labels = None
depends_on = None

TERMS = "total > 0 AND ((payment_mode = 'installments' AND down_payment > 0 AND down_payment < total AND months > 0 AND fee >= 0 AND guarantee_amount > 0 AND first_due IS NOT NULL) OR (payment_mode = 'cash' AND down_payment = total AND months = 0 AND fee = 0 AND guarantee_amount = 0 AND first_due IS NULL AND original_required = false))"
OLD = ("total > 0 AND down_payment > 0 AND down_payment < total", "months > 0 AND fee >= 0 AND guarantee_amount > 0")
NAMING = {"ck": "ck_%(table_name)s_%(expression)s", "expression": lambda c, t: hashlib.sha256(str(c.sqltext).encode()).hexdigest()[:12]}

def upgrade():
    checks = sa.inspect(op.get_bind()).get_check_constraints("installment_cases")
    with op.batch_alter_table("installment_cases", naming_convention=NAMING) as batch:
        for check in checks:
            # PostgreSQL reflects extra parentheses around comparisons.
            compact = lambda text: re.sub(r"[\s()]", "", text).lower()
            if compact(check["sqltext"]) in {compact(old) for old in OLD}:
                name = check["name"] or "ck_installment_cases_" + hashlib.sha256(check["sqltext"].encode()).hexdigest()[:12]
                batch.drop_constraint(name, type_="check")
        batch.add_column(sa.Column("payment_mode", sa.String(20), nullable=False, server_default="installments"))
        batch.alter_column("first_due", existing_type=sa.Date(), nullable=True)
        batch.create_check_constraint("ck_case_payment_mode", "payment_mode IN ('installments', 'cash')")
        batch.create_check_constraint("ck_case_payment_terms", TERMS)

def downgrade():
    # Never silently destroy cash purchase history to restore the old schema.
    if op.get_bind().execute(sa.text("SELECT COUNT(*) FROM installment_cases WHERE payment_mode = 'cash'")).scalar():
        raise RuntimeError("Cash purchases exist; retain their history before downgrading.")
    with op.batch_alter_table("installment_cases", naming_convention=NAMING) as batch:
        batch.drop_constraint("ck_case_payment_terms", type_="check")
        batch.drop_constraint("ck_case_payment_mode", type_="check")
        batch.drop_column("payment_mode")
        batch.alter_column("first_due", existing_type=sa.Date(), nullable=False)
        for i, expression in enumerate(OLD): batch.create_check_constraint("ck_legacy_case_"+str(i), expression)

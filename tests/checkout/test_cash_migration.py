"""Migration round trip against a new disposable in-memory database only."""
import importlib.util
from pathlib import Path
import pytest
import sqlalchemy as sa
from alembic.migration import MigrationContext
from alembic.operations import Operations

def test_cash_migration_preserves_old_contract_and_rejects_invalid_cash_terms():
    path=Path(__file__).resolve().parents[2]/"services/admin/migrations/versions/20261019_cash_purchases.py"
    spec=importlib.util.spec_from_file_location("cash_migration",path)
    migration=importlib.util.module_from_spec(spec);spec.loader.exec_module(migration)
    engine=sa.create_engine("sqlite://")
    with engine.begin() as db:
        db.execute(sa.text("CREATE TABLE installment_cases (id TEXT PRIMARY KEY, total BIGINT NOT NULL, down_payment BIGINT NOT NULL, months INTEGER NOT NULL, fee BIGINT NOT NULL, guarantee_amount BIGINT NOT NULL, original_required BOOLEAN NOT NULL, first_due DATE NOT NULL, CHECK(total > 0 AND down_payment > 0 AND down_payment < total), CHECK(months > 0 AND fee >= 0 AND guarantee_amount > 0))"))
        db.execute(sa.text("INSERT INTO installment_cases VALUES ('old',1000,300,6,10,900,1,'2030-01-01')"))
        migration.op=Operations(MigrationContext.configure(db))
        migration.upgrade()
        old=db.execute(sa.text("SELECT total, down_payment, months, fee, first_due, payment_mode FROM installment_cases WHERE id='old'")).one()
        assert tuple(old)==(1000,300,6,10,'2030-01-01','installments')
        db.execute(sa.text("INSERT INTO installment_cases VALUES ('cash',1000,1000,0,0,0,0,NULL,'cash')"))
        with pytest.raises(RuntimeError,match="Cash purchases exist"): migration.downgrade()
        for changes in ("fee=1", "months=3", "guarantee_amount=1", "down_payment=300", "first_due='2030-01-01'", "original_required=1", "payment_mode='forged'"):
            with pytest.raises(sa.exc.IntegrityError): db.execute(sa.text("UPDATE installment_cases SET "+changes+" WHERE id='cash'"))
        db.execute(sa.text("DELETE FROM installment_cases WHERE id='cash'"))
        migration.downgrade()
        assert 'payment_mode' not in {c['name'] for c in sa.inspect(db).get_columns('installment_cases')}
        assert db.execute(sa.text("SELECT fee FROM installment_cases WHERE id='old'")).scalar()==10
    engine.dispose()

"""Deployment initialization, serialized across PostgreSQL app instances."""
import os
from pathlib import Path
from alembic import command
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import select, text
from .db import engine, SessionLocal
from .models import Staff, Policy

LOCK_ID = 71630620261007


def migration_config():
    root = Path(__file__).parent
    config = Config(str(root / "alembic.ini"))
    config.set_main_option("script_location", str(root / "migrations"))
    return config


def verify_schema():
    expected = set(ScriptDirectory.from_config(migration_config()).get_heads())
    with engine.connect() as connection:
        actual = set(MigrationContext.configure(connection).get_current_heads())
    if actual != expected:
        raise RuntimeError("Database migrations are incomplete; run python -m services.admin.initialize.")


def initialize():
    if os.getenv("ADMIN_REQUIRE_POSTGRES") == "true" and len(os.getenv("ADMIN_BRIDGE_SECRET", "")) < 32:
        raise RuntimeError("ADMIN_BRIDGE_SECRET must contain at least 32 characters.")
    with engine.connect() as lock_connection:
        postgres = engine.dialect.name == "postgresql"
        if postgres:
            lock_connection.execute(text("SELECT pg_advisory_lock(:key)"), {"key": LOCK_ID})
            lock_connection.commit()
        try:
            # Local compatibility migrations can form an independent branch.
            # Apply each real head; verify_schema checks the complete head set.
            command.upgrade(migration_config(), "heads")
            from .security import passwords
            with SessionLocal.begin() as db:
                from .profile_import import import_profiles
                import_profiles(db)
                if not db.scalar(select(Staff.id).limit(1)):
                    password = os.getenv("ADMIN_BOOTSTRAP_PASSWORD", "")
                    if len(password) < 14:
                        raise RuntimeError("Set ADMIN_BOOTSTRAP_PASSWORD (at least 14 characters) before first startup.")
                    db.add(Staff(username=os.getenv("ADMIN_BOOTSTRAP_USER", "admin").lower(), name="مدیر قسطی‌رو", role="owner", password_hash=passwords.hash(password)))
                if not db.scalar(select(Policy.id).limit(1)):
                    for months in [3, 4, 6, 9, 12]:
                        db.add(Policy(name=f"اقساط {months} ماهه", months=months, terms="مبلغ پیش‌پرداخت، هزینه اقساط و ضمانت در پیشنهاد قطعی هر پرونده تعیین می‌شود."))
        finally:
            if postgres:
                lock_connection.execute(text("SELECT pg_advisory_unlock(:key)"), {"key": LOCK_ID})
                lock_connection.commit()
    verify_schema()


if __name__ == "__main__":
    initialize()

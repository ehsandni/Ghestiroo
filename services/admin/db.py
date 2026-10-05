import os
from pathlib import Path
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env.admin.local", override=False)
DATA = Path(os.getenv("ADMIN_DATA_DIR", str(ROOT / "data/admin")))
DATA.mkdir(parents=True, exist_ok=True)
DATABASE_URL = os.getenv("ADMIN_DATABASE_URL", f"sqlite:///{DATA / 'admin.db'}")
engine = create_engine(DATABASE_URL, pool_pre_ping=True, connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {"connect_timeout": 5})
if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def sqlite_fk(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")
SessionLocal = sessionmaker(engine, expire_on_commit=False)

class Base(DeclarativeBase):
    pass

def session():
    with SessionLocal() as db:
        try:
            yield db
            db.commit()
        except BaseException:
            db.rollback()
            for path in db.info.get("new_uploads", []):
                path.unlink(missing_ok=True)
            raise

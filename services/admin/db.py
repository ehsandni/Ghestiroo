import os
from pathlib import Path
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.engine import URL
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env.admin.local", override=False)
DATA = Path(os.getenv("ADMIN_DATA_DIR", str(ROOT / "data/admin")))
DATA.mkdir(parents=True, exist_ok=True)
DATABASE_URL = os.getenv("ADMIN_DATABASE_URL")
if not DATABASE_URL and os.getenv("PGHOST"):
    DATABASE_URL = URL.create("postgresql+psycopg", username=os.environ["PGUSER"], password=os.environ["PGPASSWORD"], host=os.environ["PGHOST"], port=int(os.getenv("PGPORT", "5432")), database=os.environ["PGDATABASE"])
if not DATABASE_URL:
    if os.getenv("ADMIN_REQUIRE_POSTGRES") == "true":
        raise RuntimeError("Configure PostgreSQL before starting the admin service.")
    DATABASE_URL = f"sqlite:///{DATA / 'admin.db'}"
is_sqlite = str(DATABASE_URL).startswith("sqlite")
if os.getenv("ADMIN_REQUIRE_POSTGRES") == "true" and is_sqlite:
    raise RuntimeError("The container deployment requires PostgreSQL.")
pool_options = {} if is_sqlite else dict(
    pool_size=int(os.getenv("ADMIN_DB_POOL_SIZE", "12")),
    max_overflow=int(os.getenv("ADMIN_DB_MAX_OVERFLOW", "4")),
    pool_timeout=int(os.getenv("ADMIN_DB_POOL_TIMEOUT", "5")),
)
engine = create_engine(DATABASE_URL, pool_pre_ping=True, connect_args={"check_same_thread": False} if is_sqlite else {"connect_timeout": 5}, **pool_options)
if is_sqlite:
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

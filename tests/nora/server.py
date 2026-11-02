"""Run only on loopback with disposable synthetic state for browser/contract QA."""
import os
import tempfile
from datetime import timedelta

temporary = tempfile.TemporaryDirectory(prefix="ghestiroo-nora-test-")
port=int(os.getenv('NORA_TEST_PORT','18048'))
os.environ["ADMIN_DATABASE_URL"] = "sqlite:///"+temporary.name.replace("\\", "/")+"/test.db"
os.environ["ADMIN_DATA_DIR"] = temporary.name
os.environ["ADMIN_SECURE_COOKIES"] = "false"
os.environ["NORA_CONNECTOR_ALLOW_LOCAL"] = "true"
os.environ["NEXT_PUBLIC_APP_URL"] = f"http://127.0.0.1:{port}"
os.environ["ADMIN_ALLOWED_ORIGINS"] = f"http://127.0.0.1:{port}"

from services.admin.app import app
from services.admin.db import Base, engine, SessionLocal
from services.admin.models import Staff, LoginSession, Catalog, now
from services.admin.nora_models import NoraConnection
from services.admin.security import hash_token

Base.metadata.create_all(engine)
with SessionLocal.begin() as db:
    db.add(Staff(id="a"*32, username="fixture", name="کارمند آزمایشی", role="owner", password_hash="unused"))
    db.flush()
    db.add(LoginSession(staff_id="a"*32, token_hash=hash_token("fixture-admin"), csrf="fixture-csrf", expires_at=now()+timedelta(hours=1)))
    db.add(NoraConnection(id="b"*32, staff_id="a"*32, token_hash=hash_token("s"*64), scopes=["catalog", "admin"], nora_origin="http://127.0.0.1:18050", expires_at=now()+timedelta(days=1)))
    db.add(Catalog(kind="hotels", title="هتل آزمایشی اتصال", currency="IRT", price=1200000))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=port, lifespan="off", access_log=False)

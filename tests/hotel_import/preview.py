"""Disposable admin instance for browser tests; no shared data or env files."""
import atexit
import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
temporary = tempfile.TemporaryDirectory(prefix="ghestiroo-import-browser-", ignore_cleanup_errors=True)
atexit.register(temporary.cleanup)
os.environ.update(ADMIN_DATABASE_URL="sqlite:///"+str(Path(temporary.name)/"browser.db"), ADMIN_DATA_DIR=temporary.name,
                  ADMIN_REQUIRE_POSTGRES="false", ADMIN_AUTO_MIGRATE="true", ADMIN_SECURE_COOKIES="false",
                  ADMIN_ALLOWED_ORIGINS="http://127.0.0.1:3179", ADMIN_BRIDGE_SECRET="import-browser-test-"+"0"*40,
                  WEBSITE_PROFILE_DIR=str(Path(temporary.name)/"no-profiles"),
                  ADMIN_BOOTSTRAP_USER="importtest", ADMIN_BOOTSTRAP_PASSWORD="Import-test-only-password-9187")

from services.admin.initialize import initialize
from services.admin.db import SessionLocal
from services.admin.models import Catalog

initialize()
with SessionLocal.begin() as db:
    db.add(Catalog(id="country-ir",kind="countries",title="ایران",status="published",details={"flag":"IR"}))
    db.flush()
    db.add(Catalog(id="dest-tehran",kind="destinations",title="تهران",status="published",details={"country":"country-ir","province":"تهران"}))
    db.add(Catalog(id="tour-import-browser",kind="tours",title="تور آزمون گزارش خطا",status="draft",details={"scope":"international","nights":3}))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("services.admin.app:app", host="127.0.0.1", port=3179, log_level="warning")

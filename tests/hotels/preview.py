import os
import sys
import tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from fixtures import seed, BRIDGE
with tempfile.TemporaryDirectory(prefix="ghestiroo-hotels-preview-", ignore_cleanup_errors=True) as directory:
    os.environ.update(ADMIN_DATABASE_URL="sqlite:///" + str(Path(directory) / "hotels.db"), ADMIN_DATA_DIR=directory,
        ADMIN_REQUIRE_POSTGRES="false", ADMIN_AUTO_MIGRATE="true", ADMIN_BRIDGE_SECRET=BRIDGE,
        ADMIN_BOOTSTRAP_USER="hoteltest", ADMIN_BOOTSTRAP_PASSWORD="Hotel-test-only-password-9876", ADMIN_SECURE_COOKIES="false")
    from services.admin.initialize import initialize
    from services.admin.db import SessionLocal, engine
    initialize()
    with SessionLocal.begin() as db: seed(db)
    import uvicorn
    try: uvicorn.run("services.admin.app:app", host="127.0.0.1", port=3148, log_level="warning")
    finally: engine.dispose()

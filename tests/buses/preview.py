"""Disposable bus UI preview; binds localhost and contains ONLY synthetic data."""
import os
import sys
import tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
with tempfile.TemporaryDirectory(prefix="ghestiroo-bus-preview-",ignore_cleanup_errors=True) as directory:
    os.environ.update(ADMIN_DATABASE_URL="sqlite:///"+str(Path(directory)/"preview.db"),ADMIN_DATA_DIR=directory,WEBSITE_PROFILE_DIR=str(Path(directory)/"profiles"),ADMIN_AUTO_MIGRATE="true",ADMIN_REQUIRE_POSTGRES="false",ADMIN_BOOTSTRAP_USER="bustest",ADMIN_BOOTSTRAP_PASSWORD="Bus-test-only-Password-4689",ADMIN_BRIDGE_SECRET="bus-test-only-bridge-secret-123456789",ADMIN_SECURE_COOKIES="false",ADMIN_ALLOWED_ORIGINS="http://127.0.0.1:3164,http://127.0.0.1:3174")
    from services.admin.initialize import initialize
    from services.admin.db import SessionLocal,engine
    from fixtures import seed
    initialize()
    with SessionLocal.begin() as db: seed(db)
    import uvicorn
    try: uvicorn.run("services.admin.app:app",host="127.0.0.1",port=3164,log_level="warning")
    finally: engine.dispose()

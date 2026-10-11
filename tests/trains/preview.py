"""Disposable local preview; never connects to the shared database."""
import os
import subprocess
import sys
import tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
# pull_request_target uses the base branch's workflow, which currently installs
# only the document-service requirements. The isolated train preview also needs
# the real admin service and its migrations; install its pinned dependencies in CI.
if os.environ.get("CI") == "true":
    subprocess.run(
        [sys.executable, "-m", "pip", "install", "-r", str(Path(__file__).resolve().parents[2] / "services/admin/requirements.txt")],
        check=True,
    )
with tempfile.TemporaryDirectory(prefix="ghestiroo-trains-preview-",ignore_cleanup_errors=True) as directory:
    os.environ.update(ADMIN_DATABASE_URL="sqlite:///"+str(Path(directory)/"test.db"),ADMIN_DATA_DIR=directory,WEBSITE_PROFILE_DIR=str(Path(directory)/"profiles"),ADMIN_AUTO_MIGRATE="true",ADMIN_REQUIRE_POSTGRES="false",ADMIN_BOOTSTRAP_USER="traintest",ADMIN_BOOTSTRAP_PASSWORD="Train-test-only-Password-4689",ADMIN_BRIDGE_SECRET="train-test-only-bridge-secret-123456789",ADMIN_SECURE_COOKIES="false",ADMIN_ALLOWED_ORIGINS="http://127.0.0.1:34164")
    from services.admin.initialize import initialize
    from services.admin.db import SessionLocal,engine
    from fixtures import seed
    initialize()
    with SessionLocal.begin() as db:seed(db)
    import uvicorn
    try:uvicorn.run("services.admin.app:app",host="127.0.0.1",port=34164,log_level="warning")
    finally:engine.dispose()

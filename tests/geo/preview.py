"""Disposable browser fixture; never reads or writes the owner's catalog."""
import atexit
import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
temporary=tempfile.TemporaryDirectory(prefix="ghestiroo-geo-browser-",ignore_cleanup_errors=True)
atexit.register(temporary.cleanup)
os.environ.update(ADMIN_DATABASE_URL="sqlite:///"+str(Path(temporary.name)/"browser.db"),ADMIN_DATA_DIR=temporary.name,
                  ADMIN_REQUIRE_POSTGRES="false",ADMIN_AUTO_MIGRATE="true",ADMIN_SECURE_COOKIES="false",
                  ADMIN_ALLOWED_ORIGINS="http://127.0.0.1:3187",
                  WEBSITE_PROFILE_DIR=str(Path(temporary.name)/"no-profiles"),
                  ADMIN_BOOTSTRAP_USER="geotest",ADMIN_BOOTSTRAP_PASSWORD="Geo-test-only-password-7285")
from services.admin.initialize import initialize
from services.admin.db import SessionLocal
from services.admin.models import Catalog
initialize()
with SessionLocal.begin() as db:
    db.add_all([Catalog(id="geo-tr",kind="countries",title="ترکیه",status="published",sort_order=1,details={"flag":"TR"}),
                Catalog(id="geo-ae",kind="countries",title="امارات",status="published",sort_order=2,details={"flag":"AE"})])
    db.flush()
    db.add_all([Catalog(id="geo-ist",kind="destinations",title="استانبول",status="published",sort_order=1,details={"country":"geo-tr","airport":"IST","featured":True}),
                Catalog(id="geo-ank",kind="destinations",title="آنکارا",status="draft",sort_order=2,details={"country":"geo-tr","airport":"ESB"}),
                Catalog(id="geo-dxb",kind="destinations",title="دبی",status="published",sort_order=1,details={"country":"geo-ae","airport":"DXB"})])
if __name__=="__main__":
    import uvicorn
    uvicorn.run("services.admin.app:app",host="127.0.0.1",port=3187,log_level="warning")

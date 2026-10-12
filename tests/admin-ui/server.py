"""Disposable UI-test server. Never imports the real development database."""
import os
import sys
import tempfile
from pathlib import Path
from datetime import datetime, timedelta, timezone
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
with tempfile.TemporaryDirectory(prefix="ghestiroo-admin-ui-") as directory:
    os.environ.update(ADMIN_DATABASE_URL="sqlite:///"+str(Path(directory)/"test.db"), ADMIN_DATA_DIR=directory,
                      WEBSITE_PROFILE_DIR=str(Path(directory)/"profiles"), ADMIN_AUTO_MIGRATE="true", ADMIN_REQUIRE_POSTGRES="false",
                      ADMIN_BOOTSTRAP_USER="uitest", ADMIN_BOOTSTRAP_PASSWORD="UI-test-only-Password-4689",
                      ADMIN_BRIDGE_SECRET="ui-test-only-bridge-secret-123456789", ADMIN_SECURE_COOKIES="false",
                      ADMIN_ALLOWED_ORIGINS="http://127.0.0.1:3141")
    from services.admin.initialize import initialize
    from services.admin.db import SessionLocal, engine
    from services.admin.models import WebsiteUser, WebsiteLoginEvent, WebsiteBrowsingEvent
    initialize()
    at = datetime.now(timezone.utc)
    with SessionLocal.begin() as db:
        for index in range(34):
            identifier = str(uuid4())
            db.add(WebsiteUser(id=identifier, name=f"Test{index:02} Person", first_name=f"Test{index:02}", last_name="Person",
                              email=f"sample{index:02}@example.test", phone=f"0911111{index:04}", password_hash="test-only-not-a-real-password",
                              created_at=at-timedelta(days=index), last_login_at=at if index==0 else at-timedelta(days=8) if index==1 else None))
            db.flush()
            if index == 0:
                db.add_all([WebsiteLoginEvent(user_id=identifier,occurred_at=at), WebsiteLoginEvent(user_id=identifier,occurred_at=at-timedelta(minutes=1))])
                # Include two older rows to catch a missing latest-ten limit, and
                # different services to exercise the actual administrator view.
                services = [("tour", "", "تور پاریس", "تهران", "پاریس"),
                            ("hotel", "", "هتل شیراز", "", "شیراز"),
                            ("ticket", "flight", "پرواز استانبول", "تهران", "استانبول"),
                            ("ticket", "train", "قطار مشهد", "تهران", "مشهد"),
                            ("ticket", "bus", "اتوبوس اصفهان", "شیراز", "اصفهان")]
                for visit in range(12):
                    kind, transport, title, origin, destination = services[visit % len(services)]
                    db.add(WebsiteBrowsingEvent(user_id=identifier, occurred_at=at-timedelta(minutes=visit),
                              kind=kind, transport=transport, title=f"{title} — بررسی {visit:02}",
                              item_id=f"{visit+1:032x}", scope="international" if visit % 5 in {0, 2} else "domestic",
                              origin=origin, destination=destination, target_key=f"{visit:064x}"))
            elif index == 1:
                db.add(WebsiteBrowsingEvent(user_id=identifier, occurred_at=at, kind="tour",
                          title="PRIVATE-OTHER-ACCOUNT-VISIT", origin="تبریز", destination="یزد", target_key="f"*64))
    import uvicorn
    try:
        uvicorn.run("services.admin.app:app",host="127.0.0.1",port=3141,log_level="warning")
    finally:
        engine.dispose()

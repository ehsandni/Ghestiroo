"""Disposable full-stack carrier-logo fixture; never touches shared data."""
import os
import runpy
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
with tempfile.TemporaryDirectory(prefix="ghestiroo-company-logos-", ignore_cleanup_errors=True) as directory:
    os.environ.update(ADMIN_DATABASE_URL="sqlite:///" + str(Path(directory) / "test.db"), ADMIN_DATA_DIR=directory,
                      ADMIN_AUTO_MIGRATE="true", ADMIN_REQUIRE_POSTGRES="false", ADMIN_BOOTSTRAP_USER="logotest",
                      ADMIN_BOOTSTRAP_PASSWORD="Logo-test-only-Password-4689", ADMIN_SECURE_COOKIES="false",
                      ADMIN_BRIDGE_SECRET="logo-test-only-bridge-secret-123456789", WEBSITE_PROFILE_DIR=str(Path(directory) / "profiles"))
    from services.admin.initialize import initialize
    from services.admin.db import SessionLocal
    from services.admin.models import Catalog, ManagedFile
    from services.admin.storage import UPLOADS
    from services.admin.flight_rules import validate_flight
    from PIL import Image
    initialize()
    with SessionLocal.begin() as db:
        db.add_all([
            Catalog(id='logo-country-ir', kind='countries', title='ایران', status='published', sort_order=1, details={'flag':'IR'}),
            Catalog(id='logo-city-tehran', kind='destinations', title='تهران', status='published', sort_order=1, details={'country':'logo-country-ir','airport':'THR'}),
            Catalog(id='logo-city-shiraz', kind='destinations', title='شیراز', status='published', sort_order=2, details={'country':'logo-country-ir','airport':'SYZ'}),
        ])
        rail = runpy.run_path(str(ROOT / "tests/trains/fixtures.py"))["seed"](db)
        buses = runpy.run_path(str(ROOT / "tests/buses/fixtures.py"))["seed"](db)
        flight = Catalog(id="logo-flight-company", kind="airlines", title="هواپیمایی لوگو", status="published", details={"transport":"flight"})
        bus = Catalog(id="logo-bus-company", kind="airlines", title="اتوبوس لوگو", status="published", details={"transport":"bus"})
        db.add_all([flight, bus])
        for company in (flight, rail["carrier"], bus):
            file_id = {"flight":"1", "train":"2", "bus":"3"}[company.details["transport"]] * 32
            filename = file_id + ".webp"
            Image.new("RGBA", (80, 40), (30, 140, 170, 180)).save(UPLOADS / filename, "WEBP")
            db.add(ManagedFile(id=file_id, path=filename, name="logo.webp", mime="image/webp", size=(UPLOADS / filename).stat().st_size, private=False))
            company.details = {**company.details, "image":file_id}
        buses["bus-snapshot"].details = {**buses["bus-snapshot"].details, "company":bus.id}
        d = dict(scope="domestic", transport="flight", origin="تهران", destination_text="کیش", origin_airport="THR", destination_airport="KIH",
                 departure="2030-01-10", time="08:00", arrival="10:00", arrival_date="2030-01-10", airline=flight.id,
                 availability="available", trip_type="one-way", down_payment=3000000, monthly_installment=750000,
                 price_valid_until="2030-01-09", installment_terms="شرایط فقط برای آزمون")
        values = dict(currency="IRT", status="published")
        validate_flight(d, values)
        db.add(Catalog(id="logo-flight", kind="tickets", title="پرواز لوگو", status="published", currency="IRT", price=values["price"], details=d))
    import uvicorn
    uvicorn.run("services.admin.app:app", host="127.0.0.1", port=34264)

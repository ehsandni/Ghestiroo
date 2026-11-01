"""Real admin API with disposable sample catalogs; no shared accounts or database."""
import importlib.util
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
with tempfile.TemporaryDirectory(prefix="ghestiroo-payment-preview-", ignore_cleanup_errors=True) as directory:
    os.environ.update(ADMIN_DATABASE_URL="sqlite:///" + str(Path(directory) / "preview.db"), ADMIN_DATA_DIR=directory,
        ADMIN_REQUIRE_POSTGRES="false", ADMIN_AUTO_MIGRATE="true", WEBSITE_PROFILE_DIR=str(Path(directory) / "profiles"),
        ADMIN_BRIDGE_SECRET="payment-preview-test-only-secret-123456789", ADMIN_SECURE_COOKIES="false", ADMIN_ALLOWED_ORIGINS="http://127.0.0.1:34169",
        ADMIN_BOOTSTRAP_USER="paymentpreview", ADMIN_BOOTSTRAP_PASSWORD="Payment-test-only-password-9876")
    from services.admin.initialize import initialize
    from services.admin.db import SessionLocal, engine
    from services.admin.models import Catalog, Setting
    from services.admin.flight_rules import validate_flight
    initialize()
    with SessionLocal.begin() as db:
        for kind in ("hotels", "trains", "buses"):
            spec = importlib.util.spec_from_file_location("payment_fixture_" + kind, ROOT / "tests" / kind / "fixtures.py")
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            module.seed(db)
        details = dict(scope="domestic", transport="flight", origin="تهران", destination_text="کیش", origin_airport="THR", destination_airport="KIH",
            departure="2030-01-10", time="08:00", arrival_date="2030-01-10", arrival="10:00", flight_number="TEST101", trip_type="one-way",
            capacity=9, availability="available", cash_price=10000000, deposit_percent=30, monthly_interest_percent=6, price_valid_until="2030-01-09")
        for identifier, title in (("air-a","ایرلاین داخلی الف"),("air-b","ایرلاین داخلی ب"),("air-c","ایرلاین خارجی ج")):
            db.add(Catalog(id=identifier,kind="airlines",title=title,status="published",details={"transport":"flight"}))
        details["airline"] = "air-a"
        values = dict(status="published", currency="IRT")
        validate_flight(details, values)
        db.add(Catalog(id="payment-flight", kind="tickets", title="پرواز آزمایشی", status="published", currency="IRT", price=values["price"], details=details))
        for identifier, changes in (("payment-flight-b",{"airline":"air-b","time":"15:00","arrival":"17:00"}),("payment-flight-international",{"airline":"air-c","scope":"international","destination_text":"دبی","destination_airport":"DXB"})):
            variant={**details,**changes}
            values=dict(status="published",currency="IRT")
            validate_flight(variant,values)
            db.add(Catalog(id=identifier,kind="tickets",title=identifier,status="published",currency="IRT",price=values["price"],details=variant))
        db.merge(Setting(key="exchange", value={"USD":80000,"EUR":90000,"TRY":2000}))
        db.add(Catalog(id="dated-cards",kind="tours",title="تور تعرفه اتاق‌ها",status="published",currency="EUR",details={
            "scope":"international","country":"hotel-country-tr","transport":"flight","origin":"تهران","nights":6,"duration":7,
            "price_mode":"dated","deposit_percent":30,"monthly_interest_percent":6,"default_months":12,"hotels":["hotel-istanbul"],
            "departures":[{"external_id":"cards-date","departure":"2030-01-10","return_date":"2030-01-16","availability":"on_request","capacity":0}],
            "dated_rates":[{"external_id":"cards-eur","departure_id":"cards-date","hotel_id":"hotel-istanbul","room":"Standard","board":"UALL","double":"348 EUR","single":"480 EUR","child_bed":"70 EUR","child_no_bed":"40000000","infant":"4990000","flight_adult":"42000000","flight_child":"38000000"},
                           {"external_id":"cards-usd","departure_id":"cards-date","hotel_id":"hotel-istanbul","room":"Deluxe","board":"BB","double":"400 USD","single":"600 USD","flight_adult":"42000000"}]}))
    import uvicorn
    try:
        uvicorn.run("services.admin.app:app", host="127.0.0.1", port=34169, log_level="warning")
    finally:
        engine.dispose()

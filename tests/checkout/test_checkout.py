"""Checkout integration tests; a disposable DB, never the shared development DB.

Run separately like the existing rail/bus/hotel suites because each suite owns
its process-level SQLAlchemy configuration.
"""
import json
import os
import runpy
import tempfile
from copy import deepcopy
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit
from uuid import uuid4

import pytest

ROOT = Path(__file__).resolve().parents[2]
TEMP = tempfile.TemporaryDirectory(prefix="ghestiroo-checkout-test-", ignore_cleanup_errors=True)
BRIDGE = "checkout-test-only-bridge-secret-at-least-32-characters"
TEST_DATABASE = os.getenv("ADMIN_TEST_DATABASE_URL", "")
if TEST_DATABASE:
    assert urlsplit(TEST_DATABASE).path.removeprefix("/").startswith("ghestiroo_admin_test_"), "Only a dedicated test database may be used"
os.environ.update(ADMIN_DATABASE_URL=TEST_DATABASE or "sqlite:///" + str(Path(TEMP.name) / "checkout.db"), ADMIN_DATA_DIR=TEMP.name,
                  ADMIN_REQUIRE_POSTGRES="false", ADMIN_AUTO_MIGRATE="false", ADMIN_BRIDGE_SECRET=BRIDGE,
                  WEBSITE_PROFILE_DIR=str(Path(TEMP.name) / "profiles"))

from fastapi.testclient import TestClient
from sqlalchemy import func, select, text
from services.admin.app import app
from services.admin.db import Base, SessionLocal, engine
from services.admin.models import Activity, Case, Catalog, Customer, Installment, Payment, Policy, Setting, TravelRequest, WebsiteUser
from services.admin.flight_pricing import flight_plans


@pytest.fixture
def client():
    if engine.dialect.name == "postgresql":
        # A second guard at the destructive operation; this fixture never
        # truncates a supplied development or production database.
        assert TEST_DATABASE and engine.url.database.startswith("ghestiroo_admin_test_")
        Base.metadata.create_all(engine)
        names = ", ".join(engine.dialect.identifier_preparer.quote(table.name) for table in Base.metadata.tables.values())
        with engine.begin() as connection: connection.execute(text("TRUNCATE TABLE " + names + " RESTART IDENTITY CASCADE"))
    else:
        Base.metadata.drop_all(engine)
        Base.metadata.create_all(engine)
    with SessionLocal.begin() as db:
        db.add_all(Policy(name=f"طرح {months}", months=months, terms="شرایط قطعی آزمون", original_required=True) for months in (3, 4, 6, 9, 12))
    client = TestClient(app, follow_redirects=False)
    yield client
    client.close()


def account():
    identifier = str(uuid4())
    with SessionLocal.begin() as db:
        db.add(WebsiteUser(id=identifier, email=identifier + "@test.invalid", name="مشتری آزمون", phone="09" + str(int(uuid4().hex[:12], 16))[:9], password_hash="unused"))
    return {"Authorization": "Bearer " + BRIDGE, "x-customer-id": identifier}


def person():
    return dict(first_name="مسافر", last_name="آزمون", gender="female", nationality="IR", birth_date="1990-01-01", document_type="national_id", document_number="0123456789")


def flight(client, headers, *, legacy=False):
    identifier = uuid4().hex
    details = dict(scope="domestic", transport="flight", origin="تهران", destination_text="کیش", departure="2030-01-10",
                   time="08:00", capacity=9, down_payment=12, monthly_installment=9, installment_months=12,
                   trip_type="round-trip", return_date="2030-01-15", return_time="12:00")
    if not legacy: details.update(cash_price=10_000_000, deposit_percent=30, monthly_interest_percent=6)
    from services.admin.flight_rules import validate_flight
    values = {"status": "published", "currency": "IRT"}
    validate_flight(details, values)
    plan = next(p for p in flight_plans(details) if p["months"] == (12 if legacy else 6))
    with SessionLocal.begin() as db:
        db.add(Catalog(id=identifier, kind="tickets", title="پرواز آزمون", status="published", currency="IRT", price=values["price"], details=details))
    payload = dict(submission_key=uuid4().hex, flight_id=identifier, offer_version=1, travelers=1, passengers=[person()],
                   installment_months=plan["months"], quote={k: plan[k] for k in ("price", "down_payment", "monthly_installment")} | {"currency": "IRT"})
    response = client.post("/internal/customer/flight-requests", headers=headers, json=payload)
    assert response.status_code == 200, response.text
    return response.json()["id"], identifier


def checkout(client, headers, identifier):
    response = client.get(f"/internal/customer/requests/{identifier}/checkout", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def confirm(client, headers, identifier, quote, months=6, **changes):
    return client.post(f"/internal/customer/requests/{identifier}/confirm", headers=headers,
                       data={"months": months, "fingerprint": quote["fingerprint"], "accepted": "yes", **changes})


def test_authoritative_checkout_idempotency_consent_and_access(client):
    headers = account()
    identifier, _ = flight(client, headers)
    quote = checkout(client, headers, identifier)
    assert quote["status"] == "ready" and [p["months"] for p in quote["plans"]] == [3, 4, 6, 9, 12]
    plan = quote["plans"][2]
    assert plan["total"] == plan["down_payment"] + 6 * plan["monthly_installment"]
    assert plan["guarantee_amount"] == plan["total"] - plan["down_payment"] and plan["original_required"]
    assert plan["first_due_rule"] == "one_calendar_month_after_guarantee_approval"
    assert confirm(client, headers, identifier, quote, accepted="no").status_code == 400
    assert confirm(client, headers, identifier, quote, total="1").status_code == 400
    assert confirm(client, headers, identifier, quote, months=5).status_code == 400
    assert confirm(client, headers, identifier, quote, fingerprint="bad").status_code == 409
    assert client.get(f"/internal/customer/requests/{identifier}/checkout").status_code == 401
    assert client.get(f"/internal/customer/requests/{identifier}/checkout", headers=account()).status_code == 404
    result = confirm(client, headers, identifier, quote)
    assert result.status_code == 200, result.text
    assert confirm(client, headers, identifier, quote).json() == result.json()
    assert confirm(client, headers, identifier, quote, months=12).status_code == 409
    assert confirm(client, headers, identifier, quote, fingerprint="different").status_code == 409
    assert checkout(client, headers, identifier)["status"] == "confirmed"
    with SessionLocal() as db:
        case = db.get(Case, result.json()["case_id"])
        assert case.state == "awaiting_deposit" and not case.contract_accepted_at
        assert case.total == plan["total"] and case.months == 6
        assert case.checkout_snapshot["source_request_id"] == identifier
        assert case.checkout_snapshot["accepted_at"]
        assert db.scalar(select(func.count()).select_from(Case)) == 1
        assert db.scalar(select(func.count()).select_from(Installment)) == 0


@pytest.mark.parametrize("change", ["price", "policy", "guarantee", "archive", "departure"])
def test_change_after_quote_never_charges_stale_terms(client, change):
    headers = account()
    identifier, product_id = flight(client, headers)
    quote = checkout(client, headers, identifier)
    with SessionLocal.begin() as db:
        if change == "price":
            row = db.get(Catalog, product_id); row.details = {**row.details, "cash_price": 11_000_000}
        elif change == "archive": db.get(Catalog, product_id).status = "archived"
        elif change == "departure":
            row = db.get(Catalog, product_id); row.details = {**row.details, "departure": "2030-01-11"}
        elif change == "policy": db.scalar(select(Policy).where(Policy.months == 6)).terms = "شرایط تازه"
        else: db.add(Setting(key="purchase_checkout", value={"guarantee_bps": 12000}))
    assert confirm(client, headers, identifier, quote).status_code == 409
    with SessionLocal() as db: assert db.scalar(select(func.count()).select_from(Case)) == 0


def test_legacy_price_not_reinterpreted_and_inactive_policy_not_offered(client):
    headers = account()
    identifier, _ = flight(client, headers, legacy=True)
    quote = checkout(client, headers, identifier)
    assert len(quote["plans"]) == 1 and quote["plans"][0]["months"] == 12
    assert quote["plans"][0]["cash"] is None and quote["plans"][0]["total"] == 120
    with SessionLocal.begin() as db: db.scalar(select(Policy).where(Policy.months == 12)).active = False
    assert checkout(client, headers, identifier)["status"] == "needs_quote"


def test_manual_quote_keeps_exact_fee_and_last_installment_then_accepts(client):
    headers = account()
    identifier, _ = flight(client, headers)
    with SessionLocal.begin() as db:
        lead = db.get(TravelRequest, identifier)
        case = Case(code="manual", customer_id=lead.customer_id, title="پیشنهاد قطعی", total=1000, down_payment=300, fee=3,
                    months=6, guarantee_amount=900, first_due=date(2030, 1, 1), terms="شرایط اختصاصی",
                    checkout_snapshot={"version": 1, "source_request_id": lead.id, "awaiting_consent": True})
        db.add(case); db.flush(); lead.case_id = case.id
    quote = checkout(client, headers, identifier)
    assert quote["status"] == "ready" and len(quote["plans"]) == 1
    plan = quote["plans"][0]
    assert plan["total"] == 1003 and plan["monthly_installment"] == 117 and plan["last_installment"] == 118
    assert plan["guarantee_amount"] == 900 and "شرایط اختصاصی" in plan["terms"]
    result = confirm(client, headers, identifier, quote)
    assert result.status_code == 200, result.text
    with SessionLocal() as db:
        case = db.get(Case, result.json()["case_id"])
        assert case.total == 1000 and case.fee == 3
        assert case.checkout_snapshot["original_proposal_first_due"] == "2030-01-01"


def test_partially_paid_legacy_case_is_not_relabelled(client):
    headers = account()
    identifier, _ = flight(client, headers)
    with SessionLocal.begin() as db:
        lead = db.get(TravelRequest, identifier)
        case = Case(code="legacy", customer_id=lead.customer_id, title="قدیمی", total=1000, down_payment=300, months=6,
                    guarantee_amount=900, first_due=date(2030, 1, 1), terms="شرایط قدیمی")
        db.add(case); db.flush(); lead.case_id = case.id
        db.add(Payment(case_id=case.id, kind="deposit", amount=100, reference="old-payment", status="approved"))
    assert checkout(client, headers, identifier)["status"] == "confirmed"
    with SessionLocal() as db: assert db.scalar(select(Case)).checkout_snapshot is None


def test_unpriced_visa_needs_staff_quote(client):
    headers = account()
    response = client.post("/internal/customer/requests", headers=headers, data={"submission_key": uuid4().hex, "kind": "travel", "service": "visa", "title": "درخواست ویزا", "travelers": "1", "body": "بررسی ویزا"})
    assert response.status_code == 200, response.text
    quote = checkout(client, headers, response.json()["id"])
    assert quote["status"] == "needs_quote" and not quote["plans"]


def test_hotel_group_stay_quote_and_foreign_inquiry(client):
    headers = account()
    room = runpy.run_path(str(ROOT / "tests/hotels/fixtures.py"))["room"]()
    with SessionLocal.begin() as db:
        db.add(Catalog(id="hotel", kind="hotels", title="هتل آزمون", status="published", details=dict(scope="domestic", city="کیش", address="نشانی", deposit_percent=30, monthly_interest_percent=6, price_source="test", room_offers=[room])))
    hotels = client.get("/internal/hotels", params=dict(checkin="2030-01-10", checkout="2030-01-13", rooms=2, guests=4)).json()
    selected = hotels["items"][0]
    payload = dict(submission_key=uuid4().hex, hotel_id="hotel", version=1, room_id="double", checkin="2030-01-10", checkout="2030-01-13", rooms=2, guests=4, months=6, quote=selected["rooms"][0]["plans"][2])
    response = client.post("/internal/customer/hotel-requests", headers=headers, json=payload)
    assert response.status_code == 200, response.text
    identifier = response.json()["id"]
    quote = checkout(client, headers, identifier)
    assert quote["status"] == "ready" and quote["plans"][2]["cash"] == 18_000_000
    assert quote["details"]["hotel"]["stay"]["nights"] == 3
    with SessionLocal.begin() as db:
        row = db.get(Catalog, "hotel"); row.details = {**row.details, "scope": "international", "room_offers": [{**room, "currency": "USD"}]}
    assert checkout(client, headers, identifier)["status"] == "needs_quote"


def test_train_roundtrip_extras_and_original_rounding(client):
    headers = account()
    seed = runpy.run_path(str(ROOT / "tests/trains/fixtures.py"))["seed"]
    with SessionLocal.begin() as db: records = seed(db)
    payload = dict(legs=[records["out"].id, records["back"].id], counts=dict(adults=1, children=0, infants=0, infant_seats=0),
                   private=False, passengers=[person()], birth_dates=[person()["birth_date"]], months=6,
                   extras={records["out"].id: ["meal"]}, submission_key=uuid4().hex)
    quote = client.post("/internal/trains/quote", json=payload).json()
    payload["accepted_fingerprint"] = quote["fingerprint"]
    response = client.post("/internal/customer/train-requests", headers=headers, json=payload)
    assert response.status_code == 200, response.text
    prepared = checkout(client, headers, response.json()["id"])
    assert prepared["status"] == "ready", prepared
    assert prepared["plans"][2]["total"] == quote["quote"]["total"]
    assert prepared["plans"][2]["down_payment"] == 1_400_000
    assert prepared["plans"][2]["cash"] == 4_200_000


def test_bus_extras_final_quote_overrides_and_seat_changes(client):
    headers = account()
    seed = runpy.run_path(str(ROOT / "tests/buses/fixtures.py"))["seed"]
    with SessionLocal.begin() as db:
        seed(db)
        row = db.get(Catalog, "bus-snapshot")
        row.details = {**row.details, "final_quotes": [dict(months=6, cash=1_100_000, travelers=1, seats=1, down=400_000, monthly=150_000)]}
    offer = next(o for o in client.get("/internal/buses/catalog").json()["offers"] if o["id"] == "bus-snapshot")
    payload = dict(service_id="bus-snapshot", revision=offer["revision"], passengers=[person()], months=6,
                   extras=["service", "cash-extra"], seats=["1"], submission_key=uuid4().hex)
    priced = client.post("/internal/buses/quote", json=payload).json()
    payload["quote_token"] = priced["token"]
    response = client.post("/internal/customer/bus-requests", headers=headers, json=payload)
    assert response.status_code == 200, response.text
    identifier = response.json()["id"]
    quote = checkout(client, headers, identifier)
    assert quote["status"] == "ready", quote
    assert quote["plans"][2]["total"] == priced["money"]["total"]
    assert quote["plans"][2]["monthly_installment"] == 150_000
    assert quote["plans"][2]["down_payment"] == priced["money"]["down_payment"] + 20_000
    assert quote["plans"][2]["cash"] == 1_120_000
    with SessionLocal.begin() as db:
        row = db.get(Catalog, "bus-snapshot"); changed = deepcopy(row.details)
        changed["seat_states"][0]["status"] = "reserved"; row.details = changed
    assert confirm(client, headers, identifier, quote).status_code == 409


def test_tour_quotes_all_periods_preserve_per_person_group_rounding(client):
    headers = account()
    details = dict(scope="domestic", transport="flight", price_mode="configurable", deposit_percent=30, monthly_interest_percent=6,
        default_months=12, price_basis="هر نفر در اتاق دوتخته", price_source="test-only", price_valid_until="2030-12-31",
        service_amount=100, hotels=["tour-hotel"],
        departures=[dict(external_id="D1", departure="2030-03-01", return_date="2030-03-05", capacity=5, availability="available")],
        transport_options=[dict(external_id="T1", departure_id="D1", transport="flight", title="رفت‌وبرگشت", carrier_id="tour-carrier", amount=1000, capacity=5, availability="available")],
        hotel_options=[dict(external_id="H1", departure_id="D1", transport_id="", hotel_id="tour-hotel", room="دوتخته", board="BB", nights=4, amount=2000, capacity=5, availability="available")])
    with SessionLocal.begin() as db:
        db.add(Catalog(id="tour-hotel", kind="hotels", title="هتل تور", status="published", details=dict(scope="domestic", city="کیش")))
        db.add(Catalog(id="tour-carrier", kind="airlines", title="شرکت تور", status="published", details=dict(transport="flight")))
        db.add(Catalog(id="tour", kind="tours", title="تور آزمون", status="published", currency="IRT", details=details))
    priced = client.get("/api/public/tours/tour/quote", params=dict(departure="D1", transport="T1", hotel="H1", travelers=2, months=9))
    assert priced.status_code == 200, priced.text
    data = dict(tour_id="tour", departure_id="D1", transport_id="T1", hotel_option_id="H1", travelers=2, installment_months=9,
                accepted_fingerprint=priced.json()["fingerprint"], submission_key=uuid4().hex)
    response = client.post("/internal/customer/tour-requests", headers=headers, json=data)
    assert response.status_code == 200, response.text
    quote = checkout(client, headers, response.json()["id"])
    assert quote["status"] == "ready" and quote["default_months"] == 9, quote
    assert quote["plans"][3]["total"] == priced.json()["total"]["price"]
    assert quote["plans"][3]["monthly_installment"] == priced.json()["per_person"]["monthly_installment"] * 2
    assert confirm(client, headers, response.json()["id"], quote, months=4).status_code == 200


def test_latest_policy_applies_only_to_future_consent(client):
    headers = account()
    identifier, _ = flight(client, headers)
    original = checkout(client, headers, identifier)
    with SessionLocal.begin() as db: db.add(Policy(name="تازه", months=6, terms="نسخه تازه شرایط", original_required=False))
    updated = checkout(client, headers, identifier)
    assert "نسخه تازه شرایط" in updated["plans"][2]["terms"] and not updated["plans"][2]["original_required"]
    assert confirm(client, headers, identifier, original).status_code == 409
    assert confirm(client, headers, identifier, updated).status_code == 200


def test_fresh_repriced_offer_can_be_accepted_but_prior_snapshot_stays_intact(client):
    from services.admin.flight_rules import validate_flight
    headers = account()
    identifier, product_id = flight(client, headers)
    old = checkout(client, headers, identifier)
    with SessionLocal.begin() as db:
        row = db.get(Catalog, product_id)
        details = {**row.details, "cash_price": 13_000_000}
        values = {"status": "published", "currency": "IRT"}
        validate_flight(details, values)
        row.details = details; row.price = values["price"]
    fresh = checkout(client, headers, identifier)
    assert fresh["status"] == "ready" and fresh["plans"][2]["cash"] == 13_000_000
    assert fresh["fingerprint"] != old["fingerprint"]
    assert confirm(client, headers, identifier, old).status_code == 409
    result = confirm(client, headers, identifier, fresh)
    assert result.status_code == 200, result.text
    with SessionLocal() as db:
        lead = db.get(TravelRequest, identifier)
        case = db.get(Case, result.json()["case_id"])
        assert lead.flight_details["offer"]["price"] == old["plans"][2]["total"]
        assert case.checkout_snapshot["quote"]["cash"] == 13_000_000


def test_bus_roundtrip_revalidates_both_directions_and_sums_each_plan(client):
    headers = account()
    seed = runpy.run_path(str(ROOT / "tests/buses/fixtures.py"))["seed"]
    with SessionLocal.begin() as db:
        seed(db)
        source = db.get(Catalog, "bus-snapshot")
        details = deepcopy(source.details)
        details.update(origin="kaveh", destination="west", boarding="", departure="2030-01-15T10:00:00+03:30", arrival="2030-01-15T16:00:00+03:30",
                       price_until="2030-01-15T06:00:00Z", inventory_until="2030-01-15T06:00:00Z", cash_price=2_000_000)
        db.add(Catalog(id="bus-return", kind="bus-services", title="برگشت", status="published", details=details))
    offers = {o["id"]: o for o in client.get("/internal/buses/catalog").json()["offers"]}
    payload = dict(service_id="bus-snapshot", revision=offers["bus-snapshot"]["revision"], return_service_id="bus-return", return_revision=offers["bus-return"]["revision"],
                   passengers=[person()], months=6, extras=["cash-extra"], return_extras=["service"], seats=["1"], return_seats=["4"], submission_key=uuid4().hex)
    priced = client.post("/internal/buses/quote", json=payload)
    assert priced.status_code == 200, priced.text
    payload["quote_token"] = priced.json()["token"]
    response = client.post("/internal/customer/bus-requests", headers=headers, json=payload)
    assert response.status_code == 200, response.text
    quote = checkout(client, headers, response.json()["id"])
    assert quote["status"] == "ready", quote
    assert quote["plans"][2]["total"] == priced.json()["money"]["total"] + priced.json()["return_quote"]["money"]["total"]
    assert quote["details"]["bus"]["return_leg"]["offer"]["id"] == "bus-return"
    with SessionLocal.begin() as db:
        row = db.get(Catalog, "bus-return"); row.details = {**row.details, "origin": "west", "destination": "kaveh"}
    assert confirm(client, headers, response.json()["id"], quote).status_code == 409


@pytest.mark.parametrize("inquiry", ["foreign", "child", "unavailable"])
def test_flight_never_invents_conversion_child_fare_or_inventory(client, inquiry):
    headers = account()
    identifier, product_id = flight(client, headers)
    with SessionLocal.begin() as db:
        product = db.get(Catalog, product_id)
        if inquiry == "foreign": product.currency = "USD"
        elif inquiry == "child":
            lead = db.get(TravelRequest, identifier)
            lead.flight_details = {**lead.flight_details, "passenger_counts": dict(adults=1, children=1, infants=0)}
        else: product.details = {**product.details, "availability": "on_request"}
    quote = checkout(client, headers, identifier)
    assert quote["status"] == "needs_quote" and not quote["plans"]


@pytest.mark.parametrize("conflicting", [False, True])
def test_postgres_concurrent_confirm_creates_exactly_one_case(client, conflicting):
    if engine.dialect.name != "postgresql": pytest.skip("Real PostgreSQL row locking is verified in the PostgreSQL test run")
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    headers = account()
    identifier, _ = flight(client, headers)
    quote = checkout(client, headers, identifier)
    barrier = Barrier(2)
    # Separate clients/sessions so no client-side lock can hide a race.
    # No lifespan: this fixture already creates its disposable schema.
    def concurrent_submit(months):
        connection = TestClient(app, follow_redirects=False)
        try:
            barrier.wait(timeout=10)
            return confirm(connection, headers, identifier, quote, months=months)
        finally: connection.close()
    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(concurrent_submit, 6), pool.submit(concurrent_submit, 12 if conflicting else 6)]
        results = [future.result(timeout=30) for future in futures]
    assert sorted(r.status_code for r in results) == ([200, 409] if conflicting else [200, 200])
    if not conflicting: assert results[0].json()["case_id"] == results[1].json()["case_id"]
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(Case)) == 1
        lead = db.get(TravelRequest, identifier)
        assert lead.case_id == next(r.json()["case_id"] for r in results if r.status_code == 200)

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
        # Issued documents create valid case/file/passenger cycles. Disable FK checks
        # only while rebuilding this newly-created disposable SQLite database.
        assert Path(engine.url.database).resolve() == (Path(TEMP.name) / "checkout.db").resolve()
        with engine.connect() as connection:
            connection.exec_driver_sql("PRAGMA foreign_keys=OFF")
            Base.metadata.drop_all(connection)
            Base.metadata.create_all(connection)
            connection.commit()
            connection.exec_driver_sql("PRAGMA foreign_keys=ON")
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

def cash_checkout(client, headers, identifier):
    response = client.get(f"/internal/customer/requests/{identifier}/checkout?payment_mode=cash", headers=headers)
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["status"] == "ready", result
    plan = result["plans"][0]
    assert plan["total"] == plan["cash"] == plan["down_payment"] > 0
    assert plan["months"] == plan["monthly_installment"] == plan["guarantee_amount"] == plan["fee"] == 0
    assert plan["first_due"] is None and not plan["original_required"]
    return result


def confirm(client, headers, identifier, quote, months=6, **changes):
    return client.post(f"/internal/customer/requests/{identifier}/confirm", headers=headers,
                       data={"months": months, "fingerprint": quote["fingerprint"], "accepted": "yes", **changes})


def second_flight_request(client, headers, product_id):
    with SessionLocal() as db:
        product = db.get(Catalog, product_id)
        plan = next(p for p in flight_plans(product.details) if p["months"] == 6)
        payload = dict(submission_key=uuid4().hex, flight_id=product_id, offer_version=product.version,
                       travelers=1, passengers=[person()], installment_months=6,
                       quote={k: plan[k] for k in ("price", "down_payment", "monthly_installment")} | {"currency": "IRT"})
    return client.post("/internal/customer/flight-requests", headers=headers, json=payload)


def test_zero_flight_capacity_is_not_unlimited(client):
    headers = account()
    _, product_id = flight(client, headers)
    with SessionLocal.begin() as db:
        row = db.get(Catalog, product_id)
        row.details = {**row.details, "capacity": 0, "availability": "available"}
    assert second_flight_request(client, headers, product_id).status_code == 409


def test_request_telemetry_uses_route_template_and_omits_sensitive_query(client, caplog):
    headers = account()
    identifier, _ = flight(client, headers)
    with caplog.at_level('INFO', logger='uvicorn.error'):
        response = client.get(f'/internal/customer/requests/{identifier}/checkout?private_token=never-log-this',
                              headers={**headers, 'x-request-id':'spoofed-id'})
    assert response.status_code == 200 and len(response.headers['x-request-id']) == 32
    logs = [json.loads(record.message) for record in caplog.records if record.message.startswith('{"event": "http_request"')]
    row = logs[-1]
    assert row['route'] == '/internal/customer/requests/{request_id}/checkout'
    assert row['status'] == 200 and row['duration_ms'] >= 0
    assert 'never-log-this' not in json.dumps(logs) and identifier not in json.dumps(logs)


@pytest.mark.parametrize("parallel", [False, True])
def test_shared_flight_stock_across_different_customers(client, parallel):
    if parallel and engine.dialect.name != "postgresql":
        pytest.skip("Requires PostgreSQL row locking")
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    first, second = account(), account()
    one, product_id = flight(client, first)
    with SessionLocal.begin() as db:
        row = db.get(Catalog, product_id)
        row.details = {**row.details, "capacity": 1}
    response = second_flight_request(client, second, product_id)
    assert response.status_code == 200, response.text
    two = response.json()["id"]
    inputs = [(first, one, checkout(client, first, one)), (second, two, checkout(client, second, two))]
    barrier = Barrier(2)
    def submit(values):
        connection = TestClient(app, follow_redirects=False)
        try:
            if parallel: barrier.wait(timeout=10)
            return confirm(connection, *values)
        finally:
            connection.close()
    if parallel:
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(submit, inputs))
    else:
        results = [confirm(client, *values) for values in inputs]
    assert sorted(r.status_code for r in results) == [200, 409], [r.text for r in results]
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(Case)) == 1


def test_shared_return_train_inventory_and_cancel_release(client):
    from fastapi import HTTPException
    from services.admin.inventory_guard import guard_inventory
    headers = account()
    identifier, _ = flight(client, headers)
    result = confirm(client, headers, identifier, checkout(client, headers, identifier))
    case_id = result.json()["case_id"]
    ids = [uuid4().hex for _ in range(3)]
    def leg(index):
        return dict(offer={"id": ids[index]}, reserved_places=4, compartments=1)
    with SessionLocal.begin() as db:
        for key in ids:
            db.add(Catalog(id=key, kind="trains", title="test train", status="published", details={"capacity":4,"capacity_known":True,"whole_compartments":1}))
        case = db.get(Case, case_id)
        case.product_id = ids[0]
        case.travel_snapshot = {"train":{"legs":[leg(0), leg(2)]}}
    with SessionLocal.begin() as db:
        with pytest.raises(HTTPException) as rejected:
            guard_inventory(db, {"train":{"legs":[leg(1),leg(2)]}}, 1)
        assert rejected.value.status_code == 409
    with SessionLocal.begin() as db: db.get(Case, case_id).state = "cancelled"
    with SessionLocal.begin() as db:
        guard_inventory(db, {"train":{"legs":[leg(1),leg(2)]}}, 1)



def approve_capacity(identifier):
    from services.admin.booking_review import selection_source
    from services.admin.tour_rules import digest
    from services.admin.models import now
    from datetime import timedelta
    with SessionLocal.begin() as db:
        lead = db.get(TravelRequest, identifier)
        db.add(Activity(actor="test-sales", action="availability.approved", target=identifier,
                        detail=json.dumps({"source": digest(selection_source(db, lead)), "note": "capacity checked for test", "expires_at": (now()+timedelta(hours=24)).isoformat()})))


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
    assert checkout(client, headers, identifier)["status"] == "ready"
    approve_capacity(identifier)
    quote = checkout(client, headers, identifier)
    assert quote["status"] == "ready" and quote["plans"][2]["cash"] == 18_000_000
    assert quote["details"]["hotel"]["stay"]["nights"] == 3
    assert cash_checkout(client, headers, identifier)["plans"][0]["cash"] == 18_000_000
    amount_quote = client.get(f"/internal/customer/requests/{identifier}/checkout", headers=headers, params={"deposit_amount":6_123_457}).json()
    assert amount_quote["status"] == "ready", amount_quote
    assert all(p["down_payment"] == 6_123_457 for p in amount_quote["plans"])
    assert amount_quote["details"]["settlement"]["down_payment"] == 6_123_457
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
    assert cash_checkout(client, headers, response.json()["id"])["plans"][0]["cash"] == 4_200_000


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
    assert cash_checkout(client, headers, identifier)["plans"][0]["cash"] == 1_120_000
    with SessionLocal.begin() as db:
        row = db.get(Catalog, "bus-snapshot"); changed = deepcopy(row.details)
        changed["seat_states"][0]["status"] = "reserved"; row.details = changed
    assert confirm(client, headers, identifier, quote).status_code == 409


def test_bus_seat_cannot_be_allocated_to_two_customers(client):
    with SessionLocal.begin() as db:
        runpy.run_path(str(ROOT / 'tests/buses/fixtures.py'))['seed'](db)
    offer = next(o for o in client.get('/internal/buses/catalog').json()['offers'] if o['id']=='bus-snapshot')
    selections = []
    for _ in range(2):
        headers = account()
        payload = dict(service_id=offer['id'], revision=offer['revision'], passengers=[person()], months=6,
                       extras=[], seats=['1'], submission_key=uuid4().hex)
        payload['quote_token'] = client.post('/internal/buses/quote', json=payload).json()['token']
        response = client.post('/internal/customer/bus-requests', headers=headers, json=payload)
        assert response.status_code == 200, response.text
        identifier = response.json()['id']
        selections.append((headers, identifier, checkout(client, headers, identifier)))
    assert confirm(client, *selections[0]).status_code == 200
    assert confirm(client, *selections[1]).status_code == 409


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
    assert checkout(client, headers, response.json()["id"])["status"] == "ready"
    approve_capacity(response.json()["id"])
    quote = checkout(client, headers, response.json()["id"])
    assert quote["status"] == "ready" and quote["default_months"] == 9, quote
    assert quote["plans"][3]["total"] == priced.json()["settlement"]["total"]
    assert quote["plans"][3]["monthly_installment"] == priced.json()["settlement"]["monthly_installment"]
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


# The booking flow retains the existing deposit -> cheque -> activation gate.
def booking_tour(client, headers, currency="EUR", capacity=9):
    details = dict(scope="international" if currency != "IRT" else "domestic", transport="flight", price_mode="configurable",
        deposit_percent=30, monthly_interest_percent=2, default_months=12, price_basis="each person", price_source="synthetic",
        price_valid_until="2030-12-31", service_amount=155, visa_mode="separate" if currency != "IRT" else "not_required",
        visa_amount=80 if currency != "IRT" else 0, hotels=["booking-hotel"],
        departures=[dict(external_id="D1", departure="2030-03-01", return_date="2030-03-08", capacity=capacity, availability="on_request")],
        transport_options=[dict(external_id="T1", departure_id="D1", transport="flight", title="roundtrip", carrier_id="booking-carrier", amount=450, capacity=capacity, availability="available")],
        hotel_options=[dict(external_id="H1", departure_id="D1", hotel_id="booking-hotel", room="double", nights=7, amount=595, capacity=capacity, availability="available")])
    with SessionLocal.begin() as db:
        db.add_all([Catalog(id="booking-hotel", kind="hotels", title="Synthetic hotel", status="published", details={"scope":details["scope"]}),
                    Catalog(id="booking-carrier", kind="airlines", title="Synthetic carrier", status="published", details={"transport":"flight"}),
                    Catalog(id="booking-tour", kind="tours", title="Synthetic tour", status="published", currency=currency, details=details)])
    params = dict(departure="D1", transport="T1", hotel="H1", travelers=2, months=12)
    priced = client.get("/api/public/tours/booking-tour/quote", params=params)
    assert priced.status_code == 200, priced.text
    response = client.post("/internal/customer/tour-requests", headers=headers, json=dict(tour_id="booking-tour", departure_id="D1", transport_id="T1", hotel_option_id="H1", travelers=2,
        installment_months=12, accepted_fingerprint=priced.json()["fingerprint"], submission_key=uuid4().hex))
    assert response.status_code == 200, response.text
    return response.json()["id"], params


def staff_session(client, role="owner"):
    from services.admin.models import Staff, LoginSession, now
    from services.admin.security import hash_token, COOKIE
    from datetime import timedelta
    token, csrf = uuid4().hex, uuid4().hex
    with SessionLocal.begin() as db:
        staff = Staff(username=uuid4().hex, name="Synthetic staff", role=role, password_hash="unused")
        db.add(staff); db.flush()
        db.add(LoginSession(token_hash=hash_token(token), staff_id=staff.id, csrf=csrf, expires_at=now()+timedelta(hours=1)))
    client.cookies.set(COOKIE, token)
    return csrf


@pytest.mark.parametrize("mode", ["cash", "installments"])
def test_direct_booking_checkout_keeps_selection_without_manual_preapproval(client, mode):
    headers = account()
    identifier, _ = booking_tour(client, headers, currency="IRT")
    response = client.get(f"/internal/customer/requests/{identifier}/checkout", headers=headers, params={"payment_mode": mode})
    quote = response.json()
    assert response.status_code == 200 and quote["status"] == "ready"
    assert quote["capacity_review"]["status"] == "pending"
    assert quote["details"]["tour"]["hotel"]["title"] == "Synthetic hotel"
    assert quote["details"]["tour"]["hotel"]["room"] == "double"
    months = 0 if mode == "cash" else 6
    confirmed = confirm(client, headers, identifier, quote, months=months, payment_mode=mode)
    assert confirmed.status_code == 200, confirmed.text
    case_id = confirmed.json()["case_id"]
    again = client.get(f"/internal/customer/requests/{identifier}/checkout", headers=headers).json()
    assert again["status"] == "confirmed" and again["booking_flow"]
    assert again["details"]["tour"]["hotel"]["title"] == "Synthetic hotel"
    row = client.get("/internal/customer/cases", headers=headers).json()["cases"][0]
    assert row["booking_flow"] and not row["can_pay_deposit"] and not row["can_upload_guarantee"]
    assert row["checkout_snapshot"]["journey_version"] == 2
    # No payment, cheque or issuance can be manufactured from a URL or form.
    assert client.post(f"/internal/customer/cases/{case_id}/gateway", headers=headers, data={"submission_key":uuid4().hex}).status_code == 400
    assert client.post(f"/internal/customer/cases/{case_id}/guarantee", headers=headers, data={}).status_code == 400
    pdf = b"%PDF-1.4\nSynthetic passenger proof\n%%EOF"
    people = [dict(person(), document_number="0012345679"), dict(person(), document_number="0123456780")]
    files = [("document_0",("person0.pdf",pdf,"application/pdf")),("document_1",("person1.pdf",pdf,"application/pdf"))]
    path = f"/internal/customer/cases/{case_id}/passengers"
    # The second document has an invalid checksum; the complete transaction fails.
    assert client.post(path, headers=headers, data={"revision":"0","passengers":json.dumps(people)}, files=files).status_code == 400
    people[1]["document_number"] = "0123456789"
    sent = client.post(path, headers=headers, data={"revision":"0","passengers":json.dumps(people)}, files=files)
    assert sent.status_code == 200, sent.text
    row = client.get("/internal/customer/cases", headers=headers).json()["cases"][0]
    assert row["can_pay_deposit"] and row["passenger_submission"]["status"] == "pending"


def test_missing_fx_still_shows_selected_hotel_and_rejected_capacity_still_blocks(client):
    from datetime import timedelta
    from services.admin.models import now
    from services.admin.booking_review import selection_source
    from services.admin.tour_rules import digest
    headers=account();identifier,_=booking_tour(client,headers)
    quote=checkout(client,headers,identifier)
    assert quote["status"]=="needs_quote" and quote["details"]["tour"]["hotel"]["room"]=="double"
    assert "نرخ" in quote["message"]
    with SessionLocal.begin() as db:
        lead=db.get(TravelRequest,identifier)
        db.add(Activity(actor="operations",action="availability.rejected",target=identifier,
            detail=json.dumps({"source":digest(selection_source(db,lead)),"note":"Supplier has no capacity","expires_at":(now()+timedelta(hours=1)).isoformat()})))
    assert checkout(client,headers,identifier)["capacity_review"]["status"]=="rejected"


class CashProvider:
    name, available = "cash-test-provider", True
    def __init__(self): self.orders, self.delta = {}, 0
    async def create(self, *, merchant_order_id, amount, currency):
        from services.admin.gateway import PaymentSession
        self.orders[merchant_order_id] = amount
        return PaymentSession("test-"+merchant_order_id, "https://cash.test/pay/"+merchant_order_id)
    def allows_redirect(self, url): return url.startswith("https://cash.test/pay/")
    async def verify(self, *, merchant_order_id, authority):
        from services.admin.gateway import Verification
        return Verification(True, merchant_order_id, authority, self.orders[merchant_order_id]+self.delta, "IRT", "ref-"+merchant_order_id)


def test_expired_unresolved_gateway_attempt_blocks_second_intent(client, monkeypatch):
    from datetime import timedelta
    from services.admin import gateway
    from services.admin.models import GatewayAttempt, now
    headers = account()
    identifier, _ = flight(client, headers)
    case_id = confirm(client, headers, identifier, checkout(client, headers, identifier)).json()["case_id"]
    provider = CashProvider()
    monkeypatch.setattr(gateway, "get_provider", lambda: provider)
    endpoint = f"/internal/customer/cases/{case_id}/gateway"
    first = client.post(endpoint, headers=headers, data={"submission_key":uuid4().hex})
    assert first.status_code == 200, first.text
    # A different browser key still converges on the same live intent.
    assert client.post(endpoint, headers=headers, data={"submission_key":uuid4().hex}).json() == first.json()
    with SessionLocal.begin() as db:
        db.get(GatewayAttempt, first.json()["attempt_id"]).expires_at = now()-timedelta(seconds=1)
    assert client.post(endpoint, headers=headers, data={"submission_key":uuid4().hex}).status_code == 409
    assert len(provider.orders) == 1


def test_postgres_duplicate_bank_receipt_across_cases_requires_review(client, monkeypatch):
    if engine.dialect.name != "postgresql": pytest.skip("Requires PostgreSQL transaction locks")
    import asyncio
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from services.admin import gateway
    from services.admin.models import GatewayAttempt
    class SharedReceipt(CashProvider):
        async def verify(self, *, merchant_order_id, authority):
            barrier.wait(timeout=10)
            return gateway.Verification(True, merchant_order_id, authority, self.orders[merchant_order_id], "IRT", "same-bank-receipt")
    provider = SharedReceipt()
    monkeypatch.setattr(gateway, "get_provider", lambda: provider)
    attempts = []
    for _ in range(2):
        headers = account()
        identifier, _ = flight(client, headers)
        case_id = confirm(client, headers, identifier, checkout(client, headers, identifier)).json()["case_id"]
        response = client.post(f"/internal/customer/cases/{case_id}/gateway", headers=headers, data={"submission_key":uuid4().hex})
        assert response.status_code == 200, response.text
        attempts.append(response.json()["attempt_id"])
    barrier = Barrier(2)
    def verify(identifier):
        with SessionLocal.begin() as db:
            row = db.get(GatewayAttempt, identifier)
            return asyncio.run(gateway.verify_attempt(db, identifier, row.authority))
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(verify, attempts))
    assert sorted(r["status"] for r in results) == ["review", "verified"]
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(Payment)) == 1


def verify_cash_payment(client, headers, case_id, monkeypatch, *, mismatch=False):
    import asyncio
    from services.admin import gateway
    from services.admin.models import GatewayAttempt
    provider = CashProvider()
    monkeypatch.setattr(gateway, "get_provider", lambda: provider)
    result = client.post(f"/internal/customer/cases/{case_id}/gateway", headers=headers, data={"submission_key":uuid4().hex})
    assert result.status_code == 200, result.text
    attempt_id = result.json()["attempt_id"]
    if mismatch: provider.delta = -1
    with SessionLocal.begin() as db:
        attempt = db.get(GatewayAttempt, attempt_id)
        verified = asyncio.run(gateway.verify_attempt(db, attempt_id, attempt.authority))
        assert verified["status"] == ("review" if mismatch else "verified")
        if not mismatch: assert asyncio.run(gateway.verify_attempt(db, attempt_id, attempt.authority))["ok"]


def test_cash_consent_mode_replay_policy_independence_and_demo(client, monkeypatch):
    from services.admin.models import Guarantee
    headers = account()
    identifier, _ = flight(client, headers)
    installment = checkout(client, headers, identifier)
    with SessionLocal.begin() as db:
        for policy in db.scalars(select(Policy)): policy.active = False
    cash = cash_checkout(client, headers, identifier)
    assert cash["plans"][0]["total"] == 10_000_000
    assert cash["fingerprint"] != installment["fingerprint"]
    assert client.get(f"/internal/customer/requests/{identifier}/checkout?payment_mode=forged", headers=headers).status_code == 400
    assert confirm(client,headers,identifier,installment,months=0,payment_mode="cash").status_code == 409
    result = confirm(client,headers,identifier,cash,months=0,payment_mode="cash")
    assert result.status_code == 200, result.text
    case_id = result.json()["case_id"]
    assert confirm(client,headers,identifier,cash,months=0,payment_mode="cash").json()["case_id"] == case_id
    assert confirm(client,headers,identifier,cash,months=0,payment_mode="installments").status_code == 409
    assert client.post(f"/internal/customer/cases/{case_id}/guarantee",headers=headers,data={}).status_code == 400
    assert client.post(f"/internal/customer/cases/{case_id}/payment",headers=headers,data={"terms_accepted":"yes","kind":"installment"}).status_code == 400
    monkeypatch.setenv("ADMIN_DEMO_PAYMENTS", "true")
    url=f"/internal/customer/cases/{case_id}/demo-deposit"
    assert client.post(url,headers=headers,data={"demo_accepted":"yes"}).status_code == 200
    assert client.post(url,headers=headers,data={"demo_accepted":"yes"}).status_code == 200
    csrf = staff_session(client)
    page = client.get(f"/admin/cases/{case_id}")
    assert page.status_code == 200 and "تأیید خرید نقدی" in page.text
    assert "<h2>چک ضمانت</h2>" not in page.text
    assert client.post(f"/admin/cases/{case_id}/approve",data={"csrf":csrf}).status_code == 303
    portal = client.get("/internal/customer/cases",headers=headers).json()
    row = portal["cases"][0]
    assert row["stage"] == "paid" and row["state"] == "settled" and not row["is_unpaid"]
    assert row["payment_mode"] == "cash" and not row["installments"] and not row["can_upload_guarantee"]
    assert row["received"] == row["total"] and row["first_due"] is None
    assert row["demo"] and portal["summary"]["paid"] == portal["summary"]["outstanding"] == 0
    assert client.get(f"/admin/contract/{case_id}").status_code == 200
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(Payment)) == 1
        assert db.scalar(select(func.count()).select_from(Installment)) == db.scalar(select(func.count()).select_from(Guarantee)) == 0


@pytest.mark.parametrize("mismatch", [False, True])
def test_cash_gateway_server_verification_and_finance_gate(client, monkeypatch, mismatch):
    headers=account(); identifier,_=flight(client,headers)
    cash=cash_checkout(client,headers,identifier)
    result=confirm(client,headers,identifier,cash,months=0,payment_mode="cash")
    case_id=result.json()["case_id"]
    csrf=staff_session(client)
    assert client.post(f"/admin/cases/{case_id}/approve",data={"csrf":csrf}).status_code==400
    verify_cash_payment(client,headers,case_id,monkeypatch,mismatch=mismatch)
    portal=client.get("/internal/customer/cases",headers=headers).json()["cases"][0]
    assert portal["received"]==(0 if mismatch else 10_000_000)
    if mismatch:
        assert portal["gateway"]["status"]=="review" and not portal["can_pay_deposit"]
        assert client.post(f"/admin/cases/{case_id}/approve",data={"csrf":csrf}).status_code==400
    else:
        assert portal["stage"]=="review" and portal["state"]=="cash_review"
        assert client.post(f"/admin/cases/{case_id}/approve",data={"csrf":csrf}).status_code==303
        overview=client.get("/internal/customer/cases",headers=headers).json()
        assert overview["summary"]["paid"]==10_000_000 and overview["summary"]["outstanding"]==0
        assert not overview["cases"][0]["installments"]


def test_cash_tour_fx_passengers_fulfillment_financial_approval_and_issuance(client,monkeypatch):
    from services.admin.models import now, Guarantee
    headers=account(); identifier,_=booking_tour(client,headers)
    approve_capacity(identifier)
    with SessionLocal.begin() as db: db.add(Setting(key="exchange",value={"EUR":100_000,"updated_at":now().isoformat()}))
    cash=cash_checkout(client,headers,identifier)
    assert cash["plans"][0]["cash"]==256_000_000
    confirmed=confirm(client,headers,identifier,cash,months=0,payment_mode="cash")
    assert confirmed.status_code==200,confirmed.text
    case_id=confirmed.json()["case_id"]
    with SessionLocal.begin() as db: db.get(Setting,"exchange").value={"EUR":200_000,"updated_at":now().isoformat()}
    assert client.post(f"/internal/customer/cases/{case_id}/gateway",headers=headers,data={"submission_key":uuid4().hex}).status_code==400
    people=[dict(person(),document_type="passport",document_number="X123450"+str(i),expiry="2031-01-01",latin_first_name="Guest",latin_last_name="Test") for i in range(2)]
    pdf=b"%PDF-1.4\nsynthetic test document\n%%EOF"
    expired = deepcopy(people)
    expired[0]["expiry"] = "2030-03-04"  # Valid at departure, but not at the end of this trip.
    refused=client.post(f"/internal/customer/cases/{case_id}/passengers",headers=headers,data={"revision":"0","passengers":json.dumps(expired)},files=[("document_0",("guest0.pdf",pdf,"application/pdf")),("document_1",("guest1.pdf",pdf,"application/pdf"))])
    assert refused.status_code == 400
    submitted=client.post(f"/internal/customer/cases/{case_id}/passengers",headers=headers,data={"revision":"0","passengers":json.dumps(people)},files=[("document_0",("guest0.pdf",pdf,"application/pdf")),("document_1",("guest1.pdf",pdf,"application/pdf"))])
    assert submitted.status_code==200,submitted.text
    verify_cash_payment(client,headers,case_id,monkeypatch)
    csrf=staff_session(client)
    assert client.post(f"/admin/cases/{case_id}/approve",data={"csrf":csrf}).status_code==400
    with SessionLocal() as db:
        case=db.get(Case,case_id); version=case.version
        assert case.total==256_000_000 and case.checkout_snapshot["service"]["tour"]["exchange"]["rate"]==100_000
    fulfilled=client.post(f"/admin/cases/{case_id}/fulfillment-review",data={"csrf":csrf,"version":version,"decision":"approved","note":"Supplier secured all rooms and flights"})
    assert fulfilled.status_code==303,fulfilled.text
    assert client.post(f"/admin/cases/{case_id}/approve",data={"csrf":csrf}).status_code==303
    assert client.post(f"/admin/cases/{case_id}/passengers/review",data={"csrf":csrf,"revision":"1","decision":"approved","note":"Every document matched its passenger"}).status_code==303
    missing_voucher=client.post(f"/admin/cases/{case_id}/issue",data={"csrf":csrf,"passenger_revision":"1","reference":"NO-VOUCHER","document_mode":"group"},files={"file":("tickets.pdf",pdf,"application/pdf")})
    assert missing_voucher.status_code == 400
    with SessionLocal() as db: assert db.get(Case,case_id).booking_state == "pending"
    issued=client.post(f"/admin/cases/{case_id}/issue",data={"csrf":csrf,"passenger_revision":"1","reference":"CASH-TEST-1","document_mode":"group","voucher_reference":"HOTEL-CASH-1"},files={"file":("tickets.pdf",pdf,"application/pdf"),"voucher_file":("voucher.pdf",pdf,"application/pdf")})
    assert issued.status_code==303,issued.text
    result=client.get("/internal/customer/cases",headers=headers).json()
    row=result["cases"][0]
    assert row["booking_state"]=="issued" and row["state"]=="settled" and row["stage"]=="paid"
    assert row["passenger_submission"]["issuance"]["issued"] and len(row["passenger_submission"]["passengers"])==2
    assert not row["installments"] and result["summary"]["outstanding"]==0
    with SessionLocal() as db: assert db.scalar(select(func.count()).select_from(Guarantee))==0


def test_booking_fx_capacity_custom_deposit_and_complete_issuance(client):
    from services.admin.models import GatewayAttempt, Guarantee, ManagedFile, PassengerSubmission, now
    headers = account()
    identifier, params = booking_tour(client, headers)
    assert checkout(client, headers, identifier)["capacity_review"]["status"] == "pending"
    assert client.post(f"/admin/requests/{identifier}/availability", data={"decision":"approved"}).headers.get("location", "").startswith("/admin/login")
    csrf = staff_session(client)
    with SessionLocal() as db: version = db.get(TravelRequest, identifier).version
    path = f"/admin/requests/{identifier}/availability"
    body = dict(csrf=csrf, version=str(version), decision="approved", note="Supplier checked the exact selected rooms and flights")
    assert client.post(path, data={**body, "csrf":"invalid"}).status_code == 403
    assert client.post(path, data={**body, "version":"999"}).status_code == 409
    assert client.post(path, data=body).status_code == 303
    assert "نرخ" in checkout(client, headers, identifier)["message"]
    with SessionLocal.begin() as db: db.add(Setting(key="exchange", value={"EUR":100_000, "USD":90_000, "TRY":3000, "updated_at":now().isoformat()}))
    quotes = [client.get(f"/api/public/tours/booking-tour/quote", params={**params, "months":m, "deposit_percent":50}).json() for m in (3,4,6,9,12)]
    assert len({q["settlement"]["monthly_installment"] for q in quotes}) == 5
    for q in quotes:
        value = q["settlement"]
        assert value["total"] == value["down_payment"] + q["installment_months"] * value["monthly_installment"]
    for percent in (30, 90):
        result = client.get(f"/internal/customer/requests/{identifier}/checkout?deposit_percent={percent}", headers=headers).json()
        assert result["status"] == "ready" and len(result["plans"]) == 5
        for plan in result["plans"]:
            assert plan["down_payment"] == 256_000_000 * percent // 100
            assert plan["down_payment"] + plan["months"] * plan["monthly_installment"] == plan["total"]
    response = client.get(f"/internal/customer/requests/{identifier}/checkout?deposit_percent=50", headers=headers)
    quote = response.json()
    assert quote["booking_flow"] and quote["status"] == "ready"
    assert quote["plans"][2]["cash"] == 256_000_000
    assert quote["plans"][2]["down_payment"] == 128_000_000
    assert confirm(client, headers, identifier, quote, deposit_percent=29).status_code == 400
    assert confirm(client, headers, identifier, quote, deposit_percent=91).status_code == 400
    with SessionLocal.begin() as db: db.get(Setting,"exchange").value={"EUR":110_000,"updated_at":now().isoformat()}
    assert confirm(client, headers, identifier, quote, deposit_percent=50).status_code == 409
    quote=client.get(f"/internal/customer/requests/{identifier}/checkout?deposit_percent=50",headers=headers).json()
    confirmed=confirm(client,headers,identifier,quote,deposit_percent=50)
    assert confirmed.status_code == 200, confirmed.text
    case_id=confirmed.json()["case_id"]
    with SessionLocal() as db: total=db.get(Case,case_id).total
    with SessionLocal.begin() as db: db.get(Setting,"exchange").value={"EUR":120_000,"updated_at":now().isoformat()}
    assert checkout(client,headers,identifier)["status"] == "confirmed"
    with SessionLocal() as db:
        case=db.get(Case,case_id)
        assert case.total==total and case.checkout_snapshot["service"]["tour"]["exchange"]["rate"]==110_000
    assert client.post(f"/internal/customer/cases/{case_id}/passengers",headers=account(),data={}).status_code == 404
    from services.admin.booking_review import passengers_before_payment
    from fastapi import HTTPException
    with SessionLocal() as db:
        with pytest.raises(HTTPException): passengers_before_payment(db,db.get(Case,case_id))
    people=[dict(person(),document_type="passport",document_number="X123450"+str(i),expiry="2031-01-01",latin_first_name="Guest",latin_last_name="Test") for i in range(2)]
    pdf=b"%PDF-1.4\nsynthetic test document\n%%EOF"
    response=client.post(f"/internal/customer/cases/{case_id}/passengers",headers=headers,data={"revision":"0","passengers":json.dumps(people)},
        files=[("document_0",("guest0.pdf",pdf,"application/pdf")),("document_1",("guest1.pdf",pdf,"application/pdf"))])
    assert response.status_code==200,response.text
    with SessionLocal.begin() as db:
        case=db.get(Case,case_id); passengers_before_payment(db,case)
        payment=Payment(case_id=case_id,kind="deposit",amount=case.down_payment,reference=uuid4().hex,status="approved",approved_at=now())
        db.add(payment);db.flush()
        from datetime import timedelta
        db.add(GatewayAttempt(case_id=case_id,submission_key=uuid4().hex,provider="test-verified",status="verified",amount=case.down_payment,expires_at=now()+timedelta(minutes=10),payment_id=payment.id))
        case.state="awaiting_guarantee"
        file_id=db.scalar(select(ManagedFile.id).where(ManagedFile.case_id==case_id))
        guarantee=Guarantee(case_id=case_id,holder="Synthetic",national_id="0123456789",bank="test",sayad="1234567890123456",active_sayad="1234567890123456",amount=case.guarantee_amount,due="2030-04-01",beneficiary="test",file_id=file_id)
        db.add(guarantee);db.flush();guarantee_id=guarantee.id;case.state="guarantee_review"
    review_url=f"/admin/guarantees/{guarantee_id}/review"
    form=dict(csrf=csrf,decision="approved",note="synthetic cheque verified",original="on",registry="on")
    assert client.post(review_url,data=form).status_code==400
    with SessionLocal() as db: case_version=db.get(Case,case_id).version
    assert client.get("/admin/bookings").status_code==200
    fulfilled=client.post(f"/admin/cases/{case_id}/fulfillment-review",data={"csrf":csrf,"version":case_version,"decision":"approved","note":"Hotel and return flights secured for these travelers"})
    assert fulfilled.status_code==303,fulfilled.text
    approved=client.post(review_url,data=form)
    assert approved.status_code==303,approved.text
    result=client.post(f"/admin/cases/{case_id}/passengers/review",data={"csrf":csrf,"revision":"1","decision":"approved","note":"Identity documents matched each named traveler"})
    assert result.status_code==303,result.text
    issued=client.post(f"/admin/cases/{case_id}/issue",data={"csrf":csrf,"passenger_revision":"1","reference":"TEST-BOOKING-1","document_mode":"group","voucher_reference":"HOTEL-INSTALLMENTS-1"},files={"file":("tickets.pdf",pdf,"application/pdf"),"voucher_file":("voucher.pdf",pdf,"application/pdf")})
    assert issued.status_code==303,issued.text
    portal=client.get("/internal/customer/cases",headers=headers).json()["cases"][0]
    assert portal["booking_state"]=="issued" and len(portal["installments"])==6
    assert portal["passenger_submission"]["issuance"]["issued"]
    extra = portal["passenger_submission"]["issuance"]["supplementary"]
    assert len(extra) == 1 and extra[0]["kind"] == "hotel_voucher"
    assert client.get("/internal/customer/files/"+extra[0]["file_id"], headers=headers).status_code == 200
    assert client.get("/internal/customer/files/"+extra[0]["file_id"], headers=account()).status_code == 404
    assert sum(i["amount"] for i in portal["installments"])+portal["down_payment"]==portal["total"]


def test_booking_capacity_approval_expires_on_catalog_change(client):
    headers=account(); identifier,_=booking_tour(client,headers,currency="IRT")
    approve_capacity(identifier)
    assert checkout(client,headers,identifier)["status"]=="ready"
    with SessionLocal.begin() as db:
        hotel=db.get(Catalog,"booking-hotel");hotel.details={**hotel.details,"body":"changed conditions"}
    assert checkout(client,headers,identifier)["capacity_review"]["status"]=="expired"


def test_booking_confirmed_capacity_cannot_be_sold_twice(client):
    headers=account(); identifier,params=booking_tour(client,headers,currency="IRT",capacity=2)
    approve_capacity(identifier)
    prepared=checkout(client,headers,identifier)
    first=confirm(client,headers,identifier,prepared)
    assert first.status_code==200,first.text
    second_headers=account()
    price=client.get("/api/public/tours/booking-tour/quote",params=params).json()
    response=client.post("/internal/customer/tour-requests",headers=second_headers,json=dict(tour_id="booking-tour",departure_id="D1",transport_id="T1",hotel_option_id="H1",travelers=2,installment_months=12,accepted_fingerprint=price["fingerprint"],submission_key=uuid4().hex))
    assert response.status_code==200,response.text
    second_id=response.json()["id"]
    approve_capacity(second_id)
    assert checkout(client,second_headers,second_id)["status"]=="needs_quote"
    with SessionLocal() as db: assert db.scalar(select(func.count()).select_from(Case))==1


@pytest.mark.parametrize("service", ["flight", "train", "bus"])
@pytest.mark.parametrize("percent", [30, 60, 90])
def test_service_payment_choice_requotes_deposit_and_retains_upfront_costs(client, service, percent):
    headers = account()
    upfront = 0
    if service == "flight":
        identifier, _ = flight(client, headers)
    elif service == "train":
        with SessionLocal.begin() as db:
            records = runpy.run_path(str(ROOT / "tests/trains/fixtures.py"))["seed"](db)
        payload = dict(legs=[records["out"].id, records["back"].id], counts=dict(adults=1,children=0,infants=0,infant_seats=0),private=False,
            passengers=[person()],birth_dates=[person()["birth_date"]],months=6,extras={records["out"].id:["meal"]},submission_key=uuid4().hex)
        priced = client.post("/internal/trains/quote",json=payload).json()
        payload["accepted_fingerprint"] = priced["fingerprint"]
        created = client.post("/internal/customer/train-requests",headers=headers,json=payload)
        assert created.status_code == 200, created.text
        identifier = created.json()["id"]
        upfront = priced["quote"]["upfront_extras"]
    else:
        with SessionLocal.begin() as db: runpy.run_path(str(ROOT / "tests/buses/fixtures.py"))["seed"](db)
        offer = next(o for o in client.get("/internal/buses/catalog").json()["offers"] if o["id"] == "bus-snapshot")
        payload = dict(service_id=offer["id"],revision=offer["revision"],passengers=[person()],months=6,extras=["cash-extra"],seats=["1"],submission_key=uuid4().hex)
        priced = client.post("/internal/buses/quote",json=payload).json()
        payload["quote_token"] = priced["token"]
        created = client.post("/internal/customer/bus-requests",headers=headers,json=payload)
        assert created.status_code == 200, created.text
        identifier = created.json()["id"]
        upfront = priced["money"]["upfront_extra"]
    path = f"/internal/customer/requests/{identifier}/checkout"
    quote = client.get(path,headers=headers,params={"deposit_percent":percent}).json()
    assert quote["status"] == "ready", quote
    plan = next(p for p in quote["plans"] if p["months"] == 6)
    assert plan["down_payment"] == (plan["cash"] - upfront) * percent // 100 + upfront
    assert plan["total"] == plan["down_payment"] + plan["months"] * plan["monthly_installment"]
    low, high = (plan["cash"] * 30 + 99) // 100, plan["cash"] * 90 // 100
    for boundary in (low, high):
        allowed = client.get(path,headers=headers,params={"deposit_amount":boundary}).json()
        assert allowed["status"] == "ready" and allowed["plans"][0]["down_payment"] == boundary, allowed
    for invalid in (low - 1, high + 1):
        rejected = client.get(path,headers=headers,params={"deposit_amount":invalid}).json()
        assert rejected["status"] == "needs_quote" and "تومان" in rejected["message"], rejected
    exact = low + 1 if percent == 30 else high - 1 if percent == 90 else plan["cash"] * 60 // 100 + 123
    amount_quote = client.get(path,headers=headers,params={"deposit_amount":exact}).json()
    assert amount_quote["status"] == "ready", amount_quote
    exact_plan = next(p for p in amount_quote["plans"] if p["months"] == 6)
    assert exact_plan["down_payment"] == exact
    assert exact_plan["total"] == exact + 6 * exact_plan["monthly_installment"]
    assert confirm(client,headers,identifier,amount_quote,deposit_amount=exact+1).status_code == 409
    different = 90 if percent != 90 else 30
    assert confirm(client,headers,identifier,quote,deposit_percent=different).status_code == 409
    response = confirm(client,headers,identifier,amount_quote,deposit_amount=exact)
    assert response.status_code == 200, response.text
    with SessionLocal() as db:
        case = db.get(Case,response.json()["case_id"])
        assert case.checkout_snapshot["deposit_amount"] == exact
        assert case.down_payment == exact and case.total == exact_plan["total"]


@pytest.mark.parametrize("currency", ["IRT", "EUR"])
def test_tour_exact_money_is_quoted_and_preserved_in_confirmed_purchase(client, currency):
    if currency == "EUR":
        with SessionLocal.begin() as db: db.add(Setting(key="exchange", value={"EUR":100_000}))
    headers = account()
    identifier, params = booking_tour(client, headers, currency=currency)
    priced = client.get("/api/public/tours/booking-tour/quote", params=params).json()
    cash = priced["settlement"]["cash"]
    low, high = (cash*30+99)//100, cash*90//100
    exact = low + 1
    for invalid in (low-1, high+1):
        rejected = client.get("/api/public/tours/booking-tour/quote", params={**params,"deposit_amount":invalid}, headers={"Accept":"application/json"})
        assert rejected.status_code == 400, rejected.text
        assert "تومان" in rejected.json()["detail"]
    changed = client.get("/api/public/tours/booking-tour/quote", params={**params,"deposit_amount":exact}).json()
    assert changed["settlement"]["down_payment"] == changed["deposit_amount"] == exact
    assert changed["fingerprint"] != priced["fingerprint"]
    approve_capacity(identifier)
    prepared = client.get(f"/internal/customer/requests/{identifier}/checkout",headers=headers,params={"deposit_amount":exact}).json()
    assert prepared["status"] == "ready", prepared
    response = confirm(client,headers,identifier,prepared,deposit_amount=exact)
    assert response.status_code == 200, response.text
    with SessionLocal() as db:
        case = db.get(Case,response.json()["case_id"])
        assert case.down_payment == case.checkout_snapshot["deposit_amount"] == exact
        assert case.travel_snapshot["payment_plan"]["down_payment"] == exact

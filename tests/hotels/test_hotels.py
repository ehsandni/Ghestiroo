"""Integration tests against a temporary database, including the real admin form."""
import json
import os
import re
import tempfile
from pathlib import Path
from uuid import uuid4
import pytest
from fixtures import seed, room, USER_ID, BRIDGE

TEMP = tempfile.TemporaryDirectory(prefix="ghestiroo-hotels-test-", ignore_cleanup_errors=True)
os.environ.update(ADMIN_DATABASE_URL="sqlite:///" + str(Path(TEMP.name) / "test.db"), ADMIN_DATA_DIR=TEMP.name,
    ADMIN_REQUIRE_POSTGRES="false", ADMIN_AUTO_MIGRATE="true", ADMIN_BRIDGE_SECRET=BRIDGE,
    ADMIN_BOOTSTRAP_USER="hoteltest", ADMIN_BOOTSTRAP_PASSWORD="Hotel-test-only-password-9876")
from fastapi.testclient import TestClient
from services.admin.app import app
from services.admin.db import SessionLocal, engine
from services.admin.models import Catalog, TravelRequest, RequestMessage
from services.admin.hotel_rules import validate_hotel
from fastapi import HTTPException

@pytest.fixture(scope="module")
def client():
    with TestClient(app, follow_redirects=False) as client:
        with SessionLocal.begin() as db: seed(db)
        yield client
    engine.dispose(); TEMP.cleanup()

def quote(client, identifier="hotel-kish", **params):
    response = client.get("/internal/hotels", params=dict(checkin="2030-01-10", checkout="2030-01-13", rooms=2, guests=4) | params)
    assert response.status_code == 200, response.text
    return next(hotel for hotel in response.json()["items"] if hotel["id"] == identifier)

def selection(client):
    hotel = quote(client)
    return dict(submission_key=uuid4().hex, hotel_id=hotel["id"], version=hotel["version"], room_id="double", checkin="2030-01-10", checkout="2030-01-13", rooms=2, guests=4, months=6, quote=hotel["rooms"][0]["plans"][2])

def submit(client, data):
    return client.post("/internal/customer/hotel-requests", json=data, headers={"authorization": "Bearer " + BRIDGE, "x-customer-id": USER_ID})

def test_public_destinations_and_private_data(client):
    response = client.get("/internal/hotels")
    assert response.status_code == 200
    assert len(response.json()["items"]) == 4
    assert "PRIVATE" not in response.text and "hotel-hidden" not in response.text
    hotel = next(row for row in response.json()["items"] if row["scope"] == "international")
    assert hotel["country"] == "ترکیه" and hotel["city"] == "استانبول"
    assert hotel["extra_fields"] == [dict(key="custom_view", label="نمای اتاق", value="رو به باغ")]


def test_room_stock_is_private_in_both_public_catalogs(client):
    for path in ("/internal/hotels", "/internal/catalog/hotels"):
        response = client.get(path)
        assert response.status_code == 200, response.text
        assert "rooms_available" not in response.text
    with SessionLocal() as db:
        offers = db.get(Catalog, "hotel-kish").details["room_offers"]
        assert offers[0]["rooms_available"] == 4
        assert offers[2]["rooms_available"] == 0

def test_all_periods_quote_entire_stay_once_and_capacity(client):
    hotel = quote(client)
    room = hotel["rooms"][0]
    assert [plan["months"] for plan in room["plans"]] == [3, 4, 6, 9, 12]
    for plan in room["plans"]:
        assert plan["cash"] == 18_000_000 and plan["down_payment"] == 5_400_000
        assert plan["total"] == plan["down_payment"] + plan["months"]*plan["monthly_installment"]
    assert not hotel["rooms"][2]["requestable"]
    assert quote(client, rooms=5, guests=5)["rooms"][0]["plans"] == []
    assert all(row["occupancy"] == 4 for row in quote(client, rooms=1, guests=4)["rooms"])

@pytest.mark.parametrize("params", [dict(checkin="2020-01-01", checkout="2020-01-03"), dict(checkin="2030-01-10", checkout="2030-01-10"), dict(checkin="2030-02-30", checkout="2030-03-01"), dict(checkin="2030-01-01", checkout="2030-02-03"), dict(rooms=3, guests=2), dict(guests=21), dict(checkin="2030-01-01")])
def test_invalid_stay(client, params):
    assert client.get("/internal/hotels", params=params).status_code == 400

@pytest.mark.parametrize("params", [dict(checkin="2030-01-10"), dict(checkout="2030-01-13")])
def test_partial_search_dates_do_not_invent_a_missing_date_or_relax_checkout(client, params):
    response=client.get('/internal/hotels',params={**params,'partial_dates':'true','guests':1})
    assert response.status_code==200,response.text
    stay=response.json()['stay']
    assert stay['checkin']==params.get('checkin','') and stay['checkout']==params.get('checkout','')
    assert stay['nights']==1
    hotel=next(item for item in response.json()['items'] if item['id']=='hotel-kish')
    assert hotel['rooms']
    assert client.get('/internal/hotels',params=params).status_code==400

@pytest.mark.parametrize("params", [dict(checkin="2020-01-01"),dict(checkout="2030-02-30")])
def test_partial_search_still_validates_its_visible_date(client, params):
    assert client.get('/internal/hotels',params={**params,'partial_dates':'true'}).status_code==400

def test_request_snapshot_idempotency_and_tampering(client):
    data = selection(client)
    response = submit(client, data)
    assert response.status_code == 200, response.text
    identifier = response.json()["id"]
    assert submit(client, data).json()["id"] == identifier
    assert submit(client, data | {"months": 9}).status_code == 409
    with SessionLocal() as db:
        lead = db.get(TravelRequest, identifier)
        message = db.query(RequestMessage).filter_by(request_id=identifier).one()
        assert lead.service == "hotel" and lead.travelers == 4
        assert "اتاق دوتخته" in message.body and "22,536,000 تومان" in message.body
        assert "5,400,000 تومان" in message.body and "رزرو قطعی" in message.body
    bad = selection(client); bad["quote"]["total"] = 1
    assert submit(client, bad).status_code == 409
    assert submit(client, selection(client) | {"version": 0}).status_code == 409
    assert submit(client, selection(client) | {"room_id": "closed"}).status_code == 410
    assert submit(client, selection(client) | {"hotel_id": "hotel-hidden"}).status_code == 410
    assert client.post("/internal/customer/hotel-requests", json=data).status_code == 401

def test_changed_hotel_requires_review_but_retry_returns_prior_request(client):
    data = selection(client)
    identifier = submit(client, data).json()["id"]
    with SessionLocal.begin() as db:
        hotel = db.get(Catalog, "hotel-kish")
        hotel.details = {**hotel.details, "rules": "شرایط تازه"}
    assert submit(client, data).json()["id"] == identifier
    assert submit(client, data | {"submission_key": uuid4().hex}).status_code == 409

def test_inquiry_and_expired_prices_do_not_create_fake_plans(client):
    hotel = quote(client, "hotel-inquiry")
    assert hotel["rooms"][0]["plans"] == []
    data = dict(submission_key=uuid4().hex, hotel_id=hotel["id"], version=hotel["version"], room_id="inquiry", checkin="2030-01-10", checkout="2030-01-13", rooms=2, guests=4, months=6, quote=None)
    assert submit(client, data).status_code == 200
    with SessionLocal.begin() as db:
        item = db.get(Catalog, "hotel-shiraz")
        item.details = {**item.details, "room_offers": [room(valid_until="2020-01-01")]}
    assert quote(client, "hotel-shiraz")["rooms"][0]["plans"] == []

def test_admin_room_fields_roundtrip_and_validation(client):
    csrf = lambda response: re.search(r'name="csrf" value="([^"]+)"', response.text).group(1)
    login = client.get("/admin/login")
    assert client.post("/admin/login", data={"csrf": csrf(login), "username": "hoteltest", "password": "Hotel-test-only-password-9876"}).status_code == 303
    page = client.get("/admin/catalog/hotels")
    assert 'name="room_offers"' in page.text
    data = dict(csrf=csrf(page), external_id="HTL-admin-room-test", title="هتل ثبت از پنل", status="published", scope="domestic", city="تهران", province="تهران", address="نشانی آزمایشی", currency="IRT", price_source="PRIVATE-NEW", room_offers=json.dumps([room()]))
    response = client.post("/admin/catalog/hotels/save", data=data)
    assert response.status_code == 303, response.text
    hotel = next(row for row in client.get("/internal/hotels").json()["items"] if row["title"] == data["title"])
    assert hotel["rooms"][0]["plans"][2]["months"] == 6
    for changes in [dict(room_offers=json.dumps([room(), room()])), dict(room_offers=json.dumps([room(occupancy=0)])), dict(room_offers=json.dumps([room(currency="USD")])), dict(price_source="")]:
        assert client.post("/admin/catalog/hotels/save", data=data | changes).status_code == 400

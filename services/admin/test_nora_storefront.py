"""Exercise the existing Nora write path and the public storefront contract in SQLite."""
from uuid import uuid4

import pytest
from sqlalchemy.orm import Session

from .app import public_catalog
from .catalog import defaults
from .hotel_routes import register_hotels
from .test_nora_connector import setup
from .test_nora_workspace import work


def save(client, kind, value, previous=None):
    command = dict(action="save", kind=kind, command=str(uuid4()), value=defaults(kind, value), version=0)
    if previous:
        command.update(id=previous["id"], version=previous["version"])
    response = work(client, **command)
    assert response.status_code == 200, response.text
    return response.json()


def test_nora_public_tour_and_hotel_use_the_same_destinations_as_the_site(setup):
    client, engine = setup
    register_hotels(client.app)
    country = save(client, "countries", dict(title="فرانسه", flag="FR", status="published"))
    city = save(client, "destinations", dict(title="پاریس", country=country["id"], status="published"))
    common = dict(scope="international", country=country["id"], destination=city["id"],
                  status="published", internal_note="staff-only")
    hotel = dict(common, title="هتل باغ", city="پاریس", address="خیابان باغ", stars=5,
                 amenities="استخر", external_id="nora-hotel")
    saved = save(client, "hotels", hotel)
    tour = dict(common, title="تور پاریس", origin="تهران", transport="flight", duration=7,
                nights=6, price_mode="inquiry", external_id="nora-tour",
                departures=[dict(external_id="D1", departure="2099-12-10", return_date="2099-12-16", availability="on_request")])
    published = save(client, "tours", tour)
    with Session(engine) as db:
        [row] = public_catalog("tours", view="listing", db=db)["items"]
        [detail] = public_catalog("tours", record_id=published["id"], db=db)["items"]
        assert row["id"] == detail["id"] == published["id"]
        for item in (row, detail):
            assert item["details"]["country"] == country["id"]
            assert item["details"]["destination"] == city["id"]
            assert item["details"]["departures"][0]["departure"] == "2099-12-10"
            assert "staff-only" not in str(item)
    path = "/internal/hotels/" + saved["id"] + "/profile"
    [listing] = client.get("/internal/hotels").json()["items"]
    for item in (listing, client.get(path).json()):
        assert item["id"] == saved["id"]
        assert item["title"] == "هتل باغ" and item["city"] == "پاریس" and item["country"] == "فرانسه"
        assert item["stars"] == 5 and item["amenities"] == "استخر"
        assert "staff-only" not in str(item)
    save(client, "hotels", dict(hotel, status="draft"), saved)
    assert not client.get("/internal/hotels").json()["items"]
    assert client.get(path).status_code == 404
    save(client, "tours", dict(tour, status="draft"), published)
    with Session(engine) as db:
        assert not public_catalog("tours", view="listing", db=db)["items"]
        assert not public_catalog("tours", record_id=published["id"], db=db)["items"]


@pytest.mark.parametrize(("transport", "route"), [
    ("flight", dict(origin_airport="THR", destination_airport="MHD", availability="available",
                    trip_type="one-way", cash_price=1500000, deposit_percent=30, monthly_interest_percent=6)),
    ("train", dict(origin_station="راه‌آهن تهران", destination_station="راه‌آهن مشهد", train_number="222")),
    ("bus", dict(origin_terminal="پایانهٔ جنوب", destination_terminal="پایانهٔ مشهد", bus_type="VIP")),
])
def test_nora_transport_reaches_only_the_matching_published_catalog(setup, transport, route):
    client, engine = setup
    record = dict(title="تهران به مشهد", scope="domestic", transport=transport,
                  origin="تهران", destination_text="مشهد", departure="2099-12-10", time="09:30",
                  capacity=3, currency="IRT", price=1500000, external_id="nora-transport", **route)
    draft = save(client, "tickets", dict(record, status="draft"))
    with Session(engine) as db:
        assert not public_catalog("tickets", transport=transport, db=db)["items"]
    live = save(client, "tickets", dict(record, status="published"), draft)
    with Session(engine) as db:
        [row] = public_catalog("tickets", transport=transport, db=db)["items"]
        assert row["id"] == live["id"]
        assert row["currency"] == "IRT" and row["price"] > 0
        assert row["details"]["origin"] == record["origin"]
        assert row["details"]["destination_text"] == record["destination_text"]
        assert row["details"]["transport"] == transport
        assert "external_id" not in row["details"]
        if transport == "flight":
            assert row["details"]["installment_plans"]
        for other in {"flight", "train", "bus"} - {transport}:
            assert not public_catalog("tickets", transport=other, db=db)["items"]
    save(client, "tickets", dict(record, status="draft"), live)
    with Session(engine) as db:
        assert not public_catalog("tickets", transport=transport, db=db)["items"]

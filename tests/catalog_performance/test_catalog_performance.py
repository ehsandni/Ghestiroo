"""Read scaling and fresh publication checks in a disposable database.

Run separately from suites which configure their own module-level database.
"""
import os
import json
import tempfile
from copy import deepcopy
from pathlib import Path

import pytest

TEMP = tempfile.TemporaryDirectory(prefix="ghestiroo-catalog-perf-", ignore_cleanup_errors=True)
os.environ.update(
    ADMIN_DATABASE_URL="sqlite:///" + str(Path(TEMP.name) / "test.db"),
    ADMIN_DATA_DIR=TEMP.name, ADMIN_REQUIRE_POSTGRES="false",
    ADMIN_AUTO_MIGRATE="false", WEBSITE_PROFILE_DIR=str(Path(TEMP.name) / "profiles"),
)

from sqlalchemy import event
from fastapi.testclient import TestClient
from services.admin.app import app, public_catalog
from services.admin.db import Base, SessionLocal, engine
from services.admin.models import Catalog
from services.admin.dated_tours import configuration


@pytest.fixture
def tariffs():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal.begin() as db:
        db.add(Catalog(id="hotel", kind="hotels", title="Published hotel", status="published",
                       details={"scope": "international", "internal_note": "PRIVATE"}))
        db.add(Catalog(id="tour", kind="tours", title="Tour", status="published", details={
            "scope": "international", "price_mode": "dated", "transport": "flight",
            "hotels": ["hotel"], "nights": 7,
            "departures": [{"external_id": "D1", "departure": "2030-01-10",
                            "return_date": "2030-01-17", "availability": "available", "capacity": 9}],
            "dated_rates": [],
        }))


def set_rows(count):
    with SessionLocal.begin() as db:
        tour = db.get(Catalog, "tour")
        details = deepcopy(tour.details)
        details["dated_rates"] = [dict(external_id=f"R{i}", departure_id="D1", hotel_id="hotel",
                                      room=f"Room {i:04}", board="BB", double="100 EUR") for i in range(count)]
        tour.details = details


def measure(operation):
    statements = []
    def record(_connection, _cursor, statement, _parameters, _context, _many):
        if statement.lstrip().upper().startswith("SELECT"):
            statements.append(statement)
    event.listen(engine, "before_cursor_execute", record)
    try:
        with SessionLocal() as db:
            result = operation(db)
    finally:
        event.remove(engine, "before_cursor_execute", record)
    return result, len(statements)


def test_catalog_queries_do_not_grow_with_tariff_rows(tariffs):
    counts = []
    for count in (5, 300):
        set_rows(count)
        result, queries = measure(lambda db: public_catalog("tours", db=db))
        assert len(result["items"][0]["details"]["dated_rates"]) == count
        assert result["items"][0]["details"]["dated_starting_price"] == [{"currency": "EUR", "amount": "100"}]
        counts.append(queries)
    print("catalog SELECTs (5, 300 tariffs):", counts)
    assert counts[1] <= counts[0] + 2 and counts[1] <= 12


def test_configuration_queries_do_not_grow_with_tariff_rows(tariffs):
    set_rows(300)
    result, queries = measure(lambda db: configuration(db, db.get(Catalog, "tour")))
    assert len(result["hotels"]) == 300
    assert all("PRIVATE" not in str(option) for option in result["hotels"])
    assert queries <= 8


def test_distinct_hotels_are_loaded_in_a_batch(tariffs):
    set_rows(300)
    with SessionLocal.begin() as db:
        tour = db.get(Catalog, "tour")
        details = deepcopy(tour.details)
        details["hotels"] = []
        for index, row in enumerate(details["dated_rates"]):
            identifier = f"hotel-{index}"
            db.add(Catalog(id=identifier, kind="hotels", title=identifier, status="published",
                           details={"scope": "international"}))
            row["hotel_id"] = identifier
            details["hotels"].append(identifier)
        tour.details = details
    result, queries = measure(lambda db: public_catalog("tours", db=db))
    assert result["items"][0]["details"]["dated_starting_price"]
    assert queries <= 12


def test_each_request_observes_hotel_publication_changes(tariffs):
    set_rows(5)
    read = lambda db: configuration(db, db.get(Catalog, "tour"))
    assert len(measure(read)[0]["hotels"]) == 5
    with SessionLocal.begin() as db:
        db.get(Catalog, "hotel").status = "draft"
    assert measure(read)[0]["hotels"] == []


def test_invalid_tariff_is_still_rejected(tariffs):
    from fastapi import HTTPException
    set_rows(5)
    with SessionLocal.begin() as db:
        tour = db.get(Catalog, "tour")
        details = deepcopy(tour.details)
        details["dated_rates"][0]["double"] = "-10 EUR"
        tour.details = details
    with pytest.raises(HTTPException):
        measure(lambda db: configuration(db, db.get(Catalog, "tour")))


def test_listing_view_keeps_prices_but_omits_raw_tariff_arrays(tariffs):
    set_rows(300)
    full, _ = measure(lambda db: public_catalog("tours", db=db))
    listing, queries = measure(lambda db: public_catalog("tours", db=db, view="listing"))
    details = listing["items"][0]["details"]
    assert details["dated_starting_price"] == full["items"][0]["details"]["dated_starting_price"]
    assert listing["fields"] == [field for field in full["fields"] if field["custom"]]
    assert "dated_rates" not in details
    assert len(json.dumps(listing)) < len(json.dumps(full)) / 10
    assert queries <= 12
    with SessionLocal() as db:
        assert len(db.get(Catalog, "tour").details["dated_rates"]) == 300
    client = TestClient(app)
    try:
        assert client.get("/internal/catalog/tours?view=unknown").status_code == 400
    finally:
        client.close()


@pytest.mark.parametrize("service", ["tour", "hotel"])
def test_search_metadata_never_calculates_or_returns_tariffs(tariffs, monkeypatch, service):
    set_rows(300)
    def forbidden(*args, **kwargs):
        raise AssertionError("Search control loaded full pricing")
    monkeypatch.setattr("services.admin.dated_tours.configuration", forbidden)
    monkeypatch.setattr("services.admin.tour_rules.starting_plan", forbidden)
    client = TestClient(app)  # No lifespan/migrations against the disposable fixture.
    try:
        response = client.get(f"/internal/home-search/{service}")
        assert response.status_code == 200, response.text
        assert len(response.json()["items"]) == 1
        assert len(response.content) < 500
        assert all(key not in response.text for key in ("dated_rates", "room_offers", "PRIVATE", "100 EUR"))
        with SessionLocal.begin() as db:
            db.get(Catalog, "tour" if service == "tour" else "hotel").status = "draft"
        assert client.get(f"/internal/home-search/{service}").json()["items"] == []
    finally:
        client.close()


def test_search_metadata_respects_hidden_fields_and_published_relations(tariffs):
    from services.admin.models import CatalogField
    with SessionLocal.begin() as db:
        db.add_all([
            Catalog(id="country", kind="countries", title="Country", status="published", details={}),
            Catalog(id="city", kind="destinations", title="City", status="published", details={"country": "country"}),
            Catalog(id="airline", kind="airlines", title="Carrier", status="published", details={}),
            CatalogField(kind="tours", key="origin", label="Origin", field_type="builtin", active=False),
        ])
        tour = db.get(Catalog, "tour")
        tour.details = {**tour.details, "origin": "PRIVATE ORIGIN", "destination": "city", "airline": "airline"}
    client = TestClient(app)
    try:
        item = client.get("/internal/home-search/tour").json()["items"][0]
        assert item == dict(scope="international", origin="", destination="City", carrier="Carrier")
        with SessionLocal.begin() as db:
            db.get(Catalog, "airline").status = "draft"
            db.get(Catalog, "country").status = "draft"
        item = client.get("/internal/home-search/tour").json()["items"][0]
        assert item["destination"] == item["carrier"] == ""
    finally:
        client.close()


def test_tour_search_metadata_deduplicates_identical_controls(tariffs):
    with SessionLocal.begin() as db:
        for index in range(300):
            db.add(Catalog(id=f"duplicate-{index}", kind="tours", title=f"Tour {index}", status="published",
                           details={"scope": "international", "origin": "City", "dated_rates": [{"private": "large tariff"}] * 50}))
    client = TestClient(app)
    try:
        response = client.get("/internal/home-search/tour")
        assert response.status_code == 200
        # One fixture tour and one distinct combination shared by 300 tours.
        assert len(response.json()["items"]) == 2
        assert len(response.content) < 500
        assert "large tariff" not in response.text
    finally:
        client.close()


def test_selected_quote_preserves_full_quote_and_rejects_other_invalid_rates(tariffs, monkeypatch):
    import services.admin.dated_tours as dated
    from fastapi import HTTPException
    set_rows(300)
    selection = dict(departure_id='D1', hotel_option_id='R299', travelers=1,
                     party={'double':1,'single':0,'extra':0,'child_bed':0,'child_no_bed':0,'infant':0})
    with SessionLocal() as db:
        optimized = dated.quote(db, db.get(Catalog,'tour'), selection, settle=True)
    original = dated.configuration
    with monkeypatch.context() as patch:
        patch.setattr(dated, 'configuration', lambda db, tour, **kwargs: original(db,tour))
        with SessionLocal() as db:
            full = dated.quote(db, db.get(Catalog,'tour'), selection, settle=True)
    assert optimized == full
    with SessionLocal.begin() as db:
        tour=db.get(Catalog,'tour');details=deepcopy(tour.details)
        details['dated_rates'][0]['double']='-10 EUR';tour.details=details
    with SessionLocal() as db, pytest.raises(HTTPException):
        dated.quote(db,db.get(Catalog,'tour'),selection,settle=True)


def test_public_media_renditions_authorization_cache_and_projection(tariffs, monkeypatch):
    import io
    from PIL import Image
    from services.admin.models import ManagedFile
    from services.admin.storage import UPLOADS
    photo='a'*32; private='b'*32
    raw=io.BytesIO();Image.new('RGB',(1800,1200),'#246aaf').save(raw,'WEBP',quality=88)
    (UPLOADS/'public.webp').write_bytes(raw.getvalue())
    (UPLOADS/'private.pdf').write_bytes(b'%PDF-1.4 private document')
    with SessionLocal.begin() as db:
        db.add_all([ManagedFile(id=photo,name='Photo',path='public.webp',mime='image/webp',size=len(raw.getvalue()),private=False),
                    ManagedFile(id=private,name='Document',path='private.pdf',mime='application/pdf',size=25,private=True)])
        hotel=db.get(Catalog,'hotel');hotel.details={**hotel.details,'gallery':[photo,private]}
    loads=[]
    def loaded(record,context): loads.append(record.id)
    event.listen(Catalog,'load',loaded)
    try:
        client=TestClient(app)
        image=client.get(f'/internal/public-files/{photo}?w=320')
        assert image.status_code==200,image.text
        assert Image.open(io.BytesIO(image.content)).size==(320,213)
        assert len(image.content)<len(raw.getvalue())
        assert image.headers['cache-control']=='public, max-age=300, must-revalidate'
        tag=image.headers['etag']
        again=client.get(f'/internal/public-files/{photo}?w=320',headers={'If-None-Match':tag})
        assert again.status_code==304 and not again.content
        assert client.get(f'/internal/public-files/{photo}?w=111').status_code==400
        assert client.get(f'/internal/public-files/{private}?w=320').status_code==404
        assert not loads,'Image authorization must not deserialize catalog ORM objects'
    finally:
        event.remove(Catalog,'load',loaded)
    assert (UPLOADS/'public.webp').read_bytes()==raw.getvalue()
    with SessionLocal.begin() as db:db.get(Catalog,'hotel').status='draft'
    assert client.get(f'/internal/public-files/{photo}?w=320',headers={'If-None-Match':tag}).status_code==404
    with SessionLocal.begin() as db:
        db.add(Catalog(id='new-owner',kind='hotels',title='New owner',status='published',details={'image':photo}))
    assert client.get(f'/internal/public-files/{photo}?w=320').status_code==200
    with SessionLocal.begin() as db:db.get(ManagedFile,photo).private=True
    assert client.get(f'/internal/public-files/{photo}?w=320',headers={'If-None-Match':tag}).status_code==404
    with SessionLocal.begin() as db:
        db.get(ManagedFile,photo).private=False
        db.get(Catalog,'new-owner').details={'gallery':[photo+'-different-file']}
    assert client.get(f'/internal/public-files/{photo}?w=320').status_code==404
    client.close()


def test_admin_private_documents_remain_uncached_and_audited(tariffs, monkeypatch):
    from types import SimpleNamespace
    import services.admin.app as app_module
    from services.admin.models import ManagedFile
    from services.admin.storage import UPLOADS
    private='c'*32
    (UPLOADS/'proof.pdf').write_bytes(b'%PDF-1.4 PRIVATE')
    with SessionLocal.begin() as db:
        db.add(ManagedFile(id=private,name='proof.pdf',path='proof.pdf',mime='application/pdf',size=16,private=True))
    events=[]
    monkeypatch.setattr(app_module,'require',lambda *args:SimpleNamespace(username='test',role='operations'))
    monkeypatch.setattr(app_module,'audit',lambda *args:events.append(args[2]))
    client=TestClient(app_module.app,follow_redirects=False)
    try:
        response=client.get(f'/admin/files/{private}?w=96',headers={'If-None-Match':'*'})
        assert response.status_code==200
        assert response.content==b'%PDF-1.4 PRIVATE'
        assert response.headers['cache-control']=='no-store'
        assert 'attachment' in response.headers['content-disposition']
        assert events==['file.downloaded']
    finally:client.close()


def test_detail_reads_only_requested_tour_and_related_published_hotels(tariffs,monkeypatch):
    import services.admin.dated_tours as dated
    set_rows(5)
    with SessionLocal.begin() as db:
        db.add(Catalog(id='other-tour',kind='tours',title='Unrelated',status='published',details={'scope':'international','price_mode':'dated'}))
        db.add(Catalog(id='other-hotel',kind='hotels',title='Unrelated',status='published',details={'scope':'international'}))
    original=dated.configuration
    called=[]
    def selected(db,tour,**kwargs):
        called.append(tour.id)
        assert tour.id=='tour','Detail must never price an unrelated tour'
        return original(db,tour,**kwargs)
    monkeypatch.setattr(dated,'configuration',selected)
    client=TestClient(app)
    try:
        response=client.get('/internal/catalog/tours?view=listing&record_id=tour')
        assert response.status_code==200
        assert [i['id'] for i in response.json()['items']]==['tour']
        assert called==['tour']
        assert [i['id'] for i in client.get('/internal/catalog/hotels?view=listing&related_to=tour').json()['items']]==['hotel']
        with SessionLocal.begin() as db:db.get(Catalog,'hotel').status='draft'
        assert client.get('/internal/catalog/hotels?view=listing&related_to=tour').json()['items']==[]
        with SessionLocal.begin() as db:db.get(Catalog,'tour').status='draft'
        assert client.get('/internal/catalog/tours?record_id=tour').json()['items']==[]
        assert client.get('/internal/catalog/hotels?related_to=tour').json()['items']==[]
    finally:client.close()

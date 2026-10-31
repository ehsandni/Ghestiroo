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


def test_starting_tariff_is_lowest_double_package_not_first_hotel(tariffs):
    set_rows(1)
    with SessionLocal.begin() as db:
        db.add(Catalog(id="budget", kind="hotels", title="Z Budget hotel", status="published", details={"scope":"international"}))
        db.add(Catalog(id="hidden", kind="hotels", title="Hidden hotel", status="draft", details={"scope":"international"}))
        tour=db.get(Catalog,"tour")
        row=tour.details["dated_rates"][0]
        tour.details={**tour.details,"hotels":["hotel","budget","hidden"],"departures":[*tour.details["departures"],
                      {"external_id":"PAST","departure":"2000-01-01","return_date":"2000-01-08"},
                      {"external_id":"SOLD","departure":"2030-01-10","return_date":"2030-01-17","availability":"sold_out"}],
                      "dated_rates":[{**row,"double":"900 EUR","single":"1 EUR","child_bed":"1 EUR","flight_adult":"10000000 IRT"},
                                     {**row,"external_id":"budget-rate","hotel_id":"budget","double":"400 EUR","flight_adult":"10000000 IRT"},
                                     {**row,"external_id":"hidden-rate","hotel_id":"hidden","double":"1 EUR"},
                                     {**row,"external_id":"past-rate","departure_id":"PAST","double":"1 EUR"},
                                     {**row,"external_id":"sold-rate","departure_id":"SOLD","double":"1 EUR"}]}
    with SessionLocal() as db:
        for view in ("", "listing"):
            result=public_catalog("tours",db=db,view=view)
            assert result["items"][0]["details"]["dated_starting_price"]==[{"currency":"EUR","amount":"400"},{"currency":"IRT","amount":"10000000"}]


def test_starting_tariff_includes_flight_and_preserves_original_currencies(tariffs):
    from services.admin.models import Setting
    from services.admin.tour_listing import dated_starting_price
    with SessionLocal.begin() as db:
        db.add(Setting(key="exchange",value={"EUR":200000,"USD":100000}))
    candidates={"hotels":[{"categories":[{"group":"double","components":[{"currency":"EUR","amount":"100"},{"currency":"IRT","amount":"60000000"}]}]},
                           {"categories":[{"group":"double","components":[{"currency":"EUR","amount":"200"},{"currency":"IRT","amount":"10000000"}]}]},
                           {"categories":[{"group":"double","components":[{"currency":"USD","amount":"600"}]}]}]}
    with SessionLocal() as db:
        assert dated_starting_price(db,candidates)==candidates["hotels"][1]["categories"][0]["components"]
    with SessionLocal.begin() as db:
        exchange=db.get(Setting,"exchange")
        exchange.value={"EUR":200000,"USD":100000,"currencies":{"EUR":{"enabled":False}}}
    with SessionLocal() as db:
        assert dated_starting_price(db,candidates)==[]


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
    import services.admin.app as app_module
    import io
    from PIL import Image
    from services.admin.models import ManagedFile
    from services.admin.storage import UPLOADS
    photo='a'*32; private='b'*32
    render = app_module.image_response
    def without_database_connection(*args, **kwargs):
        assert engine.pool.checkedout() == 0, 'Rendition work must not pin a database connection'
        return render(*args, **kwargs)
    monkeypatch.setattr(app_module, 'image_response', without_database_connection)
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
        head=client.head(f'/internal/public-files/{photo}?w=320')
        assert head.status_code==200 and not head.content
        assert head.headers['etag']==tag
        assert head.headers['content-length']==str(len(image.content))
        for query in ('w=320&w=640','w=0320','w=bad','w=','w=999999'):
            assert client.get(f'/internal/public-files/{photo}?{query}').status_code==400
        assert client.get(f'/internal/public-files/{photo}?w=111').status_code==400
        assert client.get(f'/internal/public-files/{private}?w=320').status_code==404
        assert not loads,'Image authorization must not deserialize catalog ORM objects'
    finally:
        event.remove(Catalog,'load',loaded)
    assert (UPLOADS/'public.webp').read_bytes()==raw.getvalue()
    with SessionLocal.begin() as db:db.get(Catalog,'hotel').status='draft'
    assert client.get(f'/internal/public-files/{photo}?w=320',headers={'If-None-Match':tag}).status_code==404
    assert client.head(f'/internal/public-files/{photo}?w=320',headers={'If-None-Match':tag}).status_code==404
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


def test_public_json_checks_edits_and_conditional_reads_without_a_time_window(tariffs):
    from sqlalchemy import update
    from services.admin.models import Setting
    from services.admin.public_read_cache import public_json
    count=[]
    def produce(db):
        count.append(1)
        return {'title':db.get(Catalog,'tour').title,'setting':db.get(Setting,'cache-proof').value if db.get(Setting,'cache-proof') else None}
    first=public_json(('proof','tour'),produce)
    assert public_json(('proof','tour'),produce,first.headers['etag']).status_code==304
    assert len(count)==1
    with SessionLocal.begin() as db:
        db.execute(update(Catalog.__table__).where(Catalog.id=='tour').values(title='Edited without ORM version'))
        db.add(Setting(key='cache-proof',value={'amount':2}))
    changed=public_json(('proof','tour'),produce,first.headers['etag'])
    assert changed.status_code==200
    assert json.loads(changed.body)=={'title':'Edited without ORM version','setting':{'amount':2}}
    assert changed.headers['etag']!=first.headers['etag'] and len(count)==2
    assert changed.headers['cache-control']=='no-store'


def test_public_json_merges_duplicate_work_without_waiters_holding_connections(tariffs):
    import time
    from concurrent.futures import ThreadPoolExecutor
    from threading import Lock
    from services.admin.public_read_cache import public_json
    count=[];guard=Lock()
    def produce(db):
        with guard:count.append(1)
        title=db.get(Catalog,'tour').title
        time.sleep(.05)
        return {'title':title}
    with ThreadPoolExecutor(max_workers=30) as workers:
        replies=list(workers.map(lambda _:public_json(('concurrent-proof','tour'),produce).body,range(60)))
    assert len(count)==1
    assert len(set(replies))==1
    assert engine.pool.checkedout()==0


def test_public_json_does_not_cache_errors_or_reuse_a_different_selection(tariffs):
    from fastapi import HTTPException
    from services.admin.public_read_cache import public_json
    count=[]
    def fail(db):
        count.append(1);raise HTTPException(409,'changed')
    for _ in range(2):
        with pytest.raises(HTTPException):public_json(('error-proof',),fail)
    assert len(count)==2
    first=public_json(('party-proof',{'double':1}),lambda db:{'party':1})
    second=public_json(('party-proof',{'double':2}),lambda db:{'party':2})
    assert first.body!=second.body and first.headers['etag']!=second.headers['etag']


def test_security_headers_stream_directly_and_preserve_cookie_and_cache_policy():
    import asyncio
    from services.admin.security_headers import SecurityHeaders
    async def exercise(path,method='GET',incoming=(),policy='no-store'):
        messages=[];called=[]
        async def send(message):messages.append(message)
        async def receive():return {'type':'http.request','body':b'','more_body':False}
        async def downstream(scope,receive,send):
            called.append(1)
            await send({'type':'http.response.start','status':200,'headers':[(b'cache-control',policy.encode()),(b'set-cookie',b'first=1'),(b'set-cookie',b'second=2')]})
            await send({'type':'http.response.body','body':b'first','more_body':True})
            assert messages[-1]['body']==b'first','Body must reach sender without an intermediate queue'
            await send({'type':'http.response.body','body':b'second','more_body':False})
        await SecurityHeaders(downstream)({'type':'http','path':path,'method':method,'headers':list(incoming)},receive,send)
        return messages,called
    messages,called=asyncio.run(exercise('/internal/public-files/photo',policy='public, max-age=300, must-revalidate'))
    assert called==[1]
    headers=messages[0]['headers']
    assert (b'cache-control',b'public, max-age=300, must-revalidate') in headers
    assert (b'x-frame-options',b'DENY') in headers
    assert len([h for h in headers if h[0]==b'set-cookie'])==2
    blocked,called=asyncio.run(exercise('/admin/save','POST',[(b'origin',b'https://untrusted.invalid')]))
    assert blocked[0]['status']==403 and not called
    large,called=asyncio.run(exercise('/admin/save','POST',[(b'content-length',b'31457281')]))
    assert large[0]['status']==413 and not called
    invalid,called=asyncio.run(exercise('/admin/save','POST',[(b'content-length',b'invalid')]))
    assert invalid[0]['status']==400 and not called
    private,_=asyncio.run(exercise('/internal/customer/files/proof',policy='public, max-age=300, must-revalidate'))
    assert (b'cache-control',b'no-store') in private[0]['headers']


def test_clock_dependent_ticket_catalog_is_not_served_from_a_snapshot(tariffs,monkeypatch):
    import services.admin.app as module
    import services.admin.public_read_cache as snapshots
    calls=[]
    def live(*args,**kwargs):
        calls.append(1)
        return {'items':[{'availability':'available' if len(calls)==1 else 'expired'}],'fields':[]}
    def forbidden(*args,**kwargs):raise AssertionError('Clock-dependent ticket publication must remain a live read')
    monkeypatch.setattr(module,'public_catalog',live)
    monkeypatch.setattr(snapshots,'public_json',forbidden)
    client=TestClient(app)
    try:
        assert client.get('/internal/catalog/tickets').json()['items'][0]['availability']=='available'
        response=client.get('/internal/catalog/tickets')
        assert response.json()['items'][0]['availability']=='expired'
        assert response.headers['cache-control']=='no-store'
    finally:client.close()


def test_palette_photo_keeps_transparency_and_original_bytes(tariffs):
    import io
    from PIL import Image
    from services.admin.models import ManagedFile
    from services.admin.storage import UPLOADS
    photo = 'c' * 32
    image = Image.new('P', (400, 200), 0)
    image.putpalette([0, 0, 0, 255, 0, 0] + [0] * 762)
    image.paste(1, (200, 0, 400, 200))
    raw = io.BytesIO()
    image.save(raw, 'PNG', transparency=0)
    original = raw.getvalue()
    (UPLOADS / 'palette.png').write_bytes(original)
    with SessionLocal.begin() as db:
        db.add(ManagedFile(id=photo, name='Transparent logo', path='palette.png', mime='image/png', size=len(original), private=False))
        hotel = db.get(Catalog, 'hotel')
        hotel.details = {**hotel.details, 'image': photo}
    client = TestClient(app)
    try:
        response = client.get(f'/internal/public-files/{photo}?w=96')
        assert response.status_code == 200
        resized = Image.open(io.BytesIO(response.content)).convert('RGBA')
        assert resized.size == (96, 48)
        assert resized.getpixel((10, 20))[3] == 0
        assert resized.getpixel((80, 20))[3] == 255
        assert client.get(f'/internal/public-files/{photo}').content == original
    finally:
        client.close()
    assert (UPLOADS / 'palette.png').read_bytes() == original


def test_snapshot_preserves_configuration_and_refreshes_related_hotel_edits(tariffs):
    set_rows(5)
    with SessionLocal() as db:
        expected = configuration(db, db.get(Catalog, 'tour'))
    client = TestClient(app)
    try:
        first = client.get('/api/public/tours/tour/configuration')
        assert first.status_code == 200
        assert first.json() == expected
        tag = first.headers['etag']
        assert client.get('/api/public/tours/tour/configuration', headers={'If-None-Match': tag}).status_code == 304
        with SessionLocal.begin() as db:
            db.get(Catalog, 'hotel').title = 'Updated hotel title'
        changed = client.get('/api/public/tours/tour/configuration', headers={'If-None-Match': tag})
        with SessionLocal() as db:
            expected = configuration(db, db.get(Catalog, 'tour'))
        assert changed.status_code == 200
        assert changed.json() == expected
        assert changed.headers['etag'] != tag
    finally:
        client.close()

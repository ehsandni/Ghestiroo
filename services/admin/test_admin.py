"""Isolated integration tests: never connect to the shared development database."""
import io
import json
import os
import re
import tempfile
from pathlib import Path
from uuid import uuid4
import pytest
from PIL import Image
from openpyxl import Workbook, load_workbook

TEST_DIR = tempfile.TemporaryDirectory(prefix="ghestiroo-admin-test-",ignore_cleanup_errors=True)
os.environ["ADMIN_DATA_DIR"] = TEST_DIR.name
test_database=os.getenv("ADMIN_TEST_DATABASE_URL","")
if test_database:
    from urllib.parse import urlsplit
    assert urlsplit(test_database).path.removeprefix("/").startswith("ghestiroo_admin_test_"), "Only a dedicated test database may be used"
os.environ["ADMIN_DATABASE_URL"] = test_database or "sqlite:///" + str(Path(TEST_DIR.name)/"test.db")
os.environ["ADMIN_BOOTSTRAP_USER"] = "testowner"
os.environ["ADMIN_BOOTSTRAP_PASSWORD"] = "Test-only-password-5648"
os.environ["ADMIN_BRIDGE_SECRET"] = "test-bridge-secret-with-more-than-32-characters"

from fastapi.testclient import TestClient
from sqlalchemy import select, func
from .app import app
from .db import SessionLocal, engine
from .models import Customer, Case, Policy, Payment, Guarantee, Installment, Allocation, Catalog, Staff, ManagedFile
from .security import passwords
from .catalog import CATALOG


def test_admin_login_has_fixed_one_hour_cookie_and_deadline(client):
    from .models import LoginSession
    from .security import COOKIE, hash_token
    with TestClient(app, follow_redirects=False) as browser:
        page=browser.get('/admin/login')
        response=browser.post('/admin/login',data={'csrf':csrf(page),'username':'testowner','password':os.environ['ADMIN_BOOTSTRAP_PASSWORD']})
        assert response.status_code == 303
        assert 'Max-Age=3600' in response.headers['set-cookie']
        with SessionLocal() as db:
            login=db.scalar(select(LoginSession).where(LoginSession.token_hash==hash_token(browser.cookies.get(COOKIE))))
            assert (login.expires_at-login.created_at).total_seconds() == 3600
            deadline=login.expires_at
        dashboard=browser.get('/admin')
        assert 'id="admin-session" data-remaining-ms="' in dashboard.text
        with SessionLocal() as db:
            assert db.get(LoginSession,login.id).expires_at == deadline


@pytest.mark.parametrize('elapsed,allowed',[(3599,True),(3600,False),(3601,False)])
def test_admin_session_one_hour_boundary_including_legacy_sessions(client,monkeypatch,elapsed,allowed):
    from . import security
    from .models import LoginSession, now
    from datetime import timedelta
    stamp=now()
    token=uuid4().hex
    with SessionLocal.begin() as db:
        owner=db.scalar(select(Staff).where(Staff.username=='testowner'))
        db.add(LoginSession(staff_id=owner.id,token_hash=security.hash_token(token),csrf='test',
                            created_at=stamp,expires_at=stamp+timedelta(hours=8)))
    monkeypatch.setattr(security,'now',lambda:stamp+timedelta(seconds=elapsed))
    browser=TestClient(app,follow_redirects=False)
    browser.cookies.set(security.COOKIE,token)
    response=browser.get('/admin')
    assert response.status_code == (200 if allowed else 303)
    if not allowed:
        assert response.headers['location']=='/admin/login'
        assert 'Max-Age=0' in response.headers['set-cookie']
        assert browser.get('/admin/login').status_code==200
    browser.close()


def test_tour_editor_single_preview_and_generated_reference(client):
    response=client.get('/admin/catalog/tours')
    assert response.text.count('class="editor-preview"') == 1
    assert 'data-catalog-filter' in response.text
    title='editor-'+uuid4().hex
    data=catalog_form('tours',title=title,status='draft',price_mode='inquiry',nights='4',duration='',external_id='')
    saved=client.post('/admin/catalog/tours/save',data={'csrf':csrf(client.get('/admin')),**data},headers={'Accept':'application/json'})
    assert saved.status_code == 200, saved.json()
    with SessionLocal() as db:
        row=db.scalar(select(Catalog).where(Catalog.title==title))
        assert row.external_id.startswith('tour-')
        assert row.details['duration']==5


def test_catalog_permanent_delete_only_archived_unreferenced_records(client):
    from .models import CatalogLink
    ids=[uuid4().hex for _ in range(3)]
    with SessionLocal.begin() as db:
        db.add_all([Catalog(id=ids[0],kind='tours',title='Deleted fixture',status='archived'),
                    Catalog(id=ids[1],kind='tours',title='Active fixture',status='draft'),
                    Catalog(id=ids[2],kind='hotels',title='Linked fixture',status='archived')])
        db.flush()
        db.add(CatalogLink(source_id=ids[1],field='hotels',target_id=ids[2]))
    assert post(client,f'/admin/catalog/tours/{ids[1]}/delete',{'version':'1'}).status_code==409
    assert post(client,f'/admin/catalog/hotels/{ids[2]}/delete',{'version':'1'}).status_code==409
    assert post(client,f'/admin/catalog/tours/{ids[0]}/delete',{'version':'99'}).status_code==409
    assert post(client,f'/admin/catalog/tours/{ids[0]}/delete',{'version':'1'}).status_code==303
    with SessionLocal() as db:
        assert db.get(Catalog,ids[0]) is None
        assert db.get(Catalog,ids[1]) and db.get(Catalog,ids[2])


def test_airport_registry_validation_and_choices(client):
    country,city=uuid4().hex,uuid4().hex
    with SessionLocal.begin() as db:
        db.add(Catalog(id=country,kind='countries',title='کشور آزمایش',status='published',sort_order=90000))
        db.add(Catalog(id=city,kind='destinations',title='شهر آزمایش',status='published',sort_order=90001,details={'country':country}))
    data={'country':country,'city':city,'code':'zxy','status':'published'}
    response=post(client,'/admin/catalog/airports/save',data)
    assert response.status_code==303,response.text
    assert post(client,'/admin/catalog/airports/save',data).status_code==400
    with SessionLocal() as db:
        airport=db.scalar(select(Catalog).where(Catalog.kind=='airports',Catalog.external_id=='ZXY'))
        assert airport.details['code']=='ZXY'
    assert 'ZXY' in client.get('/admin/catalog/tours').text


def test_owner_provisioning_replaces_login_and_preserves_audit(client):
    from .manage_owner import configure_owner
    from .models import Activity, LoginSession, now
    from datetime import timedelta
    marker = uuid4().hex
    with SessionLocal() as db:
        old = Staff(username="old-"+marker, name="Old owner", role="owner", password_hash=passwords.hash("test-old-password"))
        db.add(old); db.flush()
        db.add(LoginSession(staff_id=old.id, token_hash=uuid4().hex, csrf="test", expires_at=now()+timedelta(hours=1)))
        audit = Activity(actor=old.username, action="historical", target="kept", detail="preserved")
        db.add(audit); db.flush()
        old_id, audit_id = old.id, audit.id
        result = configure_owner(db, "Admin-"+marker, "test-new-owner-password", remove_user=old.username)
        owner = db.scalar(select(Staff).where(Staff.username == "admin-"+marker))
        assert result == {"created": True, "removed": True}
        assert owner.role == "owner" and owner.active
        assert passwords.verify(owner.password_hash, "test-new-owner-password")
        assert db.get(Staff, old_id) is None
        assert not db.scalar(select(LoginSession.id).where(LoginSession.staff_id == old_id))
        assert db.get(Activity, audit_id).actor == "old-"+marker
        db.rollback()


def test_owner_provisioning_requires_explicit_password_reset(client):
    from .manage_owner import configure_owner
    username = "owner-"+uuid4().hex
    with SessionLocal() as db:
        configure_owner(db, username, "test-original-owner-password")
        owner = db.scalar(select(Staff).where(Staff.username == username))
        before = owner.password_hash
        assert configure_owner(db, username, "test-original-owner-password")["created"] is False
        assert owner.password_hash == before
        with pytest.raises(ValueError, match="reset-password"):
            configure_owner(db, username, "test-replacement-owner-password")
        configure_owner(db, username, "test-replacement-owner-password", reset_password=True)
        assert passwords.verify(owner.password_hash, "test-replacement-owner-password")
        with pytest.raises(ValueError, match="different"):
            configure_owner(db, username, "test-replacement-owner-password", remove_user=username)
        db.rollback()


def test_owner_removal_cannot_erase_operational_references(client):
    from .manage_owner import configure_owner
    from .models import ImportBatch
    marker = uuid4().hex
    with SessionLocal() as db:
        old = Staff(username="old-"+marker, name="Original reviewer", role="owner", password_hash=passwords.hash("test-old-password"))
        db.add(old); db.flush()
        batch = ImportBatch(kind="hotels", actor=old.id, rows=[])
        db.add(batch); db.flush()
        with pytest.raises(ValueError, match="operational references"):
            configure_owner(db, "new-"+marker, "test-new-owner-password", remove_user=old.username)
        assert db.get(Staff, old.id) is not None and batch.actor == old.id
        db.rollback()


def browsing_account():
    from .models import WebsiteUser
    identifier = str(uuid4())
    with SessionLocal.begin() as db:
        db.add(WebsiteUser(id=identifier, name="کاربر بررسی سفر", email=identifier+"@test.example", password_hash="private-unused-hash", session_version=2))
    return identifier, {"Authorization": "Bearer "+os.environ["ADMIN_BRIDGE_SECRET"],
                        "x-customer-id": identifier, "x-customer-session-version": "2"}


def browsing_rows(identifier):
    from .models import WebsiteBrowsingEvent
    with SessionLocal() as db:
        return list(db.scalars(select(WebsiteBrowsingEvent).where(WebsiteBrowsingEvent.user_id == identifier)
                               .order_by(WebsiteBrowsingEvent.occurred_at.desc(), WebsiteBrowsingEvent.id.desc())))


@pytest.fixture
def browsing_data_cleanup(client):
    """Remove the intentionally minimal catalogue fixtures before export/import tests."""
    from sqlalchemy import delete
    from .models import LoginSession, WebsiteUser
    tracked = (Catalog, WebsiteUser, Staff)
    with SessionLocal() as db:
        existing = {model: set(db.scalars(select(model.id))) for model in tracked}
    try:
        yield
    finally:
        with SessionLocal.begin() as db:
            for model in tracked:
                created = set(db.scalars(select(model.id))) - existing[model]
                if not created:
                    continue
                if model is Staff:
                    db.execute(delete(LoginSession).where(LoginSession.staff_id.in_(created)))
                db.execute(delete(model).where(model.id.in_(created)))


def test_browsing_auth_identity_and_payload_boundaries(client, browsing_data_cleanup):
    from .models import WebsiteUser
    endpoint = "/internal/customer/browsing-history"
    identifier, headers = browsing_account()
    data = dict(kind="ticket", transport="flight", origin="تهران", destination="استانبول")
    assert client.post(endpoint, json=data).status_code == 401
    for changed in ({"Authorization": "Bearer wrong"}, {"x-customer-id": "invalid"},
                    {"x-customer-id": str(uuid4())}, {"x-customer-session-version": ""},
                    {"x-customer-session-version": "1"}, {"x-customer-session-version": "-1"}):
        assert client.post(endpoint, headers={**headers, **changed}, json=data).status_code == 401
    for changed in ({"destination": ""}, {"destination": "x"*161}, {"kind": "hotel"},
                    {"transport": "boat"}, {"user_id": str(uuid4())}, {"title": "spoof"},
                    {"occurred_at": "2030-01-01"}, {"itemId": "x"*33}):
        assert client.post(endpoint, headers=headers, json={**data, **changed}).status_code == 422
    with SessionLocal() as db:
        before = db.scalar(select(func.count()).select_from(Customer))
        assert db.get(WebsiteUser, identifier).last_login_at is None
    assert client.post(endpoint, headers=headers, json=data).status_code == 204
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(Customer)) == before
        # Page views never replace last successful login or create a finance customer.
        assert db.get(WebsiteUser, identifier).last_login_at is None
    assert len(browsing_rows(identifier)) == 1


def test_browsing_published_snapshots_are_authoritative(client, browsing_data_cleanup):
    endpoint = "/internal/customer/browsing-history"
    identifier, headers = browsing_account()
    prefix = uuid4().hex[:20]
    with SessionLocal.begin() as db:
        db.add_all([
            Catalog(id=prefix+"country", kind="countries", title="ترکیه", status="published", details={}),
            Catalog(id=prefix+"city", kind="destinations", title="استانبول", status="published", details={"airport": "IST"}),
            Catalog(id=prefix+"tour", kind="tours", title="تور استانبول", status="published", details={"scope": "international", "origin": "تهران", "destination": prefix+"city"}),
            Catalog(id=prefix+"hotel", kind="hotels", title="هتل آزمون", status="published", details={"scope": "international", "destination": prefix+"city"}),
            Catalog(id=prefix+"ticket", kind="tickets", title="پرواز آزمون", status="published", details={"scope": "domestic", "transport": "flight", "origin": "تهران", "destination_text": "شیراز"}),
            Catalog(id=prefix+"draft", kind="hotels", title="هتل محرمانه", status="draft", details={}),
        ])
    for kind, suffix, transport, origin, destination in [("tour", "tour", "", "تهران", "استانبول"),
                                                       ("hotel", "hotel", "", "", "استانبول"),
                                                       ("ticket", "ticket", "flight", "تهران", "شیراز")]:
        response = client.post(endpoint, headers=headers, json=dict(kind=kind, itemId=prefix+suffix, transport="bus", origin="جعلی", destination="جعلی", scope="international"))
        assert response.status_code == 204, response.text
        row = browsing_rows(identifier)[0]
        assert (row.transport, row.origin, row.destination) == (transport, origin, destination)
    for kind, item in [("hotel", prefix+"draft"), ("tour", prefix+"hotel"), ("tour", uuid4().hex)]:
        assert client.post(endpoint, headers=headers, json=dict(kind=kind, itemId=item)).status_code == 404
    assert len(browsing_rows(identifier)) == 3
    assert client.post(endpoint, headers=headers, json=dict(kind="ticket", transport="flight", destination="IST")).status_code == 204
    assert browsing_rows(identifier)[0].destination == "استانبول"
    # Public details can later change without rewriting what this user viewed.
    with SessionLocal.begin() as db:
        db.get(Catalog, prefix+"tour").title = "عنوان تغییرکرده"
        db.get(Catalog, prefix+"tour").status = "archived"
    assert next(row for row in browsing_rows(identifier) if row.kind == "tour").title == "تور استانبول"


def test_browsing_dedicated_rail_and_bus_routes(client, browsing_data_cleanup):
    identifier, headers = browsing_account()
    prefix = uuid4().hex[:20]
    with SessionLocal.begin() as db:
        db.add_all([
            Catalog(id=prefix+"ts1", kind="train-stations", title="راه‌آهن تهران", status="published", details={"city": "تهران"}),
            Catalog(id=prefix+"ts2", kind="train-stations", title="راه‌آهن مشهد", status="published", details={"city": "مشهد"}),
            Catalog(id=prefix+"train", kind="trains", title="قطار آزمون", status="published", details={"origin_station": prefix+"ts1", "destination_station": prefix+"ts2"}),
            Catalog(id=prefix+"bc1", kind="bus-cities", title="تهران", status="published", details={"country": "IR"}),
            Catalog(id=prefix+"bc2", kind="bus-cities", title="تبریز", status="published", details={"country": "IR"}),
            Catalog(id=prefix+"bt1", kind="bus-terminals", title="بیهقی", status="published", details={"city": prefix+"bc1"}),
            Catalog(id=prefix+"bt2", kind="bus-terminals", title="مرکزی", status="published", details={"city": prefix+"bc2"}),
            Catalog(id=prefix+"bus", kind="bus-services", title="اتوبوس آزمون", status="published", details={"scope": "domestic", "origin": prefix+"bt1", "destination": prefix+"bt2"}),
        ])
    for suffix, expected in [("train", ("train", "تهران", "مشهد")), ("bus", ("bus", "تهران", "تبریز"))]:
        assert client.post("/internal/customer/browsing-history", headers=headers, json=dict(kind="ticket", itemId=prefix+suffix)).status_code == 204
        row = browsing_rows(identifier)[0]
        assert (row.transport, row.origin, row.destination) == expected
        assert row.scope == "domestic"


def test_browsing_retains_ten_and_dedupes_only_consecutive_refreshes(client, monkeypatch, browsing_data_cleanup):
    from datetime import datetime, timedelta, timezone
    from . import browsing_history
    from .models import WebsiteBrowsingEvent, WebsiteUser
    identifier, headers = browsing_account()
    other, other_headers = browsing_account()
    endpoint = "/internal/customer/browsing-history"
    at = datetime(2030, 1, 1, tzinfo=timezone.utc)
    monkeypatch.setattr(browsing_history, "now", lambda: at)
    data = dict(kind="ticket", transport="flight", origin="تهران", destination="الف")
    assert client.post(endpoint, headers=other_headers, json=data).status_code == 204
    for step in range(13):
        at += timedelta(seconds=1)
        assert client.post(endpoint, headers=headers, json={**data, "destination": str(step)}).status_code == 204
    assert [row.destination for row in browsing_rows(identifier)] == [str(i) for i in range(12, 2, -1)]
    before_id = browsing_rows(identifier)[0].id
    at += timedelta(seconds=30)
    assert client.post(endpoint, headers=headers, json={**data, "destination": "12"}).status_code == 204
    assert browsing_rows(identifier)[0].id == before_id
    at += timedelta(seconds=61)
    assert client.post(endpoint, headers=headers, json={**data, "destination": "12"}).status_code == 204
    assert browsing_rows(identifier)[0].id != before_id
    at += timedelta(seconds=1)
    assert client.post(endpoint, headers=headers, json={**data, "destination": "different"}).status_code == 204
    at += timedelta(seconds=1)
    assert client.post(endpoint, headers=headers, json={**data, "destination": "12"}).status_code == 204
    assert len(browsing_rows(identifier)) == 10
    assert len(browsing_rows(other)) == 1
    with SessionLocal.begin() as db:
        db.delete(db.get(WebsiteUser, identifier))
    assert not browsing_rows(identifier)  # Account deletion cascades to browsing snapshots.


def test_browsing_admin_detail_escapes_and_isolates_history(client, browsing_data_cleanup):
    identifier, headers = browsing_account()
    other, other_headers = browsing_account()
    endpoint = "/internal/customer/browsing-history"
    malicious = '<img src=x onerror="alert(1)">'
    assert client.post(endpoint, headers=headers, json=dict(kind="ticket", transport="bus", destination=malicious, origin="تهران")).status_code == 204
    assert client.post(endpoint, headers=other_headers, json=dict(kind="ticket", transport="train", destination="other-account-secret")).status_code == 204
    page = client.get("/admin/users/"+identifier)
    assert page.status_code == 200
    assert 'id="recent-travel-views"' in page.text and "آخرین بررسی‌های سفر" in page.text
    assert "جستجوی مسیر" in page.text and "بلیط · اتوبوس" in page.text
    assert malicious not in page.text and "&lt;img" in page.text
    assert "other-account-secret" not in page.text and "private-unused-hash" not in page.text
    with TestClient(app, follow_redirects=False) as other_client:
        assert other_client.get("/admin/users/"+identifier).status_code == 303
        username = "browsing-content-"+uuid4().hex[:8]
        with SessionLocal.begin() as db:
            db.add(Staff(username=username, name="نویسنده", role="content", password_hash=passwords.hash("test-content-password")))
        token = csrf(other_client.get("/admin/login"))
        assert other_client.post("/admin/login", data=dict(csrf=token, username=username, password="test-content-password")).status_code == 303
        assert other_client.get("/admin/users/"+identifier).status_code == 403

def csrf(response):
    return re.search(r'name="csrf" value="([^"]+)"',response.text).group(1)

@pytest.fixture(scope="module")
def client():
    with TestClient(app, follow_redirects=False) as c:
        page=c.get("/admin/login")
        assert c.post("/admin/login",data={"csrf":csrf(page),"username":"testowner","password":os.environ["ADMIN_BOOTSTRAP_PASSWORD"]}).status_code==303
        yield c
    engine.dispose()
    TEST_DIR.cleanup()

def post(client,url,data=None,files=None):
    token=csrf(client.get("/admin"))
    return client.post(url,data={"csrf":token,**(data or {})},files=files)

def image():
    buffer=io.BytesIO(); Image.new("RGB",(80,40),"white").save(buffer,"PNG")
    return {"file":("receipt.png",buffer.getvalue(),"image/png")}


def test_saved_hotel_edit_page_renders(client):
    hotel_id = uuid4().hex
    with SessionLocal() as db:
        db.add(Catalog(id=hotel_id, kind="hotels", title="Hotel edit regression",
                       status="published", details={"scope": "international", "stars": 4}))
        db.commit()
    response = client.get("/admin/catalog/hotels", params={"edit": hotel_id})
    assert response.status_code == 200
    assert "Hotel edit regression" in response.text


def test_hotel_linked_tours_are_unique_and_filtered(client, monkeypatch):
    from . import dated_tours
    from .models import CatalogLink
    hotel_id, other_id = uuid4().hex, uuid4().hex
    tour_ids = [uuid4().hex for _ in range(4)]
    with SessionLocal() as db:
        db.add_all([Catalog(id=hid, kind="hotels", title=hid, details={}) for hid in (hotel_id, other_id)])
        db.add_all([Catalog(id=tid, kind="tours", title=tid,
                            status="draft" if i == 1 else "published",
                            details={"price_mode": "inquiry" if i == 2 else "dated"})
                    for i, tid in enumerate(tour_ids)])
        db.flush()
        db.add_all([CatalogLink(source_id=tid, field="hotels", target_id=other_id if i == 3 else hotel_id)
                    for i, tid in enumerate(tour_ids)])
        db.add(CatalogLink(source_id=tour_ids[0], field="second_hotel_link", target_id=hotel_id))
        db.flush()
        calls = []
        def configuration(_db, tour):
            calls.append(tour.id)
            return {"departures": [{"id": "departure-1"}], "hotels": [
                {"id": "rate-1", "departure_id": "departure-1", "stays": [{"hotel_id": hotel_id}]}]}
        monkeypatch.setattr(dated_tours, "configuration", configuration)
        result = dated_tours.hotel_tours(db, hotel_id)
        assert calls == [tour_ids[0]]
        assert len(result) == 1
        assert result[0]["tour_id"] == tour_ids[0]
        assert result[0]["departure"] == {"id": "departure-1"}
        db.rollback()

def test_editable_catalog_fields_preserve_values_and_filter_public_data(client):
    from .models import CatalogField
    key="view_"+uuid4().hex[:8]
    field_data={"key":key,"label":"نمای اتاق","field_type":"select","options":"sea|دریا\ncity|شهر","active":"on","public":"on"}
    assert post(client,"/admin/catalog-fields/hotels/save",field_data).status_code==303
    with SessionLocal() as db:
        field=db.scalar(select(CatalogField).where(CatalogField.key=="custom_"+key)); field_id=field.id
    assert "نمای اتاق" in client.get("/admin/catalog/hotels").text
    record_id=uuid4().hex
    with SessionLocal.begin() as db:
        db.add(Catalog(id=record_id,kind="hotels",title="هتل فیلد سفارشی",status="published",details={"scope":"domestic","city":"تهران","address":"تهران","custom_"+key:"sea"}))
    result=client.get("/internal/catalog/hotels").json()
    assert next(i for i in result["items"] if i["id"]==record_id)["details"]["custom_"+key]=="sea"
    assert any(f["key"]=="custom_"+key for f in result["fields"])
    with SessionLocal() as db: version=db.get(CatalogField,field_id).version
    assert post(client,"/admin/catalog-fields/hotels/save",{**field_data,"id":field_id,"version":str(version),"public":""}).status_code==303
    assert "custom_"+key not in next(i for i in client.get("/internal/catalog/hotels").json()["items"] if i["id"]==record_id)["details"]
    with SessionLocal() as db: version=db.get(CatalogField,field_id).version
    assert post(client,"/admin/catalog-fields/hotels/save",{**field_data,"id":field_id,"version":str(version),"active":""}).status_code==303
    assert 'name="custom_'+key+'"' not in client.get("/admin/catalog/hotels").text
    assert post(client,"/admin/catalog/hotels/save",{"id":record_id,"version":"1","external_id":record_id,"title":"هتل ویرایش‌شده","scope":"domestic","city":"تهران","address":"تهران","currency":"IRT","status":"published"}).status_code==303
    with SessionLocal() as db:
        assert db.get(Catalog,record_id).details["custom_"+key]=="sea"
    assert post(client,"/admin/catalog-fields/hotels/builtin/price/toggle").status_code==400
    assert post(client,"/admin/catalog-fields/hotels/builtin/body/toggle").status_code==303
    assert 'name="body"' not in client.get("/admin/catalog/hotels").text
    assert post(client,"/admin/catalog-fields/hotels/builtin/body/toggle").status_code==303

def test_catalog_fields_validation_and_schema_gate(client):
    from .initialize import verify_schema, initialize
    from .models import CatalogField
    verify_schema(); initialize(); verify_schema()
    assert post(client,"/admin/catalog-fields/hotels/save",{"key":"bad key","label":"خراب","field_type":"text","active":"on"}).status_code==400
    assert post(client,"/admin/catalog-fields/tickets/save",{"key":"select_bad","label":"خراب","field_type":"select","options":"a|الف\na|تکراری","active":"on"}).status_code==400
    key="gate_"+uuid4().hex[:8]
    assert post(client,"/admin/catalog-fields/tickets/save",{"key":key,"label":"شماره مجوز","field_type":"text","active":"on","scope":"international","transport":"bus","required":"on"}).status_code==303
    assert post(client,"/admin/catalog/tickets/save",{"title":"اتوبوس تست","transport":"bus","scope":"international","origin":"تهران","destination_text":"استانبول","departure":"2026-10-10","time":"12:30","status":"published","currency":"IRT","terminal_origin":"غرب","terminal_destination":"استانبول"}).status_code==400
    with SessionLocal.begin() as db:
        field=db.scalar(select(CatalogField).where(CatalogField.key=="custom_"+key)); field.active=False

def new_case(client):
    identifier=uuid4().hex
    with SessionLocal.begin() as db:
        customer=Customer(name="مشتری آزمون",phone="09"+str(int(identifier[:10],16))[:9],external_user_id=identifier)
        db.add(customer); db.flush(); customer_id=customer.id
        policy=db.scalar(select(Policy).where(Policy.months==3)); policy_id=policy.id
    r=post(client,"/admin/cases",{"customer_id":customer_id,"policy_id":policy_id,"title":"تور آزمایشی", "total":"1000001","down_payment":"300000","fee":"1000","guarantee_amount":"900000","first_due":"2026-01-31","terms":"شرایط پیشنهاد تست"})
    assert r.status_code==303,r.text
    case_id=r.headers["location"].split("?")[0].rsplit("/",1)[1]
    headers={"Authorization":"Bearer "+os.environ["ADMIN_BRIDGE_SECRET"],"x-customer-id":identifier}
    return case_id,headers

def customer_post(client,case,headers,action,data=None,files=None):
    return client.post(f"/internal/customer/cases/{case}/{action}",headers=headers,data=data or {},files=files)

def ids(case,model):
    with SessionLocal() as db: return list(db.scalars(select(model.id).where(model.case_id==case).order_by(model.created_at)))

def cheque():
    return {"holder":"مشتری آزمون","national_id":"0123456789","bank":"بانک نمونه","sayad":str(int(uuid4().hex[:13],16)).zfill(16),"amount":"900000","due":"2027-01-01","beneficiary":"قسطی‌رو"}

@pytest.mark.parametrize('scope,currency,expected', [
    ('domestic', 'IRT', 303), ('domestic', 'USD', 400), ('domestic', 'EUR', 400),
    ('international', 'IRT', 303), ('international', 'USD', 303), ('international', 'EUR', 303), ('international', 'TRY', 400),
])
def test_currency_and_authoritative_twelve_month_total(client, scope, currency, expected):
    form = catalog_form('tickets', scope=scope, currency=currency, price='1', down_payment='۲۴۰', monthly_installment='۲۰')
    response = post(client, '/admin/catalog/tickets/save', form)
    assert response.status_code == expected, response.text
    if expected == 303:
        with SessionLocal() as db:
            item = db.scalar(select(Catalog).where(Catalog.external_id == form['external_id']))
            assert item.price == 480 and item.details['installment_months'] == 12
            public = client.get('/internal/catalog/tickets?transport=flight&scope='+scope).json()['items']
            assert next(row for row in public if row['id'] == item.id)['currency'] == currency


@pytest.mark.parametrize('scope,currency', [('domestic','IRT'),('international','IRT'),('international','USD'),('international','EUR')])
def test_flexible_flight_quotes_are_server_calculated_and_public(client, scope, currency):
    form=catalog_form('tickets',scope=scope,currency=currency,cash_price='10000000',price='1',down_payment='1',monthly_installment='1')
    response=post(client,'/admin/catalog/tickets/save',form)
    assert response.status_code==303,response.text
    with SessionLocal() as db:
        item=db.scalar(select(Catalog).where(Catalog.external_id==form['external_id']))
        assert item.price==12520002
        assert item.details['installment_months']==6
        assert item.details['deposit_percent']==30 and item.details['monthly_interest_percent']==6
        identifier=item.id
    catalog=client.get('/internal/catalog/tickets?transport=flight').json()
    offer=next(i for i in catalog['items'] if i['id']==identifier)
    assert offer['currency']==currency
    assert [(p['months'],p['monthly_installment']) for p in offer['details']['installment_plans']]==[(3,2753333),(4,2170000),(6,1586667),(9,1197778),(12,1003333)]
    assert all(p['down_payment']==3000000 for p in offer['details']['installment_plans'])
    assert all(p['price']==p['down_payment']+p['months']*p['monthly_installment'] for p in offer['details']['installment_plans'])
    bulk={'products':identifier,'fields':'monthly_installment','method':'percent','direction':'increase','amount':'10','currency':currency}
    assert post(client,'/admin/pricing',bulk).status_code==400
    bulk['fields']='cash_price'
    assert post(client,'/admin/pricing',bulk).status_code==303
    with SessionLocal() as db:
        item=db.get(Catalog,identifier)
        assert item.details['cash_price']==11000000
        assert item.price==13771998
        form.update(id=identifier,version=str(item.version),cash_price='0')
    assert post(client,'/admin/catalog/tickets/save',form).status_code==400


@pytest.mark.parametrize('params', [dict(cash_price=1),dict(cash_price=9000000000000),dict(cash_price=100,deposit_percent=100),dict(cash_price=100,monthly_interest_percent=101)])
def test_flight_formula_rejects_zero_payments_invalid_rates_and_overflow(params):
    from .flight_pricing import flight_plans
    from fastapi import HTTPException
    with pytest.raises(HTTPException): flight_plans(params)


def test_flight_formula_keeps_deposit_fixed_with_custom_rates():
    from .flight_pricing import flight_plans
    plans=flight_plans(dict(cash_price=1000000,deposit_percent=40,monthly_interest_percent=2))
    assert [(p['months'],p['monthly_installment']) for p in plans]==[(3,212000),(4,162000),(6,112000),(9,78667),(12,62000)]
    assert all(p['down_payment']==400000 for p in plans)
    assert all(p['price']==400000+p['months']*p['monthly_installment'] for p in plans)
    zero_interest=flight_plans(dict(cash_price=1000000,deposit_percent=40,monthly_interest_percent=0))
    assert zero_interest[-1]==dict(months=12,price=1000000,down_payment=400000,monthly_installment=50000)


def test_flight_settings_only_change_default_and_not_prices(client):
    catalog=client.get('/internal/catalog/tickets?transport=flight').json()
    assert catalog['flight_default_months']==6
    assert post(client,'/admin/settings',{'section':'flight_installments','default_months':'9'}).status_code==303
    updated=client.get('/internal/catalog/tickets?transport=flight').json()
    assert updated['flight_default_months']==9 and updated['items']==catalog['items']
    assert post(client,'/admin/settings',{'section':'flight_installments','default_months':'12'}).status_code==303
    updated=client.get('/internal/catalog/tickets?transport=flight').json()
    assert updated['flight_default_months']==12 and updated['items']==catalog['items']
    assert post(client,'/admin/settings',{'section':'flight_installments','default_months':'10'}).status_code==400
    assert post(client,'/admin/settings',{'section':'flight_installments','default_months':'6'}).status_code==303
    assert 'flight-installments' in client.get('/admin/settings').text


@pytest.mark.parametrize('updates', [
    {'monthly_installment': ''}, {'down_payment': '0'}, {'monthly_installment': '-1'},
    {'down_payment': '9000000000000'}, {'trip_type': 'round-trip', 'return_date': ''},
    {'trip_type': 'round-trip', 'return_date': '2029-12-01', 'return_time': '12:00'},
    {'booking_deadline': '2031-01-01'}, {'price_valid_until': '2031-01-01'},
    {'stops': '1', 'stop_description': ''}, {'stops': '9'},
])
def test_invalid_flight_terms_cannot_be_published(client, updates):
    assert post(client, '/admin/catalog/tickets/save', catalog_form('tickets', **updates)).status_code == 400


def test_round_trip_cleanup_content_and_spreadsheet_contract(client):
    form = catalog_form('tickets', scope='domestic', trip_type='round-trip', return_date='2030-01-15', return_time='19:30', return_arrival='21:00', return_arrival_date='2030-01-15', return_luggage='25', return_class='اقتصادی')
    assert post(client, '/admin/catalog/tickets/save', form).status_code == 303
    with SessionLocal() as db:
        item = db.scalar(select(Catalog).where(Catalog.external_id == form['external_id']))
        identifier, version = item.id, item.version
    assert post(client, '/admin/catalog/tickets/save', {**form, 'id': identifier, 'version': str(version), 'trip_type': 'one-way'}).status_code == 303
    with SessionLocal() as db:
        assert 'return_date' not in db.get(Catalog, identifier).details
    content = {'title': 'عنوان قابل تنظیم آزمون', 'summary': 'متن معرفی', 'body': 'توضیحات', 'placement': 'intro', 'scope': 'domestic', 'status': 'published'}
    assert post(client, '/admin/catalog/flight-content/save', content).status_code == 303
    assert any(row['title'] == content['title'] for row in client.get('/internal/catalog/flight-content').json()['items'])
    workbook = load_workbook(io.BytesIO(client.get('/admin/imports/template/tickets').content))
    columns = list(next(workbook['Data'].values))
    assert {'down_payment', 'monthly_installment', 'return_date', 'price_valid_until', 'trip_type'} <= set(columns)


def test_legacy_closed_and_expired_flights_are_not_public(client):
    identifiers = []
    with SessionLocal.begin() as db:
        for update in ({'monthly_installment': 0}, {'availability': 'closed'}, {'availability': 'sold_out'}, {'departure': '2020-01-01'}, {'price_valid_until': '2020-01-01'}, {'booking_deadline': '2020-01-01'}):
            identifier = uuid4().hex; identifiers.append(identifier)
            db.add(Catalog(id=identifier, kind='tickets', status='published', title='غیرقابل عرضه', price=120, currency='IRT', details={'scope': 'domestic', 'transport': 'flight', 'departure': '2030-01-01', 'down_payment': 12, 'monthly_installment': 9, 'installment_months': 12, **update}))
    public = client.get('/internal/catalog/tickets?transport=flight').json()['items']
    assert not set(identifiers) & {row['id'] for row in public}


def test_flight_bulk_prices_keep_total_equal_to_payment_plan(client):
    form = catalog_form('tickets', scope='domestic', down_payment='1000', monthly_installment='100')
    assert post(client, '/admin/catalog/tickets/save', form).status_code == 303
    with SessionLocal() as db:
        identifier = db.scalar(select(Catalog.id).where(Catalog.external_id == form['external_id']))
    data = {'products': identifier, 'fields': 'monthly_installment', 'method': 'percent', 'direction': 'increase', 'amount': '10', 'currency': 'IRT'}
    assert post(client, '/admin/pricing', data).status_code == 303
    with SessionLocal() as db:
        item = db.get(Catalog, identifier)
        assert item.price == 2320 and item.details['monthly_installment'] == 110
    assert post(client, '/admin/pricing', {**data, 'fields': 'price'}).status_code == 400


def test_flight_core_fields_and_legacy_content_editing(client):
    for key in ('trip_type', 'availability', 'down_payment', 'monthly_installment'):
        assert post(client, '/admin/catalog-fields/tickets/builtin/'+key+'/toggle').status_code == 400
    with SessionLocal.begin() as db:
        item = Catalog(kind='flight-content', title='راهنمای قدیمی', status='published', details={'body': 'متن راهنما'})
        db.add(item); db.flush(); identifier = item.id
    response = client.get('/admin/catalog/flight-content?edit='+identifier)
    assert 'value="guide" selected' in response.text


def test_all_admin_pages_render(client):
    pages=["", "/customers","/cases","/requests","/passengers","/queue/deposits","/queue/guarantees","/installments","/pricing","/imports","/posters","/reports","/audit","/settings","/staff","/password","/media"]
    pages += ["/catalog/"+kind for kind in CATALOG]
    for page in pages:
        r=client.get("/admin"+page)
        assert r.status_code==200,(page,r.text)

def test_sequence_corrections_contract_and_collection(client):
    case,headers=new_case(client)
    assert customer_post(client,case,headers,"guarantee",cheque(),image()).status_code==400
    assert customer_post(client,case,headers,"accept",{"accepted":"yes"}).status_code==400
    assert post(client,f"/admin/cases/{case}/approve").status_code==400
    data={"kind":"deposit","amount":"300000","reference":uuid4().hex,"terms_accepted":"yes"}
    assert customer_post(client,case,headers,"payment",data,image()).status_code==200
    assert customer_post(client,case,headers,"guarantee",cheque(),image()).status_code==400
    payment=ids(case,Payment)[0]
    assert post(client,f"/admin/payments/{payment}/review",{"decision":"approved","note":"تطبیق با گردش حساب"}).status_code==303
    assert post(client,f"/admin/payments/{payment}/review",{"decision":"approved","note":"تکراری"}).status_code==400
    check=cheque()
    assert customer_post(client,case,headers,"guarantee",check,image()).status_code==200
    g=ids(case,Guarantee)[-1]
    assert post(client,f"/admin/guarantees/{g}/review",{"decision":"approved","note":"آزمون"}).status_code==400
    assert post(client,f"/admin/guarantees/{g}/review",{"decision":"correction","note":"اصلاح تصویر"}).status_code==303
    assert customer_post(client,case,headers,"guarantee",check,image()).status_code==200
    latest=ids(case,Guarantee)[-1]
    assert post(client,f"/admin/guarantees/{g}/review",{"decision":"approved","note":"نسخه قدیم","registry":"on","original":"on"}).status_code==400
    assert post(client,f"/admin/guarantees/{latest}/review",{"decision":"approved","note":"تطبیق اصل و ثبت صیادی","registry":"on","original":"on"}).status_code==303
    assert customer_post(client,case,headers,"accept",{"accepted":"yes"}).status_code==400
    assert post(client,f"/admin/cases/{case}/approve").status_code==303
    assert customer_post(client,case,headers,"accept",{"accepted":"yes"}).status_code==200
    assert customer_post(client,case,headers,"accept",{"accepted":"yes"}).status_code==400
    with SessionLocal() as db:
        rows=list(db.scalars(select(Installment).where(Installment.case_id==case).order_by(Installment.number)))
        assert sum(i.amount for i in rows)==701001
        assert str(rows[1].due)=="2026-02-28"
    assert client.get(f"/admin/cases/{case}").status_code==200
    for amount in [100000,601001]:
        assert customer_post(client,case,headers,"payment",{"kind":"installment","amount":str(amount),"reference":uuid4().hex,"terms_accepted":"yes"},image()).status_code==200
        pid=ids(case,Payment)[-1]
        assert post(client,f"/admin/payments/{pid}/review",{"decision":"approved","note":"وصول قسط"}).status_code==303
    with SessionLocal() as db:
        assert db.get(Case,case).state=="settled"
        assert db.scalar(select(func.sum(Allocation.amount)).where(Allocation.payment_id.in_(ids(case,Payment))))==701001
    assert post(client,f"/admin/guarantees/{latest}/release",{"note":"تحویل به صاحب چک"}).status_code==303
    assert post(client,f"/admin/guarantees/{latest}/release",{"note":"تکرار"}).status_code==400

def test_customer_authorization_csrf_and_staff_roles(client):
    case,headers=new_case(client)
    assert client.get("/internal/customer/cases").status_code==401
    bad={**headers,"x-customer-id":"another-customer"}
    assert customer_post(client,case,bad,"accept",{"accepted":"yes"}).status_code==404
    assert client.post("/admin/customers",data={"name":"bad"}).status_code==403
    assert client.post("/admin/customers",headers={"Origin":"https://evil.example"}).status_code==403
    with SessionLocal.begin() as db:
        db.add(Staff(username="testcontent",name="محتوا",role="content",password_hash=passwords.hash("test-content-password")))
    with TestClient(app,follow_redirects=False) as other:
        login=other.get("/admin/login")
        assert other.post("/admin/login",data={"csrf":csrf(login),"username":"testcontent","password":"test-content-password"}).status_code==303
        assert other.get("/admin/cases").status_code==403
        assert post(other,f"/admin/cases/{case}/approve").status_code==403
        assert other.get("/admin/catalog/tours").status_code==200

def test_duplicate_receipt_and_excess_deposit(client):
    case,headers=new_case(client)
    data={"kind":"deposit","amount":"300001","reference":uuid4().hex,"terms_accepted":"yes"}
    assert customer_post(client,case,headers,"payment",data,image()).status_code==200
    assert customer_post(client,case,headers,"payment",data,image()).status_code==409
    pid=ids(case,Payment)[0]
    assert post(client,f"/admin/payments/{pid}/review",{"decision":"approved","note":"بیش از مبلغ"}).status_code==400
    with SessionLocal() as db: assert db.get(Payment,pid).status=="pending"

def excel(rows):
    wb=Workbook(); ws=wb.active; ws.title="Data"
    for row in rows: ws.append(row)
    stream=io.BytesIO(); wb.save(stream)
    return {"file":("data.xlsx",stream.getvalue(),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}

def test_excel_atomic_idempotent_and_formulas(client):
    ext=uuid4().hex
    def apply(rows):
        r=post(client,"/admin/imports/preview",{"kind":"countries"},excel(rows))
        assert r.status_code==303,r.text
        batch=r.headers["location"].split("batch=")[1]
        assert client.get(r.headers["location"]).status_code==200
        return post(client,f"/admin/imports/{batch}/apply")
    rows=[["external_id","title","flag","status"],[ext,"کشور نمونه","QZ","published"]]
    assert apply(rows).status_code==303
    rows[1][1]="کشور ویرایش‌شده"
    assert apply(rows).status_code==303
    with SessionLocal() as db:
        records=list(db.scalars(select(Catalog).where(Catalog.external_id==ext)))
        assert len(records)==1 and records[0].title=="کشور ویرایش‌شده"
    broken=[["external_id","title","flag","status"],[ext,"نباید ذخیره شود","QZ","published"],[uuid4().hex,"خراب","QZ","wrong-status"]]
    assert apply(broken).status_code==400
    with SessionLocal() as db: assert db.scalar(select(Catalog).where(Catalog.external_id==ext)).title=="کشور ویرایش‌شده"
    assert post(client,"/admin/imports/preview",{"kind":"countries"},excel([["external_id","title"],[uuid4().hex,"=1+1"]])).status_code==400

def test_cheque_cannot_secure_two_cases_and_private_files(client):
    prepared=[]
    for _ in range(2):
        case,headers=new_case(client)
        assert customer_post(client,case,headers,"payment",{"kind":"deposit","amount":"300000","reference":uuid4().hex,"terms_accepted":"yes"},image()).status_code==200
        assert post(client,f"/admin/payments/{ids(case,Payment)[0]}/review",{"decision":"approved","note":"تطبیق"}).status_code==303
        prepared.append((case,headers))
    case,headers=prepared[0]; other,other_headers=prepared[1]; check=cheque()
    assert customer_post(client,case,headers,"guarantee",check,image()).status_code==200
    assert customer_post(client,other,other_headers,"guarantee",check,image()).status_code==400
    fid=ids(case,ManagedFile)[0]
    assert client.get(f"/internal/customer/files/{fid}",headers=other_headers).status_code==404
    assert client.get(f"/internal/customer/files/{fid}",headers=headers).status_code==200

def test_refund_requires_review_and_unique_disbursement(client):
    case,headers=new_case(client)
    assert customer_post(client,case,headers,"payment",{"amount":"300000","reference":uuid4().hex,"terms_accepted":"yes"},image()).status_code==200
    assert post(client,f"/admin/payments/{ids(case,Payment)[0]}/review",{"decision":"approved","note":"تطبیق"}).status_code==303
    assert customer_post(client,case,headers,"guarantee",cheque(),image()).status_code==200
    gid=ids(case,Guarantee)[0]
    assert post(client,f"/admin/guarantees/{gid}/review",{"decision":"approved","note":"تطبیق","original":"on","registry":"on"}).status_code==303
    assert post(client,f"/admin/cases/{case}/refund",{"amount":"300001","reason":"انصراف"}).status_code==400
    assert post(client,f"/admin/cases/{case}/refund",{"amount":"300000","reason":"انصراف"}).status_code==303
    from .models import Refund
    rid=ids(case,Refund)[0]
    assert post(client,f"/admin/guarantees/{gid}/release",{"note":"تحویل"}).status_code==400
    assert post(client,f"/admin/refunds/{rid}/review",{"decision":"paid","reference":uuid4().hex}).status_code==400
    assert post(client,f"/admin/refunds/{rid}/review",{"decision":"approved"}).status_code==303
    assert post(client,f"/admin/refunds/{rid}/review",{"decision":"paid","reference":uuid4().hex}).status_code==303
    assert post(client,f"/admin/guarantees/{gid}/release",{"note":"تحویل پس از استرداد"}).status_code==303
    assert customer_post(client,case,headers,"guarantee",cheque(),image()).status_code==400

def test_poster_from_excel(client):
    assert client.get('/admin/posters/template').status_code==200
    r=post(client,'/admin/posters',{'heading':'سفر اقساطی'},excel([['title','price','currency'],['هتل نمونه',12500000,'IRT']]))
    assert r.status_code==200 and 'هتل نمونه' in r.text

def test_tour_and_hotel_excel_relationships(client):
    hotel_id=uuid4().hex; tour_id=uuid4().hex
    def apply(kind,rows):
        r=post(client,'/admin/imports/preview',{'kind':kind},excel(rows))
        assert r.status_code==303,r.text
        batch=r.headers['location'].split('batch=')[1]
        r=post(client,f'/admin/imports/{batch}/apply')
        assert r.status_code==303,r.text
    apply('hotels',[['external_id','title','price'],[hotel_id,'هتل اکسل',1250000]])
    apply('tours',[['external_id','title'],[tour_id,'تور بدون هتل']])
    apply('tours',[['external_id','title','hotels'],[tour_id,'تور با هتل مرتبط',hotel_id]])
    apply('tours',[['external_id','title'],[tour_id,'ویرایش عنوان و حفظ ارتباط']])
    with SessionLocal() as db:
        tour=db.scalar(select(Catalog).where(Catalog.external_id==tour_id))
        hotel=db.scalar(select(Catalog).where(Catalog.external_id==hotel_id))
        assert tour.details['hotels']==[hotel.id]

def test_excel_export_roundtrip_preserves_rates_and_departures(client):
    from datetime import date
    for kind,key,columns,values in [
        ('hotels','rates',['starts','ends','amount','currency'],[date(2026,10,1),date(2026,10,10),1250000,'IRT']),
        ('tours','departures',['external_id','departure','return_date','capacity'],['departure-1',date(2026,10,1),date(2026,10,5),12])
    ]:
        external=uuid4().hex; wb=Workbook(); ws=wb.active; ws.title='Data'
        ws.append(['external_id','title','featured']); ws.append([external,'آزمون جزئیات اکسل',True])
        child=wb.create_sheet(key); child.append(['parent_id',*columns]); child.append([external,*values])
        buf=io.BytesIO(); wb.save(buf)
        def upload(raw):
            r=post(client,'/admin/imports/preview',{'kind':kind},{'file':('roundtrip.xlsx',raw,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')})
            assert r.status_code==303,r.text
            batch=r.headers['location'].split('batch=')[1]
            r=post(client,f'/admin/imports/{batch}/apply'); assert r.status_code==303,r.text
        upload(buf.getvalue())
        r=client.get('/admin/imports/export/'+kind); assert r.status_code==200
        upload(r.content)
        with SessionLocal() as db:
            record=db.scalar(select(Catalog).where(Catalog.external_id==external))
            assert record.details['featured'] is True
            assert len(record.details[key])==1
            assert record.details[key][0][columns[0]]==str(values[0])

def portal_account():
    from .models import WebsiteUser
    identifier=str(uuid4())
    with SessionLocal.begin() as db:
        db.add(WebsiteUser(id=identifier,email=identifier+'@test.example',name='مشتری گفتگو',phone='09'+str(int(uuid4().hex[:12],16))[:9],password_hash='not-used-by-bridge'))
    return {"Authorization":"Bearer "+os.environ["ADMIN_BRIDGE_SECRET"],"x-customer-id":identifier}


def flight_intake_payload(scope="domestic"):
    identifier=uuid4().hex
    with SessionLocal.begin() as db:
        db.add(Catalog(id=identifier,kind="tickets",title="پرواز ثبت مسافر",status="published",price=120,currency="IRT",details={
            "scope":scope,"transport":"flight","origin":"تهران","destination_text":"کیش" if scope=="domestic" else "استانبول",
            "departure":"2030-01-10","time":"08:00","capacity":2,"down_payment":12,"monthly_installment":9,"installment_months":12,
            "trip_type":"round-trip","return_date":"2030-01-15","return_time":"12:00"}))
    person={"first_name":"مسافر","last_name":"آزمایشی","gender":"female","nationality":"IR","birth_date":"1990-01-01","document_type":"national_id","document_number":"0123456789"}
    if scope=="international": person.update(document_type="passport",document_number="A12345678",latin_first_name="Test",latin_last_name="Traveler",expiry="2030-01-15")
    return {"submission_key":uuid4().hex,"flight_id":identifier,"offer_version":1,"travelers":1,"quote":{"price":120,"currency":"IRT","down_payment":12,"monthly_installment":9},"passengers":[person]}


def flight_family_payload():
    from datetime import date, timedelta
    data = flight_intake_payload("international")
    departure = date.today() + timedelta(days=30)
    data.update(travelers=3, passenger_counts={"adults": 1, "children": 1, "infants": 1})
    adult = {**data["passengers"][0], "expiry": (departure + timedelta(days=730)).isoformat()}
    data["passengers"] = [adult, {**adult, "birth_date": (departure - timedelta(days=6*365)).isoformat(), "document_number": "B12345678"},
                          {**adult, "birth_date": (date.today() - timedelta(days=180)).isoformat(), "document_number": "C12345678"}]
    with SessionLocal.begin() as db:
        offer = db.get(Catalog, data["flight_id"])
        offer.details = {**offer.details, "departure": departure.isoformat(), "return_date": (departure + timedelta(days=3)).isoformat()}
        db.flush()
        data["offer_version"] = offer.version
    return data


@pytest.mark.parametrize('months', [3,4,6,9,12])
def test_selected_flight_period_is_revalidated_and_snapshotted(client, months):
    from .flight_rules import validate_flight
    from .flight_pricing import flight_plans
    from .models import TravelRequest
    data=flight_intake_payload()
    with SessionLocal.begin() as db:
        offer=db.get(Catalog,data['flight_id'])
        details={**offer.details,'cash_price':10000000,'deposit_percent':30,'monthly_interest_percent':6}
        values={'status':'published','currency':'IRT'}
        validate_flight(details,values)
        offer.details=details; offer.price=values['price']; db.flush()
        data['offer_version']=offer.version
        plan=next(p for p in flight_plans(details) if p['months']==months)
    headers=portal_account()
    data.update(installment_months=months,quote={key:plan[key] for key in ('price','down_payment','monthly_installment')})
    data['quote']['currency']='IRT'
    for invalid in [0,8,10,True,'3',[],None]:
        assert client.post('/internal/customer/flight-requests',headers=headers,json={**data,'installment_months':invalid}).status_code==400
    assert client.post('/internal/customer/flight-requests',headers=headers,json={**data,'quote':{**data['quote'],'price':1}}).status_code==409
    response=client.post('/internal/customer/flight-requests',headers=headers,json=data)
    assert response.status_code==200,response.text
    identifier=response.json()['id']
    with SessionLocal.begin() as db:
        lead=db.get(TravelRequest,identifier)
        assert lead.flight_details['offer']['installment_months']==months
        assert lead.flight_details['offer']['price']==plan['price']
        customer=lead.customer_id
        wrong_policy=db.scalar(select(Policy).where(Policy.months==(6 if months==12 else 12))).id
        right_policy=db.scalar(select(Policy).where(Policy.months==months)).id
        offer=db.get(Catalog,data['flight_id'])
        changed={**offer.details,'cash_price':11000000}
        validate_flight(changed,values); offer.details=changed; offer.price=values['price']
    # Existing request retains the accepted quote even after a catalog update.
    with SessionLocal() as db:
        assert db.get(TravelRequest,identifier).flight_details['offer']['price']==plan['price']
    case_data={'request_id':identifier,'customer_id':customer,'policy_id':wrong_policy,'title':'پرواز دوره انتخابی','traveler_count':'1','total':str(plan['price']),'down_payment':str(plan['down_payment']),'fee':'0','guarantee_amount':'15000000','first_due':'2030-01-01','terms':'شرایط قطعی'}
    assert post(client,'/admin/cases',case_data).status_code==400
    case_data['policy_id']=right_policy
    response=post(client,'/admin/cases',case_data)
    assert response.status_code==303,response.text
    with SessionLocal() as db:
        case=db.get(Case,db.get(TravelRequest,identifier).case_id)
        assert case.months==months and case.travel_snapshot['flight']['installment_months']==months


def test_flight_family_composition_saved_and_infant_does_not_consume_seat(client):
    from .models import TravelRequest
    data = flight_family_payload()
    response = client.post("/internal/customer/flight-requests", headers=portal_account(), json=data)
    assert response.status_code == 200, response.text
    with SessionLocal() as db:
        item = db.get(TravelRequest, response.json()["id"])
        assert item.travelers == 3
        assert item.flight_details["passenger_counts"] == data["passenger_counts"]
        assert [row["passenger_type"] for row in item.flight_details["passengers"]] == ["adult", "child", "infant"]
    html = client.get("/admin/requests/" + response.json()["id"]).text
    assert "نوزاد بدون صندلی" in html and "گروه سنی در پرواز رفت" in html


@pytest.mark.parametrize("counts", [
    {"adults": 0, "children": 2, "infants": 1}, {"adults": 1, "children": 0, "infants": 2},
    {"adults": 9, "children": 1, "infants": 0}, {"adults": True, "children": 1, "infants": 1},
    {"adults": 1.5, "children": 1, "infants": 0}, {"adults": 1, "children": -1, "infants": 1},
    {"adults": 1, "children": 1}, {"adults": 1, "children": 0, "infants": 0}, None,
])
def test_flight_family_rejects_invalid_composition(client, counts):
    data = flight_family_payload()
    data["passenger_counts"] = counts
    assert client.post("/internal/customer/flight-requests", headers=portal_account(), json=data).status_code == 400


@pytest.mark.parametrize("index,birthday,valid", [(1, "2018-01-11", True), (1, "2018-01-10", False), (0, "2018-01-11", False)])
def test_flight_group_age_boundary_is_departure_not_booking_day(client, index, birthday, valid):
    data = flight_intake_payload("international")
    data.update(travelers=2, passenger_counts={"adults": 1, "children": 1, "infants": 0})
    data["passengers"].append({**data["passengers"][0], "birth_date": "2019-01-01", "document_number": "B12345678"})
    data["passengers"][index]["birth_date"] = birthday
    response = client.post("/internal/customer/flight-requests", headers=portal_account(), json=data)
    assert response.status_code == (200 if valid else 400), response.text
    if not valid: assert "گروه سنی" in response.text


def test_flight_family_supports_nine_seats_plus_nine_infants(client):
    data = flight_family_payload()
    adult, _, infant = data["passengers"]
    data.update(travelers=18, passenger_counts={"adults": 9, "children": 0, "infants": 9})
    data["passengers"] = [{**(adult if i < 9 else infant), "document_number": f"P12345{i:02}"} for i in range(18)]
    with SessionLocal.begin() as db:
        offer = db.get(Catalog, data["flight_id"])
        offer.details = {**offer.details, "capacity": 9}
        db.flush()
        data["offer_version"] = offer.version
    response = client.post("/internal/customer/flight-requests", headers=portal_account(), json=data)
    assert response.status_code == 200, response.text


def test_flight_intake_saved_private_and_retry_safe(client):
    from .models import TravelRequest, RequestMessage
    headers=portal_account(); data=flight_intake_payload()
    response=client.post("/internal/customer/flight-requests",headers=headers,json=data)
    assert response.status_code==200,response.text
    identifier=response.json()["id"]
    assert client.post("/internal/customer/flight-requests",headers=headers,json=data).json()["id"]==identifier
    with SessionLocal() as db:
        item=db.get(TravelRequest,identifier)
        assert item.flight_details["passengers"][0]["document_number"]=="0123456789"
        assert item.flight_details["offer"]["price"]==120
        assert db.scalar(select(func.count()).select_from(RequestMessage).where(RequestMessage.request_id==identifier))==1
    admin=client.get("/admin/requests/"+identifier)
    assert admin.status_code==200 and "0123456789" in admin.text and "مشخصات اولیه" in admin.text
    owned_requests = client.get("/internal/customer/requests",headers=headers).json()["requests"]
    assert owned_requests[0]["passengers"][0]["document_number"] == "0123456789"
    assert "0123456789" not in json.dumps(owned_requests[0]["messages"])
    assert client.get("/internal/customer/requests",headers=portal_account()).json()=={"requests":[]}
    data["passengers"][0]["first_name"]="تغییر"
    assert client.post("/internal/customer/flight-requests",headers=headers,json=data).status_code==409
    assert client.post("/internal/customer/flight-requests",json=data).status_code==401


@pytest.mark.parametrize("change,status", [
    ("count",400),("duplicate",400),("capacity",409),("quote",409),("closed",410),("version",409),
    ("national_id",400),("future_birth",400),("foreign_id",400),("expired_return",400),("latin",400),
])
def test_flight_intake_rejects_invalid_passengers_and_stale_offers(client,change,status):
    data=flight_intake_payload("international" if change in {"expired_return","latin"} else "domestic")
    if change=="count": data["travelers"]=2
    if change=="duplicate": data["travelers"]=2; data["passengers"]*=2
    if change=="capacity": data["travelers"]=3
    if change=="quote": data["quote"]["price"]=1
    if change=="version":
        with SessionLocal.begin() as db:
            offer=db.get(Catalog,data['flight_id']); offer.details={**offer.details,'time':'09:00'}
    if change=="closed":
        with SessionLocal.begin() as db: db.get(Catalog,data["flight_id"]).status="archived"
    if change=="national_id": data["passengers"][0]["document_number"]="1111111111"
    if change=="future_birth": data["passengers"][0]["birth_date"]="2099-01-01"
    if change=="foreign_id": data["passengers"][0]["nationality"]="TR"
    if change=="expired_return": data["passengers"][0]["expiry"]="2030-01-12"
    if change=="latin": data["passengers"][0]["latin_first_name"]="فارسی"
    response=client.post("/internal/customer/flight-requests",headers=portal_account(),json=data)
    assert response.status_code==status,response.text


def test_international_flight_intake_normalizes_documents(client):
    data=flight_intake_payload("international")
    data["passengers"][0].update(document_number="a۱۲۳۴۵۶۷۸",nationality="ir")
    response=client.post("/internal/customer/flight-requests",headers=portal_account(),json=data)
    assert response.status_code==200,response.text
    from .models import TravelRequest
    with SessionLocal() as db:
        person=db.get(TravelRequest,response.json()["id"]).flight_details["passengers"][0]
        assert person["document_number"]=="A12345678" and person["nationality"]=="IR"

def test_flight_intake_prefills_case_but_keeps_finance_and_document_gates(client, monkeypatch):
    from .models import TravelRequest, PassengerSubmission
    headers=portal_account(); data=flight_intake_payload()
    response=client.post('/internal/customer/flight-requests',headers=headers,json=data)
    assert response.status_code==200,response.text
    rid=response.json()['id']
    with SessionLocal() as db:
        customer_id=db.get(TravelRequest,rid).customer_id
        policy=db.scalar(select(Policy).where(Policy.months==12)).id
    response=post(client,'/admin/cases',{'request_id':rid,'customer_id':customer_id,'product_id':data['flight_id'],'policy_id':policy,'title':'درخواست پرواز','traveler_count':'1','total':'1000000','down_payment':'300000','guarantee_amount':'900000','fee':'0','first_due':'2030-01-01','terms':'شرایط قطعی'})
    assert response.status_code==303,response.text
    case=client.get('/internal/customer/cases',headers=headers).json()['cases'][0]
    initial=case['passenger_submission']
    assert initial['status']=='missing' and initial['revision']==0
    assert initial['passengers']==[{**data['passengers'][0], 'passenger_type':'adult'}]
    assert customer_post(client,case['id'],headers,'passengers',{'revision':'0','passengers':json.dumps(initial['passengers'])}).status_code==400
    assert case['requires_confirmation'] is True
    checkout = client.get(f'/internal/customer/requests/{rid}/checkout', headers=headers).json()
    assert checkout['status'] == 'ready'
    assert client.post(f'/internal/customer/requests/{rid}/confirm', headers=headers,
                       data={'months':12, 'fingerprint':checkout['fingerprint'], 'accepted':'yes'}).status_code == 200
    verify_test_gateway(client, case['id'], headers, monkeypatch)
    assert customer_post(client,case['id'],headers,'guarantee',cheque(),image()).status_code==200
    assert post(client,f'/admin/guarantees/{ids(case["id"],Guarantee)[0]}/review',{'decision':'approved','note':'تطبیق اصل','registry':'on','original':'on'}).status_code==303
    # Preliminary identity data does not replace the later document upload.
    assert customer_post(client,case['id'],headers,'passengers',{'revision':'0','passengers':json.dumps(initial['passengers'])}).status_code==400
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(PassengerSubmission).where(PassengerSubmission.case_id==case['id']))==0


def test_requests_conversations_ownership_and_conversion(client):
    from .models import TravelRequest
    headers=portal_account(); other=portal_account()
    data={'submission_key':uuid4().hex,'title':'سفر خانوادگی','body':'دو نفر، سفر اقساطی','travelers':'2','destination':'مقصد آزمون'}
    r=client.post('/internal/customer/requests',headers=headers,data=data); assert r.status_code==200,r.text
    rid=r.json()['id']
    assert client.post('/internal/customer/requests',headers=headers,data=data).json()['id']==rid
    assert client.get('/internal/customer/requests',headers=other).json()=={'requests':[]}
    assert client.post(f'/internal/customer/requests/{rid}/message',headers=other,data={'body':'wrong account'}).status_code==404
    with SessionLocal() as db:
        request=db.get(TravelRequest,rid); version=request.version; customer_id=request.customer_id
        policy=db.scalar(select(Policy).where(Policy.months==3)).id
    assert client.get('/admin/requests/'+rid).status_code==200
    r=post(client,'/admin/requests/'+rid,{'version':version,'status':'contacted','body':'یادداشت خصوصی آزمون','internal':'on','follow_up':'2030-01-01'}); assert r.status_code==303,r.text
    assert post(client,'/admin/requests/'+rid,{'version':version,'status':'closed'}).status_code==409
    public=client.get('/internal/customer/requests',headers=headers).json()['requests'][0]
    assert len(public['messages'])==1 and 'خصوصی' not in json.dumps(public,ensure_ascii=False)
    assert client.post(f'/internal/customer/requests/{rid}/message',headers=headers,data={'body':'لطفاً پیشنهاد را ارسال کنید'}).status_code==200
    case_data={'request_id':rid,'customer_id':customer_id,'policy_id':policy,'title':data['title'],'traveler_count':'2','total':'1000000','down_payment':'300000','guarantee_amount':'900000','fee':'0','first_due':'2030-01-01','terms':'شرایط قطعی'}
    r=post(client,'/admin/cases',case_data); assert r.status_code==303,r.text
    assert post(client,'/admin/cases',case_data).status_code==400
    public=client.get('/internal/customer/requests',headers=headers).json()['requests'][0]
    assert public['status']=='quoted' and public['case_id']
    assert client.get('/internal/customer/cases',headers=headers).json()['cases'][0]['passenger_submission']['count']==2

def approve_finance(client,case,headers):
    assert customer_post(client,case,headers,'payment',{'amount':'300000','reference':uuid4().hex,'terms_accepted':'yes'},image()).status_code==200
    assert post(client,f'/admin/payments/{ids(case,Payment)[0]}/review',{'decision':'approved','note':'تطبیق وصول'}).status_code==303
    assert customer_post(client,case,headers,'guarantee',cheque(),image()).status_code==200
    assert post(client,f'/admin/guarantees/{ids(case,Guarantee)[0]}/review',{'decision':'approved','note':'تطبیق اصل','registry':'on','original':'on'}).status_code==303
    assert post(client,f'/admin/cases/{case}/approve').status_code==303

def test_passenger_revision_finance_gate_and_issue(client):
    from .models import PassengerSubmission
    case,headers=new_case(client)
    person={'first_name':'نام','last_name':'آزمون','birth_date':'1990-01-01','nationality':'IR','document_type':'national_id','document_number':'0123456789'}
    data={'revision':'0','passengers':json.dumps([person])}; upload={'document_0':image()['file']}
    assert customer_post(client,case,headers,'passengers',data,upload).status_code==400
    approve_finance(client,case,headers)
    assert customer_post(client,case,headers,'accept',{'accepted':'yes'}).status_code==200
    assert post(client,f'/admin/cases/{case}/issue',{'reference':'REF'},image()).status_code==400
    assert customer_post(client,case,headers,'passengers',data,upload).status_code==200
    assert customer_post(client,case,headers,'passengers',data,upload).status_code==409
    assert client.get('/admin/passengers').status_code==200
    assert client.get('/admin/cases/'+case).status_code==200
    review=f'/admin/cases/{case}/passengers/review'
    assert post(client,review,{'revision':'1','decision':'correction','note':'تصحیح نام'}).status_code==303
    with SessionLocal() as db: fid=db.get(PassengerSubmission,ids(case,PassengerSubmission)[0]).passengers[0]['file_id']
    other,other_headers=new_case(client)
    assert client.get('/internal/customer/files/'+fid,headers=other_headers).status_code==404
    person.update(first_name='نام اصلاح‌شده',file_id=fid); data.update(revision='1',passengers=json.dumps([person]))
    assert customer_post(client,case,headers,'passengers',data).status_code==200
    assert post(client,review,{'revision':'1','decision':'approved','note':'نسخه قدیمی'}).status_code==409
    assert post(client,review,{'revision':'2','decision':'approved','note':'همه مدارک تطبیق داده شد'}).status_code==303
    assert post(client,f'/admin/cases/{case}/issue',{'reference':'REF'},image()).status_code==303
    assert post(client,review,{'revision':'2','decision':'correction','note':'پس از صدور'}).status_code==400
    with SessionLocal() as db:
        assert db.get(Case,case).booking_state=='issued'
        assert len(ids(case,PassengerSubmission))==2


@pytest.mark.parametrize("service", ["flight", "train", "bus"])
def test_purchase_passenger_initial_roster_is_visible_under_buyer(client, service):
    from .models import TravelRequest
    case_id, headers = new_case(client)
    rows = [dict(first_name="علی", last_name="مسافر اول", gender="male", nationality="IR", birth_date="1990-01-01", document_type="national_id", document_number="0123456789"),
            dict(first_name="سارا", last_name="مسافر دوم", gender="female", nationality="IR", birth_date="1995-02-03", document_type="national_id", document_number="0012345679")]
    with SessionLocal.begin() as db:
        case = db.get(Case, case_id); case.traveler_count = 2
        db.add(TravelRequest(customer_id=case.customer_id, case_id=case_id, submission_key=uuid4().hex,
            title="خرید برای دیگران", service=service, travelers=2, **{service+"_details":{"passengers":rows}}))
    overview = client.get("/internal/customer/cases", headers=headers).json()["cases"][0]
    assert overview["buyer"]["name"] == "مشتری آزمون"
    assert overview["passenger_submission"]["passengers"] == rows
    html = client.get("/admin/cases/"+case_id).text
    assert "علی مسافر اول" in html and "سارا مسافر دوم" in html and "خریدار و صاحب حساب" in html
    requests = client.get("/internal/customer/requests", headers=headers).json()["requests"]
    assert requests[0]["passengers"] == rows
    other, other_headers = new_case(client)
    assert not client.get("/internal/customer/requests", headers=other_headers).json()["requests"]


def submitted_roster(client):
    from .models import PassengerSubmission
    case_id, headers = new_case(client)
    with SessionLocal.begin() as db: db.get(Case, case_id).traveler_count = 2
    approve_finance(client, case_id, headers)
    assert customer_post(client,case_id,headers,"accept",{"accepted":"yes"}).status_code == 200
    rows = [dict(first_name="علی", last_name="مسافر اول", gender="male", nationality="IR", birth_date="1990-01-01", document_type="national_id", document_number="0123456789"),
            dict(first_name="سارا", last_name="مسافر دوم", gender="female", nationality="IR", birth_date="1995-02-03", document_type="national_id", document_number="0012345679")]
    assert customer_post(client,case_id,headers,"passengers",{"revision":"0","passengers":json.dumps(rows)},
        {"document_0":image()["file"],"document_1":image()["file"]}).status_code == 200
    submission_id = ids(case_id, PassengerSubmission)[0]
    assert post(client,f"/admin/cases/{case_id}/passengers/review",{"revision":"1","decision":"approved","note":"تطبیق هر دو مسافر با مدارک"}).status_code == 303
    return case_id, headers, submission_id


@pytest.mark.parametrize("mode", ["group", "individual"])
def test_issued_documents_are_bound_to_each_approved_passenger_and_buyer(client, mode):
    from .models import PassengerSubmission, WebsiteUser
    from uuid import UUID
    case_id, headers, submission_id = submitted_roster(client)
    identifier = str(UUID(headers["x-customer-id"]))
    with SessionLocal.begin() as db:
        buyer = db.get(Customer, db.get(Case, case_id).customer_id)
        buyer.external_user_id = identifier
        db.add(WebsiteUser(id=identifier,email=uuid4().hex+"@test.invalid",name=buyer.name,phone=buyer.phone,password_hash="not-used"))
    headers = {**headers,"x-customer-id":identifier}
    data = {"reference":"PNR-EXAMPLE", "document_mode":mode, "passenger_revision":"0"}
    assert post(client,f"/admin/cases/{case_id}/issue", data).status_code == 409
    data["passenger_revision"] = "1"
    if mode == "individual":
        data.update(ticket_reference_0="TICKET-001",ticket_reference_1="TICKET-002")
        assert post(client,f"/admin/cases/{case_id}/issue",data,{"ticket_0":image()["file"]}).status_code == 400
        uploads = {"ticket_0":image()["file"],"ticket_1":image()["file"]}
    else: uploads = image()
    response = post(client,f"/admin/cases/{case_id}/issue",data,uploads)
    assert response.status_code == 303, response.text
    current = client.get("/internal/customer/cases",headers=headers).json()["cases"][0]
    assert current["buyer"]["name"] == "مشتری آزمون" and current["booking_state"] == "issued"
    roster = current["passenger_submission"]
    assert roster["passengers"][0]["gender"] == "male" and roster["passengers"][1]["gender"] == "female"
    documents = roster["issuance"]["documents"]
    assert [d["passenger"]["first_name"] for d in documents] == ["علی","سارا"]
    assert [d["reference"] for d in documents] == (["PNR-EXAMPLE"]*2 if mode=="group" else ["TICKET-001","TICKET-002"])
    assert all(d["shared"] == (mode=="group") for d in documents)
    for document in documents:
        assert client.get("/internal/customer/files/"+document["file_id"],headers=headers).status_code == 200
    other, other_headers = new_case(client)
    assert client.get("/internal/customer/files/"+documents[0]["file_id"],headers=other_headers).status_code == 404
    html = client.get("/admin/users/"+identifier).text
    assert "علی مسافر اول" in html and "سارا مسافر دوم" in html and "PNR-EXAMPLE" in html
    assert post(client,f"/admin/cases/{case_id}/issue",data,uploads).status_code == 400
    assert post(client,f"/admin/cases/{case_id}/passengers/review",{"revision":"1","decision":"correction","note":"پس از صدور"}).status_code == 400
    with SessionLocal() as db:
        assert db.get(PassengerSubmission,submission_id).passengers == roster["passengers"]


def test_passenger_identity_file_cannot_be_reassigned_to_someone_else(client):
    from .models import PassengerSubmission
    case_id, headers, submission_id = submitted_roster(client)
    assert post(client,f"/admin/cases/{case_id}/passengers/review",{"revision":"1","decision":"correction","note":"بازبینی"}).status_code == 303
    with SessionLocal() as db: rows = [dict(p) for p in db.get(PassengerSubmission, submission_id).passengers]
    rows[0]["file_id"],rows[1]["file_id"] = rows[1]["file_id"],rows[0]["file_id"]
    assert customer_post(client,case_id,headers,"passengers",{"revision":"1","passengers":json.dumps(rows)}).status_code == 400

@pytest.mark.parametrize("transport", ["flight", "train", "bus"])
def test_company_directory_saves_logo_once_and_keeps_stable_identity(client, transport):
    title = "شرکت آزمون " + uuid4().hex
    response = post(client, "/admin/companies/save", dict(title=title, transport=transport, status="published"), {"image": image()["file"]})
    assert response.status_code == 303, response.text
    with SessionLocal.begin() as db:
        item = db.scalar(select(Catalog).where(Catalog.title == title))
        identifier, version, logo = item.id, item.version, item.details["image"]
        assert item.kind == "airlines" and item.details["transport"] == transport
        assert not db.get(ManagedFile, logo).private and db.get(ManagedFile, logo).mime == "image/webp"
    data = dict(id=identifier, version=str(version), title=title+" جدید", transport=transport, status="published")
    assert post(client, "/admin/companies/save", data).status_code == 303
    assert post(client, "/admin/companies/save", data).status_code == 409
    with SessionLocal() as db:
        item = db.get(Catalog, identifier)
        assert item.details["image"] == logo and item.title == title+" جدید"
        version = item.version
    assert post(client, "/admin/companies/save", {**data,"version":str(version),"transport":"train" if transport!="train" else "bus"}).status_code == 400
    assert post(client, "/admin/companies/save", dict(title=title+" جدید", transport=transport, status="published")).status_code == 400
    page = client.get("/admin/catalog/airlines?transport="+transport)
    assert page.status_code == 200 and identifier in page.text and "شرکت‌های حمل‌ونقل" in page.text
    choices = client.get("/admin/companies/options").json()["companies"]
    company = next(r for r in choices if r["id"] == identifier)
    assert company["image"] == logo and set(company) == {"id","title","kind","transport","image","status","version"}
    assert post(client, f"/admin/companies/{identifier}/archive", {"version":str(version)}).status_code == 303
    assert identifier not in [r["id"] for r in client.get("/admin/companies/options").json()["companies"]]


def test_company_directory_preserves_legacy_bus_ids_and_rejects_wrong_picker_type(client):
    from fastapi.testclient import TestClient
    title = "تعاونی قدیمی " + uuid4().hex
    with SessionLocal.begin() as db:
        item = Catalog(kind="bus-companies", title=title, status="published", external_id=uuid4().hex, details={"description":"KEEP"})
        db.add(item); db.flush(); identifier, version = item.id, item.version
    assert post(client, "/admin/companies/save", dict(id=identifier,version=str(version),title=title+" جدید",transport="bus",status="published")).status_code == 303
    with SessionLocal() as db:
        item = db.get(Catalog, identifier)
        assert item.kind == "bus-companies" and item.details["description"] == "KEEP" and item.external_id
    old = client.get("/admin/buses/companies?edit="+identifier)
    assert old.status_code == 303 and identifier in old.headers["location"]
    assert identifier in client.get("/admin/catalog/airlines?transport=bus").text
    assert "data-company-mode=\"bus\"" in client.get("/admin/buses/services").text
    assert "data-company-filter" in client.get("/admin/catalog/trains").text
    assert 'data-company-mode="train"' in client.get("/admin/catalog/train-vehicles").text
    with SessionLocal.begin() as db:
        company = Catalog(kind="airlines", title="پرواز "+uuid4().hex, status="published", details={"transport":"flight"})
        db.add(company); db.flush(); flight_id = company.id
    wrong = catalog_form("train-vehicles", status="draft", carrier=flight_id)
    assert post(client, "/admin/catalog/train-vehicles/save", wrong).status_code == 400
    wrong = catalog_form("tickets", status="draft", scope="domestic", transport="bus", airline=flight_id)
    assert post(client, "/admin/catalog/tickets/save", wrong).status_code == 400
    with TestClient(app, follow_redirects=False) as anonymous:
        assert anonymous.get("/admin/companies/options").status_code == 303
        assert anonymous.post("/admin/companies/save", data={"title":"blocked"}).status_code == 303


def catalog_form(kind, **extra):
    result={f['key']:f['options'][0][0] for f in CATALOG[kind]['fields'] if f['type']=='select'}
    if kind == 'tickets':
        result.update(down_payment='12', monthly_installment='9')
    scope=extra.get('scope','international')
    with SessionLocal.begin() as db:
        countries={}
        for code in ['IR','TR']:
            country=db.scalar(select(Catalog).where(Catalog.external_id=='test-country-'+code))
            if not country:
                priority=(db.scalar(select(func.max(Catalog.sort_order)).where(Catalog.kind=='countries')) or 0)+1
                country=Catalog(kind='countries',title=code,external_id='test-country-'+code,status='published',sort_order=priority,details={'flag':code}); db.add(country); db.flush()
            countries[code]=country.id
        code='IR' if scope=='domestic' else 'TR'
        destination=db.scalar(select(Catalog).where(Catalog.external_id=='test-city-'+code))
        if not destination:
            destination=Catalog(kind='destinations',title='شهر آزمون '+code,external_id='test-city-'+code,status='published',details={'country':countries[code]}); db.add(destination); db.flush()
        details={'scope':scope,'country':countries[code],'destination':destination.id,'origin_country':countries['IR'],'destination_country':countries[code]}
    return {**result,'title':'خدمت آزمون','external_id':uuid4().hex,'status':'published',**details,'city':'شهر آزمون','address':'آدرس هتل','origin':'تهران','destination_text':'مقصد آزمون','duration':'3','departure':'2030-01-10','time':'12:00','origin_airport':'IKA','destination_airport':'IST','origin_station':'ایستگاه تهران','destination_station':'ایستگاه مقصد','origin_terminal':'پایانه تهران','destination_terminal':'پایانه مقصد',**extra}

@pytest.mark.parametrize('scope,currency', [('domestic','IRT'),('international','USD'),('international','EUR')])
def test_tour_twelve_month_offer_and_private_source(client,scope,currency):
    form=catalog_form('tours',scope=scope,currency=currency,price_mode='installments',
        down_payment='۴۰۰',monthly_payment='۸۰',price='999999',price_basis='هر نفر در اتاق دوتخته',
        price_valid_until='2099-12-31',price_source='supplier-private-quote',nights='2',hotel_stars='5',board='BB')
    response=post(client,'/admin/catalog/tours/save',form)
    assert response.status_code==303,response.text
    with SessionLocal() as db:
        item=db.scalar(select(Catalog).where(Catalog.external_id==form['external_id']))
        assert item.price==1360 and item.currency==currency
        assert item.details['installment_months']==12
        assert item.details['price_source']=='supplier-private-quote'
        identifier=item.id
    payload=client.get('/internal/catalog/tours?scope='+scope).json()
    public=next(item for item in payload['items'] if item['id']==identifier)
    assert public['details']['monthly_payment']==80
    assert public['details']['nights']==2
    assert 'price_source' not in public['details']
    assert not any(field['key']=='price_source' for field in payload['fields'])
    assert 'data-tour-pricing' in client.get('/admin/catalog/tours?edit='+identifier).text


@pytest.mark.parametrize('overrides', [
    {'currency':'IRT'}, {'monthly_payment':'0'}, {'down_payment':'-1'}, {'monthly_payment':'1.5'},
    {'price_valid_until':'2000-01-01'}, {'price_basis':''}, {'price_source':''},
    {'monthly_payment':'9000000000000'}, {'scope':'domestic','currency':'USD'},
])
def test_tour_offer_rejects_invalid_currency_amount_and_expiry(client,overrides):
    form=catalog_form('tours',currency='EUR',price_mode='installments',down_payment='400',monthly_payment='80',
        price_basis='هر نفر',price_valid_until='2099-12-31',price_source='test-source')
    response=post(client,'/admin/catalog/tours/save',{**form,**overrides})
    assert response.status_code==400,response.text


def test_tour_content_scope_sections_publication_and_hero_uniqueness(client):
    hero={'title':'عنوان تور داخلی از پنل','scope':'domestic','section':'hero','status':'published','eyebrow':'سفر در ایران',
          'search_title':'مقصد بعدی','results_title':'پیشنهاد سفر','sort_order':'1'}
    assert post(client,'/admin/catalog/tour-content/save',hero).status_code==303
    assert post(client,'/admin/catalog/tour-content/save',hero).status_code==400
    assert post(client,'/admin/catalog/tour-content/save',{**hero,'scope':'international'}).status_code==303
    faq={'title':'پرسش سفر داخلی','scope':'domestic','section':'faq','status':'draft','entries':json.dumps([{'title':'پرسش','body':'پاسخ'}])}
    assert post(client,'/admin/catalog/tour-content/save',faq).status_code==303
    payload=client.get('/internal/catalog/tour-content').json()
    assert not any(item['title']=='پرسش سفر داخلی' for item in payload['items'])
    assert any(item['details'].get('search_title')=='مقصد بعدی' for item in payload['items'])
    with SessionLocal() as db:
        item=db.scalar(select(Catalog).where(Catalog.kind=='tour-content',Catalog.title==faq['title']))
        identifier,version=item.id,item.version
    assert post(client,'/admin/catalog/tour-content/save',{**faq,'id':identifier,'version':str(version),'status':'published'}).status_code==303
    payload=client.get('/internal/catalog/tour-content').json()
    assert next(item for item in payload['items'] if item['id']==identifier)['details']['entries']==[{'title':'پرسش','body':'پاسخ'}]
    assert post(client,'/admin/catalog/tour-content/'+identifier+'/archive').status_code==303
    assert not any(item['id']==identifier for item in client.get('/internal/catalog/tour-content').json()['items'])
    assert post(client,'/admin/catalog/tour-content/save',{'title':'لینک مخرب','scope':'all','section':'cta','status':'published','link':'javascript:alert(1)'}).status_code==400
    for link,label in [('https://example.com','مشاوره'), ('/contact',''), ('','مشاوره')]:
        assert post(client,'/admin/catalog/tour-content/save',{'title':'مشاوره','section':'cta','status':'published','link':link,'link_label':label}).status_code==400
    assert post(client,'/admin/catalog/tour-content/save',{'title':'مشاوره','section':'cta','status':'published','link':'/contact','link_label':'ارتباط'}).status_code==303


def test_departure_validation_and_immutable_selection(client):
    from .models import Departure
    row={'external_id':'D-1','departure':'2030-01-10','return_date':'2030-01-15','capacity':2,'availability':'sold_out','booking_deadline':'2030-01-08','return_departure_time':'19:30'}
    form=catalog_form('tours',departures=json.dumps([row]),price='1000000')
    r=post(client,'/admin/catalog/tours/save',form); assert r.status_code==303,r.text
    with SessionLocal() as db:
        product=db.scalar(select(Catalog).where(Catalog.external_id==form['external_id']))
        pid=product.id; version=product.version; dep=db.scalar(select(Departure).where(Departure.tour_id==pid)).id
    case,headers=new_case(client)
    with SessionLocal() as db:
        c=db.get(Case,case); customer=c.customer_id; policy=db.scalar(select(Policy)).id
    proposal={'customer_id':customer,'policy_id':policy,'product_id':pid,'departure_id':dep,'title':'پیشنهاد','total':'1000000','down_payment':'300000','guarantee_amount':'900000','fee':'0','first_due':'2030-01-01','terms':'شرایط','traveler_count':'1'}
    assert post(client,'/admin/cases',proposal).status_code==400
    row.update(availability='available',return_date='2030-01-09')
    form.update(version=version,departures=json.dumps([row]))
    assert post(client,'/admin/catalog/tours/save',{**form,'id':pid}).status_code==400
    row['return_date']='2030-01-15'; form['departures']=json.dumps([row])
    assert post(client,'/admin/catalog/tours/save',{**form,'id':pid}).status_code==303
    with SessionLocal() as db: proposal['departure_id']=db.scalar(select(Departure).where(Departure.tour_id==pid)).id
    proposal['traveler_count']='3'; assert post(client,'/admin/cases',proposal).status_code==400
    proposal['traveler_count']='2'; r=post(client,'/admin/cases',proposal); assert r.status_code==303,r.text
    created=r.headers['location'].split('?')[0].rsplit('/',1)[1]
    r=post(client,'/admin/pricing',{'products':pid,'fields':'price','method':'percent','direction':'increase','amount':'10'}); assert r.status_code==303,r.text
    with SessionLocal() as db:
        c=db.get(Case,created)
        assert c.total==1000000 and c.passport_required and c.traveler_count==2
        assert c.travel_snapshot['departure']['return_departure_time']=='19:30'
        assert c.travel_date=='2030-01-10' and db.get(Catalog,pid).price==1100000

def test_rate_bulk_currency_filter_and_excel_roundtrip(client):
    from .models import Rate
    rates=[{'starts':'2030-01-01','ends':'2030-01-31','room':'double','amount':100,'child_bed':30,'currency':'USD','availability':'on_request'}, {'starts':'2030-01-01','ends':'2030-01-31','room':'single','amount':200,'child_bed':60,'currency':'EUR','availability':'available'}]
    form=catalog_form('hotels',rates=json.dumps(rates),price='1000',child_bed='500')
    r=post(client,'/admin/catalog/hotels/save',form); assert r.status_code==303,r.text
    with SessionLocal() as db: pid=db.scalar(select(Catalog.id).where(Catalog.external_id==form['external_id']))
    r=post(client,'/admin/pricing',{'products':pid,'fields':['amount','child_bed'],'method':'fixed','direction':'increase','amount':'10','currency':'USD'}); assert r.status_code==303,r.text
    with SessionLocal() as db:
        rows=list(db.scalars(select(Rate).where(Rate.record_id==pid).order_by(Rate.currency)))
        assert [(r.currency,r.amount,r.details['child_bed']) for r in rows]==[('EUR',200,60),('USD',110,40)]
        assert db.get(Catalog,pid).details['child_bed']==500
    exported=client.get('/admin/imports/export/hotels')
    r=post(client,'/admin/imports/preview',{'kind':'hotels'},{'file':('rates.xlsx',exported.content,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}); assert r.status_code==303,r.text
    r=post(client,'/admin/imports/'+r.headers['location'].split('batch=')[1]+'/apply'); assert r.status_code==303,r.text
    with SessionLocal() as db:
        row=next(r for r in db.get(Catalog,pid).details['rates'] if r['currency']=='USD')
        assert row['availability']=='on_request' and row['room']=='double' and row['amount']==110
        rate_id=db.scalar(select(Rate.id).where(Rate.record_id==pid,Rate.currency=='EUR'))
    case,_=new_case(client)
    with SessionLocal() as db:
        customer=db.get(Case,case).customer_id; policy=db.scalar(select(Policy.id))
    proposal={'customer_id':customer,'policy_id':policy,'product_id':pid,'hotel_id':pid,'rate_id':rate_id,'travel_date':'2030-02-01','title':'اقامت آزمون','total':'1000000','down_payment':'300000','guarantee_amount':'900000','fee':'0','first_due':'2030-01-01','terms':'شرایط','traveler_count':'1'}
    assert post(client,'/admin/cases',proposal).status_code==400
    proposal['travel_date']='2030-01-10'; r=post(client,'/admin/cases',proposal); assert r.status_code==303,r.text
    created=r.headers['location'].split('?')[0].rsplit('/',1)[1]
    assert post(client,'/admin/pricing',{'products':pid,'fields':'amount','method':'percent','direction':'increase','amount':'10'}).status_code==303
    assert post(client,'/admin/pricing',{'products':pid,'method':'percent','direction':'increase','amount':'10'}).status_code==400
    with SessionLocal() as db:
        assert db.get(Case,created).travel_snapshot['rate']['amount']==200
        assert db.get(Case,created).travel_snapshot['room']=='single'
        assert db.get(Rate,rate_id).amount==220

def test_journey_role_boundaries(client):
    case,headers=new_case(client)
    for role in ['support','operations','content']:
        username='journey-'+role
        with SessionLocal.begin() as db: db.add(Staff(username=username,name=role,role=role,password_hash=passwords.hash('journey-test-password')))
        with TestClient(app,follow_redirects=False) as other:
            page=other.get('/admin/login'); assert other.post('/admin/login',data={'csrf':csrf(page),'username':username,'password':'journey-test-password'}).status_code==303
            assert other.get('/admin/requests').status_code==(403 if role=='content' else 200)
            assert other.get('/admin/passengers').status_code==(200 if role=='operations' else 403)
            assert post(other,f'/admin/cases/{case}/approve').status_code==403
            if role!='operations': assert post(other,f'/admin/cases/{case}/passengers/review',{'revision':'1','decision':'approved','note':'رد دسترسی'}).status_code==403


@pytest.mark.parametrize('kind,transport', [('tours','bus'),('hotels',''),('tickets','flight'),('tickets','train'),('tickets','bus')])
@pytest.mark.parametrize('scope', ['domestic','international'])
def test_service_scope_save_filter_and_case_snapshot(client,kind,transport,scope):
    form=catalog_form(kind,scope=scope,passport_notes='شرایط گذرنامه',entry_requirements='شرایط ورود',transport=transport)
    form['title']=form['external_id']
    response=post(client,f'/admin/catalog/{kind}/save',form)
    assert response.status_code==303
    with SessionLocal() as db:
        product=db.scalar(select(Catalog).where(Catalog.external_id==form['external_id']))
        pid=product.id
        assert product.details['scope']==scope
        assert ('entry_requirements' in product.details)==(scope=='international' and kind!='tours')
        if kind=='tickets':
            for mode,key in [('flight','origin_airport'),('train','origin_station'),('bus','origin_terminal')]:
                assert (key in product.details)==(mode==transport)
    page=client.get(f'/admin/catalog/{kind}?q={form["title"]}&scope={scope}'+(f'&transport={transport}' if kind=='tickets' else ''))
    assert f'?edit={pid}' in page.text
    opposite='international' if scope=='domestic' else 'domestic'
    assert f'?edit={pid}' not in client.get(f'/admin/catalog/{kind}?q={form["title"]}&scope={opposite}').text
    assert pid in {r['id'] for r in client.get(f'/internal/published/{kind}?scope={scope}').json()}
    assert pid not in {r['id'] for r in client.get(f'/internal/published/{kind}?scope={opposite}').json()}
    case,_=new_case(client)
    with SessionLocal() as db:
        customer=db.get(Case,case).customer_id; policy=db.scalar(select(Policy.id))
    proposal={'customer_id':customer,'policy_id':policy,'product_id':pid,'title':'پیشنهاد محدوده','total':'1000000','down_payment':'300000','guarantee_amount':'900000','fee':'0','first_due':'2030-01-01','terms':'شرایط','traveler_count':'1'}
    response=post(client,'/admin/cases',proposal)
    assert response.status_code==303
    created=response.headers['location'].split('?')[0].rsplit('/',1)[1]
    with SessionLocal.begin() as db:
        product=db.get(Catalog,pid); product.details={**product.details,'scope':opposite}
    with SessionLocal() as db:
        saved=db.get(Case,created)
        assert saved.passport_required==(scope=='international')
        assert saved.travel_snapshot['scope']==scope
    # Restore source so the other integration tests can export the full catalog.
    with SessionLocal.begin() as db:
        product=db.get(Catalog,pid); product.details={**product.details,'scope':scope}


@pytest.mark.parametrize('kind', ['tours','hotels','tickets'])
def test_unclassified_records_publication_policy_and_quote_guard(client,kind):
    from fastapi import HTTPException
    from .journey import travel_selection
    form=catalog_form(kind,scope='')
    if kind=='hotels': form.update(destination='',country='',province='')
    assert post(client,f'/admin/catalog/{kind}/save',form).status_code==(303 if kind=='hotels' else 400)
    if kind!='hotels':
        form['status']='draft'
        assert post(client,f'/admin/catalog/{kind}/save',form).status_code==303
    with SessionLocal() as db:
        product=db.scalar(select(Catalog).where(Catalog.external_id==form['external_id']))
        assert product.details['scope']==''
        with pytest.raises(HTTPException): travel_selection(db,{},product)
        assert f'?edit={product.id}' in client.get(f'/admin/catalog/{kind}?scope=unset').text


@pytest.mark.parametrize('kind,transport,missing', [('hotels','','city'),('hotels','','country'),('tours','bus','destination'),('tours','bus','duration'),('tickets','flight','origin_airport'),('tickets','train','origin_station'),('tickets','bus','origin_terminal'),('tickets','bus','origin_country')])
def test_only_relevant_publish_requirements_are_enforced(client,kind,transport,missing):
    form=catalog_form(kind,transport=transport)
    form[missing]=''
    assert post(client,f'/admin/catalog/{kind}/save',form).status_code==(303 if kind=='hotels' else 400)


def test_scope_and_transport_changes_remove_stale_fields_preserve_money_and_reject_wrong_carrier(client):
    form=catalog_form('tickets',transport='flight',scope='international',currency='USD',price='120',passport_notes='شرایط قدیمی',vehicle='A320')
    assert post(client,'/admin/catalog/tickets/save',form).status_code==303
    with SessionLocal.begin() as db:
        item=db.scalar(select(Catalog).where(Catalog.external_id==form['external_id']))
        form.update(id=item.id,version=item.version,transport='bus',scope='domestic')
        carrier=Catalog(kind='airlines',title='ایرلاین آزمون',details={'transport':'flight'}); db.add(carrier); db.flush(); carrier_id=carrier.id
    assert post(client,'/admin/catalog/tickets/save',{**form,'airline':carrier_id}).status_code==400
    assert post(client,'/admin/catalog/tickets/save',form).status_code==303
    with SessionLocal() as db:
        item=db.get(Catalog,form['id'])
        assert item.details['origin_terminal']=='پایانه تهران'
        assert not {'passport_notes','entry_requirements','origin_country','origin_airport','vehicle','class'} & item.details.keys()
        assert item.currency=='USD' and item.price==120
    assert post(client,'/admin/catalog/tickets/save',catalog_form('tickets',scope='domestic',time='25:00')).status_code==400
    assert post(client,'/admin/catalog/tickets/save',catalog_form('tickets',scope='domestic',origin_airport='bad-code')).status_code==400
    assert post(client,'/admin/catalog/tickets/save',catalog_form('tickets',scope='domestic',arrival_date='2030-01-10',arrival='11:00')).status_code==400
    assert post(client,'/admin/catalog/tickets/save',catalog_form('tickets',scope='domestic',arrival_date='2030-01-11',arrival='01:00')).status_code==303


def test_tour_hotel_scope_and_destination_consistency(client):
    hotel=catalog_form('hotels',scope='domestic')
    assert post(client,'/admin/catalog/hotels/save',hotel).status_code==303
    with SessionLocal() as db:
        h=db.scalar(select(Catalog).where(Catalog.external_id==hotel['external_id'])); hid=h.id; version=h.version
    tour=catalog_form('tours',scope='international',hotels=hid)
    assert post(client,'/admin/catalog/tours/save',tour).status_code==400
    tour=catalog_form('tours',scope='international',packages=json.dumps([{'title':'پکیج ناسازگار','hotels':hid}]))
    assert post(client,'/admin/catalog/tours/save',tour).status_code==400
    tour=catalog_form('tours',scope='domestic',transport='bus',packages=json.dumps([{'title':'پکیج داخلی','hotels':hid}]),departures=json.dumps([{'external_id':'B1','departure':'2030-01-01','flight_number':'STALE','service_number':'BUS-123'}]))
    assert post(client,'/admin/catalog/tours/save',tour).status_code==303
    with SessionLocal() as db:
        record=db.scalar(select(Catalog).where(Catalog.external_id==tour['external_id']))
        assert 'flight_number' not in record.details['departures'][0]
        assert record.details['departures'][0]['service_number']=='BUS-123'
    updated=catalog_form('hotels',scope='international',id=hid,version=version,external_id=hotel['external_id'])
    assert post(client,'/admin/catalog/hotels/save',updated).status_code==400
    mismatch=catalog_form('tours',scope='international'); mismatch['scope']='domestic'
    assert post(client,'/admin/catalog/tours/save',mismatch).status_code==400


def test_excel_scope_roundtrip_and_atomic_validation(client):
    from openpyxl import load_workbook
    from .models import ImportBatch
    identifier=uuid4().hex
    columns=['external_id','title','status','scope','transport','origin','destination_text','departure','time','origin_terminal','destination_terminal','origin_country','passport_notes']
    values=[identifier,'اتوبوس اکسل','published','domestic','bus','تهران','رشت','2030-01-01','11:00','غرب','رشت','ignored-inactive-country','ignored-passport']
    def apply(rows):
        result=post(client,'/admin/imports/preview',{'kind':'tickets'},excel(rows))
        assert result.status_code==303
        batch=result.headers['location'].split('batch=')[1]
        return post(client,f'/admin/imports/{batch}/apply'),batch
    result,_=apply([columns,values]); assert result.status_code==303
    exported=client.get('/admin/imports/export/tickets'); assert exported.status_code==200
    workbook=load_workbook(io.BytesIO(exported.content)); exported_rows=list(workbook['Data'].values)
    mapped=[dict(zip(exported_rows[0],r)) for r in exported_rows[1:]]
    row=next(r for r in mapped if r['external_id']==identifier)
    assert row['scope']=='domestic' and row['transport']=='bus' and row['origin_country'] is None
    result,_=apply([list(row),list(row.values())]); assert result.status_code==303
    changed=[*values]; changed[1]='عنوان نباید ذخیره شود'
    invalid=[*values]; invalid[0]=uuid4().hex; invalid[3]='international'
    result,batch=apply([columns,changed,invalid]); assert result.status_code==400
    with SessionLocal() as db:
        assert db.scalar(select(Catalog).where(Catalog.external_id==identifier)).title=='اتوبوس اکسل'
        assert db.scalar(select(Catalog).where(Catalog.external_id==invalid[0])) is None
        assert db.get(ImportBatch,batch).status=='preview'


def test_website_users_directory_and_unlinked_identity(client):
    from .models import WebsiteUser
    from datetime import datetime, timezone
    marker = 'directory-' + uuid4().hex
    identifier = str(uuid4())
    created = datetime(2025, 1, 2, 3, 4, tzinfo=timezone.utc)
    with SessionLocal.begin() as db:
        db.add(WebsiteUser(id=identifier, email=marker+'@example.test', name='محمد رضا آل احمد',
                          first_name='محمد رضا', last_name='آل احمد', phone='09'+str(int(uuid4().hex[:8],16)).zfill(9),
                          password_hash='DO_NOT_RENDER_PASSWORD', mfa_secret='DO_NOT_RENDER_MFA', created_at=created,
                          profile_data={'address':'تهران، خیابان آزمایش، پلاک ۲', 'postalCode':'1234567890', 'gender':'male', 'nationalId':'0012345679', 'birthDate':'1370/01/02'}))
        before = db.scalar(select(func.count()).select_from(Customer))
    listing = client.get('/admin/users', params={'q':marker})
    assert listing.status_code == 200 and identifier in listing.text
    assert 'محمد رضا' in listing.text and 'آل احمد' in listing.text
    assert 'ثبت نشده' in listing.text
    detail = client.get('/admin/users/'+identifier)
    assert detail.status_code == 200, detail.text
    assert '2025-01-02T03:04:00+00:00' in detail.text
    assert 'خیابان آزمایش' in detail.text and '0012345679' in detail.text
    assert 'data-summary="outstanding" data-value="0"' in detail.text
    assert 'DO_NOT_RENDER' not in detail.text + listing.text
    assert detail.headers['cache-control'] == 'no-store'
    assert 'تاریخ ثبت‌نام' in listing.text and '2025-01-02T03:04:00+00:00' in listing.text
    # Legacy login filters cannot silently filter the registered-accounts view.
    assert identifier in client.get('/admin/users', params={'q':marker,'activity':'recorded'}).text
    assert identifier not in client.get('/admin/users', params={'q':marker,'registered':'30d'}).text
    assert identifier not in client.get('/admin/users', params={'q':'%'+marker}).text
    assert client.get('/admin/users/not-a-uuid').status_code == 404
    assert client.get('/admin/users/'+str(uuid4())).status_code == 404
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(Customer)) == before
        assert db.get(WebsiteUser,identifier).password_hash == 'DO_NOT_RENDER_PASSWORD'


def test_website_users_pagination_and_permissions(client):
    from .models import WebsiteUser
    marker = 'pagination-'+uuid4().hex
    with SessionLocal.begin() as db:
        for i in range(32):
            db.add(WebsiteUser(id=str(uuid4()),name='کاربر قدیمی',email=f'{marker}-{i}@example.test',password_hash='secret'))
    first = client.get('/admin/users', params={'q':marker,'registered':'30d'}).text
    second = client.get('/admin/users', params={'q':marker,'registered':'30d','page':2}).text
    assert first.count('aria-label="مشاهدهٔ حساب ') == 30
    assert second.count('aria-label="مشاهدهٔ حساب ') == 2
    assert 'registered=30d&amp;page=2' in first
    assert 'تفکیک نشده' in second
    assert client.get('/admin/users', params={'q':marker,'page':'bad'}).status_code == 200
    with TestClient(app,follow_redirects=False) as other:
        assert other.get('/admin/users').status_code == 303
        assert other.get('/admin/users/'+str(uuid4())).status_code == 303
        username = 'content-'+uuid4().hex[:10]
        with SessionLocal.begin() as db:
            db.add(Staff(username=username,name='نویسنده',role='content',password_hash=passwords.hash('test-content-only')))
        login = other.get('/admin/login')
        assert other.post('/admin/login',data={'csrf':csrf(login),'username':username,'password':'test-content-only'}).status_code == 303
        assert other.get('/admin/users').status_code == 403
        assert other.get('/admin/users/'+str(uuid4())).status_code == 403
        assert 'href="/admin/users"' not in other.get('/admin').text


def test_website_user_finances_match_customer_portal(client):
    from datetime import date, timedelta
    from .models import WebsiteUser, Refund, now
    identifier = str(uuid4())
    with SessionLocal.begin() as db:
        db.add(WebsiteUser(id=identifier,name='کاربر مالی',email=identifier+'@example.test',password_hash='secret',last_login_at=now()))
        customer = Customer(name='کاربر مالی',phone=uuid4().hex[:15],external_user_id=identifier)
        db.add(customer); db.flush()
        active = Case(code=uuid4().hex, customer_id=customer.id,title='خرید قطعی ویژه',total=1000,down_payment=200,fee=0,months=2,guarantee_amount=800,terms='شرایط آزمون',first_due=date.today(),state='active',contract_accepted_at=now())
        cancelled = Case(code=uuid4().hex,customer_id=customer.id,title='سفر لغوشده',total=1000,down_payment=200,fee=0,months=2,guarantee_amount=800,terms='شرایط آزمون',first_due=date.today(),state='cancelled')
        db.add_all([active,cancelled]); db.flush()
        db.add_all([Installment(case_id=active.id,number=1,due=date.today()-timedelta(days=3),amount=400,paid=100),
                    Installment(case_id=active.id,number=2,due=date.today()+timedelta(days=3),amount=400,paid=0),
                    Installment(case_id=cancelled.id,number=1,due=date.today()-timedelta(days=3),amount=800,paid=0)])
        for case, kind, amount, state in [(active,'deposit',200,'approved'),(active,'installment',100,'approved'),(active,'installment',250,'pending'),(active,'installment',50,'rejected'),(cancelled,'deposit',200,'approved')]:
            db.add(Payment(case_id=case.id,kind=kind,amount=amount,status=state,reference=uuid4().hex))
        db.add(Refund(case_id=cancelled.id,amount=150,status='paid',reason='لغو سفر',reference=uuid4().hex))
        db.add(Refund(case_id=cancelled.id,amount=50,status='approved',reason='باقی استرداد'))
    headers={'authorization':'Bearer '+os.environ['ADMIN_BRIDGE_SECRET'],'x-customer-id':identifier}
    portal = client.get('/internal/customer/cases',headers=headers).json()
    assert portal['summary'] == dict(purchases=1,cases=2,outstanding=700,overdue=300,paid=500,pending_payments=250,refunded=150,pending_refunds=50,next_due=(date.today()+timedelta(days=3)).isoformat(),demo_cases=0)
    detail = client.get('/admin/users/'+identifier)
    assert detail.status_code == 200, detail.text
    for key in ['purchases','outstanding','overdue','paid']:
        assert f'data-summary="{key}" data-value="{portal["summary"][key]}"' in detail.text
    assert 'خرید قطعی ویژه' in detail.text and 'سوابق استرداد' in detail.text
    unrelated = str(uuid4())
    with SessionLocal.begin() as db:
        db.add(WebsiteUser(id=unrelated,name='دیگری',email=unrelated+'@example.test',password_hash='secret'))
    assert 'خرید قطعی ویژه' not in client.get('/admin/users/'+unrelated).text


def test_legacy_profile_import_is_non_destructive(client, tmp_path, monkeypatch):
    import hashlib
    from .models import WebsiteUser
    from .profile_import import import_profiles
    identifier = str(uuid4())
    profile = dict(address='تهران خیابان آزمایش',postalCode='1234567890',birthDate='1370/01/02',gender='other',nationalId='0012345679')
    path = tmp_path/(hashlib.sha256(identifier.encode()).hexdigest()+'.json')
    path.write_text(json.dumps(dict(version=1,profile=profile)),encoding='utf-8')
    monkeypatch.setenv('WEBSITE_PROFILE_DIR',str(tmp_path))
    with SessionLocal.begin() as db:
        db.add(WebsiteUser(id=identifier,name='قدیمی',email=identifier+'@example.test',password_hash='preserved'))
    with SessionLocal.begin() as db:
        assert import_profiles(db) == 1
    with SessionLocal.begin() as db:
        user = db.get(WebsiteUser,identifier)
        assert user.profile_data == {**profile,'gender':''}
        assert user.password_hash == 'preserved' and user.last_login_at is None
        user.profile_data = {**profile,'address':'آدرس تازه'}
    with SessionLocal.begin() as db:
        assert import_profiles(db) == 0
        assert db.get(WebsiteUser,identifier).profile_data['address'] == 'آدرس تازه'
    assert path.exists()


def test_website_metadata_migration_preserves_existing_identity(client, tmp_path, monkeypatch):
    from sqlalchemy import create_engine, text
    from alembic import command
    import importlib
    database = importlib.import_module('services.admin.db')
    from .initialize import migration_config
    isolated = create_engine('sqlite:///'+str(tmp_path/'migration-only.db'))
    try:
        with monkeypatch.context() as patch:
            patch.setattr(database,'engine',isolated)
            command.upgrade(migration_config(),'20261007_fields')
            identifier = uuid4().hex
            with isolated.begin() as connection:
                connection.execute(text("INSERT INTO users (id,email,name,password_hash,session_version,mfa_enabled,created_at) VALUES (:id,'migration@example.test','نام قدیمی','preserved-hash',7,0,'2025-01-02 03:04:00')"),{'id':identifier})
            command.upgrade(migration_config(),'20261008_users')
            command.upgrade(migration_config(),'20261008_users')
            with isolated.connect() as connection:
                row=connection.execute(text('SELECT * FROM users WHERE id=:id'),{'id':identifier}).mappings().one()
                assert row['password_hash']=='preserved-hash' and row['session_version']==7
                assert row['name']=='نام قدیمی' and row['created_at']=='2025-01-02 03:04:00'
                assert row['first_name'] is None and row['last_name'] is None and row['last_login_at'] is None and row['profile_data'] is None
    finally:
        isolated.dispose()


def test_legacy_names_migration_preserves_compounds_and_recovers_two_input_boundary(client, tmp_path, monkeypatch):
    from sqlalchemy import create_engine, text
    from alembic import command
    import importlib
    from .initialize import migration_config
    database = importlib.import_module('services.admin.db')
    isolated = create_engine('sqlite:///'+str(tmp_path/'names-only.db'))
    try:
        with monkeypatch.context() as patch:
            patch.setattr(database,'engine',isolated)
            command.upgrade(migration_config(),'20261008_users')
            examples = [('ehsan darestani', None, None), ('محمد رضا آل احمد',None,None),
                        ('محمد رضا آل احمد','محمد رضا','آل احمد'), ('نام ناقص', 'نام', None), ('تک‌نام',None,None)]
            identifiers = [uuid4().hex for _ in examples]
            with isolated.begin() as connection:
                for identifier,(name,first,last) in zip(identifiers,examples):
                    connection.execute(text("INSERT INTO users (id,email,name,first_name,last_name,password_hash,session_version,mfa_enabled,created_at) VALUES (:id,:email,:name,:first,:last,'preserved-hash',7,0,'2025-01-02 03:04:00')"),dict(id=identifier,email=identifier+'@example.test',name=name,first=first,last=last))
            command.upgrade(migration_config(),'head')
            command.upgrade(migration_config(),'head')
            with isolated.connect() as connection:
                for i,identifier in enumerate(identifiers):
                    row=connection.execute(text('SELECT * FROM users WHERE id=:id'),{'id':identifier}).mappings().one()
                    assert row['name']==examples[i][0] and row['password_hash']=='preserved-hash' and row['session_version']==7
                    assert row['created_at']=='2025-01-02 03:04:00'
                    expected=('ehsan','darestani') if i==0 else examples[i][1:]
                    assert (row['first_name'],row['last_name'])==expected
    finally:
        isolated.dispose()

def test_login_time_filters_and_partial_results(client, monkeypatch):
    from datetime import datetime, timedelta, timezone
    from .models import WebsiteUser, WebsiteLoginEvent
    from . import website_users
    from .login_history import login_cutoff
    at = datetime.now(timezone.utc).replace(hour=12, minute=0, second=0, microsecond=0)
    class FrozenDateTime(datetime):
        @classmethod
        def now(cls, tz=None): return at
    monkeypatch.setattr(website_users, 'datetime', FrozenDateTime)
    midnight = login_cutoff('today', at)
    assert midnight.hour == 20 and midnight.minute == 30  # Tehran 00:00, previous UTC day.
    marker = 'time-filter-' + uuid4().hex
    times = {'midnight':midnight, 'today':at, 'before_midnight':midnight-timedelta(microseconds=1),
             '48':at-timedelta(hours=48), 'before48':at-timedelta(hours=48,microseconds=1),
             '7':at-timedelta(days=7), 'expired':at-timedelta(days=7,microseconds=1), 'unknown':None}
    identifiers = {key:str(uuid4()) for key in times}
    with SessionLocal.begin() as db:
        for key, moment in times.items():
            db.add(WebsiteUser(id=identifiers[key],email=f'{marker}-{key}@example.test',name='<script>user</script>',password_hash='NEVER_SHOW_HASH',last_login_at=moment))
        db.flush()
        for key, moment in times.items():
            if moment: db.add(WebsiteLoginEvent(user_id=identifiers[key],occurred_at=moment))
        db.add(WebsiteLoginEvent(user_id=identifiers['today'],occurred_at=at-timedelta(minutes=1)))
    def listing(**params):
        return client.get('/admin/users',params={'q':marker,**params},headers={'X-Users-Fragment':'1'})
    default = listing()
    assert default.status_code == 200 and default.headers['x-users-fragment'] == '1'
    assert default.headers['cache-control'] == 'no-store' and default.headers['vary'] == 'X-Users-Fragment'
    assert '<html' not in default.text and '<header' not in default.text
    assert '<script>user</script>' not in default.text and '&lt;script&gt;user&lt;/script&gt;' in default.text
    assert 'NEVER_SHOW_HASH' not in default.text
    assert default.text.count('aria-label="مشاهدهٔ حساب ') == 8
    expected = {'today':{'midnight','today'}, '48h':{'midnight','today','before_midnight','48'},
                '7d':{'midnight','today','before_midnight','48','before48','7'}}
    for window, included in expected.items():
        html = listing(view='history',activity=window).text
        assert {key for key,identifier in identifiers.items() if '/admin/users/'+identifier in html} == included
    history = listing(view='history',activity='today')
    assert history.text.count('aria-label="مشاهدهٔ حساب ') == 3
    assert listing(view='history').text.count('aria-label="مشاهدهٔ حساب ') == 7
    assert identifiers['expired'] not in listing(view='history').text
    assert 'زمان ورود موفق' in history.text
    assert 'آخرین ورود موفق' in client.get('/admin/users/'+identifiers['expired']).text
    with TestClient(app,follow_redirects=False) as anonymous:
        assert anonymous.get('/admin/users?view=history',headers={'X-Users-Fragment':'1'}).status_code == 303


def test_registration_windows_use_creation_time_and_include_exact_boundaries(client, monkeypatch):
    from datetime import datetime, timedelta, timezone
    from .models import WebsiteUser
    from . import website_users
    at = datetime(2026, 10, 8, 12, tzinfo=timezone.utc)
    class FrozenDateTime(datetime):
        @classmethod
        def now(cls, tz=None): return at
    monkeypatch.setattr(website_users, 'datetime', FrozenDateTime)
    marker = 'registration-' + uuid4().hex
    ages = {'now':timedelta(), 'future':-timedelta(microseconds=1), 'old':timedelta(days=90)}
    windows = {'24h':timedelta(hours=24), '48h':timedelta(hours=48),
               '7d':timedelta(days=7), '30d':timedelta(days=30)}
    for period, age in windows.items():
        ages[period] = age
        ages[period+'-before'] = age+timedelta(microseconds=1)
    identifiers = {key:str(uuid4()) for key in ages}
    with SessionLocal.begin() as db:
        for key, age in ages.items():
            db.add(WebsiteUser(id=identifiers[key],name='Registration Person',email=f'{marker}-{key}@example.test',
                              password_hash='test-only',created_at=at-age,last_login_at=None if key=='now' else at))
    def listing(**params):
        return client.get('/admin/users',params={'q':marker,**params})
    for period, age in windows.items():
        response = listing(registered=period)
        assert response.status_code == 200
        included = {key for key, identifier in identifiers.items() if '/admin/users/'+identifier in response.text}
        assert included == {key for key, elapsed in ages.items() if timedelta() <= elapsed <= age}
        assert f'data-period="{period}"' in response.text
        assert 'name="registered"' in response.text and 'تاریخ ثبت‌نام' in response.text and 'آخرین ورود' in response.text
    for params in [{}, {'registered':'invalid'}, {'registered':'today'}, {'activity':'48h'}]:
        html = listing(**params).text
        assert all('/admin/users/'+identifier in html for identifier in identifiers.values())
        assert 'data-period=""' in html
    # A registration range is ignored when requesting login history, and vice versa.
    history = listing(view='history',registered='30d')
    assert 'name="activity"' in history.text and 'data-period=""' in history.text
    assert all('/admin/users/'+identifier not in history.text for identifier in identifiers.values())


def test_login_history_cleanup_keeps_account_and_exact_seven_day_boundary(client):
    from datetime import datetime, timedelta, timezone
    from .models import WebsiteUser, WebsiteLoginEvent
    from .login_history import prune_login_events
    at = datetime.now(timezone.utc)
    boundary = at-timedelta(days=7)
    identifier = str(uuid4())
    old_id, boundary_id, recent_id = (str(uuid4()) for _ in range(3))
    with SessionLocal.begin() as db:
        account = WebsiteUser(id=identifier,name='Retention Person',email=identifier+'@example.test',password_hash='preserved',last_login_at=boundary-timedelta(seconds=1))
        db.add(account); db.flush()
        db.add_all([WebsiteLoginEvent(id=old_id,user_id=identifier,occurred_at=boundary-timedelta(microseconds=1)),
                    WebsiteLoginEvent(id=boundary_id,user_id=identifier,occurred_at=boundary),
                    WebsiteLoginEvent(id=recent_id,user_id=identifier,occurred_at=at)])
        db.flush()
        prune_login_events(db,at)
        assert db.get(WebsiteLoginEvent,old_id) is None
        assert db.get(WebsiteLoginEvent,boundary_id) is not None
        assert db.get(WebsiteLoginEvent,recent_id) is not None
        db.refresh(account)
        assert account.last_login_at.replace(tzinfo=timezone.utc) == boundary-timedelta(seconds=1)
        assert account.password_hash == 'preserved'
        assert prune_login_events(db,at) == 0


# Travel-editor previews use disposable fixtures and must never write a catalog row.
def test_editor_sections_preserve_fields_and_metadata_privacy(client):
    from .catalog_editor import EDITOR_KINDS, editor_sections, editor_relations
    for kind in EDITOR_KINDS:
        fields = CATALOG[kind]["fields"] + [dict(key="custom_new", label="افزوده", type="text")]
        parts = editor_sections(kind, fields)
        keys = [f["key"] for part in parts for f in part["fields"]]
        assert len(keys) == len(set(keys)) == len(fields)
        assert set(keys) == {f["key"] for f in fields}
        assert next(p for p in parts if p["key"] == "extra")["fields"][-1]["key"] == "custom_new"
        assert client.get("/admin/catalog/"+kind).status_code == 200
    assert editor_sections("visas", CATALOG["visas"]["fields"]) == []
    flight_page = client.get("/admin/catalog/tickets").text
    assert "تومان؛ تور داخلی" not in flight_page and "جمع کل پیشنهاد ۱۲ماهه" not in flight_page
    assert "جمع کل پیشنهاد" in flight_page
    row = Catalog(id="metadata-only",kind="airlines",title="شرکت",status="published",
                  details={"image":"logo-id","transport":"flight","internal_note":"PRIVATE","price_source":"PRIVATE"})
    assert editor_relations([row])[row.id] == dict(title="شرکت",status="published",kind="airlines",image="logo-id",transport="flight")
    for path in ["/admin/users", "/admin/installments", "/admin/catalog/visas"]:
        assert "catalog-editor.js" not in client.get(path).text


def test_editor_preview_is_authorized_and_read_only(client):
    import runpy
    from copy import deepcopy
    from .models import Activity
    from . import train_rules, bus_rules
    root = Path(__file__).resolve().parents[2]
    with SessionLocal.begin() as db:
        rail = runpy.run_path(str(root/"tests/trains/fixtures.py"))["seed"](db, prefix="editor-rail-")
        bus = runpy.run_path(str(root/"tests/buses/fixtures.py"))["seed"](db)
        original_rail = deepcopy(rail["out"].details)
        original_bus = deepcopy(bus["bus-foreign"].details)
        expected_rail = train_rules.public_offer(db, rail["out"])["adult_quote"]
        expected_bus = bus_rules.public_offer(bus["bus-foreign"], bus)["installment_quotes"]["6"]
    def snapshot():
        with SessionLocal() as db:
            return (db.scalar(select(func.count()).select_from(Catalog)), db.scalar(select(func.count()).select_from(Activity)),
                    db.get(Catalog,"editor-rail-out").version, deepcopy(db.get(Catalog,"editor-rail-out").details),
                    db.get(Catalog,"bus-foreign").version, deepcopy(db.get(Catalog,"bus-foreign").details))
    def form(details):
        return {k:json.dumps(v) if isinstance(v,list) else "on" if v is True else "" if v is False or v is None else str(v) for k,v in details.items()}
    before = snapshot()
    for kind, values, expected in [("trains",form(original_rail),expected_rail),("buses",form(original_bus),expected_bus)]:
        response = post(client, "/admin/editor/preview/"+kind, values)
        assert response.status_code == 200 and response.headers["cache-control"] == "no-store"
        assert response.json()["quote"] == expected
        assert "PRIVATE" not in response.text and "fixture only" not in response.text
    changed = post(client, "/admin/editor/preview/trains", {**form(original_rail),"adult_fare":"3000000"}).json()
    assert changed["quote"]["total"] == 3756000
    for kind, values in [("trains",{"extras":"{bad-json"}),("trains",{"adult_fare":"NaN"}),
                         ("trains",{"extras":'[1]'}),("buses",{**form(original_bus),"preview_months":"120"}),
                         ("buses",{**form(original_bus),"scope":"domestic"})]:
        result = post(client, "/admin/editor/preview/"+kind, values).json()
        assert result["ready"] is False and result["quote"] is None
    assert snapshot() == before
    assert client.post("/admin/editor/preview/trains",data=form(original_rail)).status_code == 403
    assert post(client,"/admin/editor/preview/unknown").status_code == 404
    with TestClient(app,follow_redirects=False) as anonymous:
        assert anonymous.post("/admin/editor/preview/trains").headers["location"] == "/admin/login"
    token = csrf(client.get("/admin"))
    with SessionLocal.begin() as db:
        owner = db.scalar(select(Staff).where(Staff.username=="testowner")); owner.role = "finance"
    try:
        assert client.post("/admin/editor/preview/trains",data={"csrf":token}).status_code == 403
    finally:
        with SessionLocal.begin() as db:
            db.scalar(select(Staff).where(Staff.username=="testowner")).role = "owner"


def configurable_tour_fixture(scope="domestic"):
    """Explicit complete-stay prices; never derive a tour from general hotel rates."""
    from copy import deepcopy
    prefix = "tour-config-" + uuid4().hex[:8]
    details = dict(scope=scope, transport="mixed", origin="تهران", destination=prefix+"-city", duration=5, nights=4,
        country=prefix+"-country" if scope == "international" else "", price_mode="configurable", default_months=12,
        deposit_percent=30, monthly_interest_percent=6, service_amount=100, visa_mode="separate" if scope == "international" else "not_required",
        visa_amount=50 if scope == "international" else 0, price_basis="هر نفر در اتاق دوتخته", price_source="PRIVATE-SUPPLIER-REFERENCE",
        price_valid_until="2030-12-31", internal_note="PRIVATE-OPERATIONS-NOTE", hotels=[prefix+"-hotel"],
        departures=[dict(external_id="D1", departure="2030-03-01", return_date="2030-03-05", capacity=5, availability="available"),
                    dict(external_id="D2", departure="2030-04-01", return_date="2030-04-05", capacity=5, availability="available")],
        transport_options=[dict(external_id="T1", departure_id="D1", transport="flight", title="پرواز رفت‌وبرگشت", carrier_id=prefix+"-flight", amount=1000, capacity=4, availability="available", outbound_time="08:00", return_time="19:00"),
                           dict(external_id="T2", departure_id="D1", transport="bus", title="اتوبوس رفت‌وبرگشت", carrier_id=prefix+"-bus", amount=600, capacity=5, availability="available"),
                           dict(external_id="T3", departure_id="D2", transport="train", title="قطار رفت‌وبرگشت", carrier_id=prefix+"-train", amount=800, capacity=5, availability="available")],
        hotel_options=[dict(external_id="H1", departure_id="D1", transport_id="", hotel_id=prefix+"-hotel", room="دوتخته", board="BB", nights=4, amount=2000, capacity=3, availability="available"),
                       dict(external_id="H2", departure_id="D1", transport_id="T1", hotel_id=prefix+"-hotel", room="سوئیت ویژه پرواز", board="HB", nights=4, amount=3000, capacity=2, availability="available"),
                       dict(external_id="H3", departure_id="D2", transport_id="", hotel_id=prefix+"-hotel", room="دوتخته", board="BB", nights=4, amount=2500, capacity=5, availability="available")])
    with SessionLocal.begin() as db:
        priority=(db.scalar(select(func.max(Catalog.sort_order)).where(Catalog.kind=="countries")) or 0)+1
        db.add(Catalog(id=prefix+"-country", kind="countries", title="کشور آزمون", status="published", sort_order=priority, details={"flag":"TR" if scope == "international" else "IR"}))
        db.add(Catalog(id=prefix+"-city", kind="destinations", title="شهر آزمون", status="published", details={"country":prefix+"-country"}))
        db.add(Catalog(id=prefix+"-hotel", kind="hotels", title="هتل انتخابی آزمون", status="published", details=dict(scope=scope, destination=prefix+"-city", city="شهر آزمون", address="نشانی", stars=4)))
        for transport in ("flight", "train", "bus"):
            db.add(Catalog(id=prefix+"-"+transport, kind="airlines", title="شرکت "+transport, status="published", details={"transport":transport}))
        db.add(Catalog(id=prefix, kind="tours", title="تور انتخابی آزمون", status="published", currency="EUR" if scope == "international" else "IRT", details=deepcopy(details)))
    return prefix, details


@pytest.mark.parametrize("scope", ["domestic", "international"])
def test_configurable_tour_quotes_all_periods_and_component_prices(client, scope):
    identifier, _ = configurable_tour_fixture(scope)
    base = "/api/public/tours/"+identifier
    response = client.get(base+"/configuration")
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "no-store"
    config = response.json()
    assert config["default_months"] == 12 and config["months"] == [3,4,6,9,12]
    assert len(config["departures"]) == 2 and len(config["transports"]) == 3 and len(config["hotels"]) == 3
    assert "PRIVATE" not in response.text
    cash = 3150 if scope == "international" else 3100
    from .flight_pricing import flight_plans
    plans = flight_plans(dict(cash_price=cash, deposit_percent=30, monthly_interest_percent=6))
    for plan in plans:
        result = client.get(base+"/quote", params=dict(departure="D1", transport="T1", hotel="H1", months=plan["months"], travelers=2))
        assert result.status_code == 200, result.text
        quote = result.json()
        assert quote["breakdown"] == dict(hotel=2000, transport=1000, services=100, visa=50 if scope == "international" else 0, cash_price=cash)
        assert quote["per_person"] == dict(cash_price=cash, **{key:plan[key] for key in ("price", "down_payment", "monthly_installment")})
        assert quote["total"] == {key:value*2 for key,value in quote["per_person"].items()}
        assert quote["availability"] == "available" and re.fullmatch(r"[a-f0-9]{64}", quote["fingerprint"])
    listing = next(row for row in client.get("/internal/catalog/tours").json()["items"] if row["id"] == identifier)
    assert listing["details"]["starting_plan"]["cash_price"] == cash-400
    assert listing["price"] == listing["details"]["starting_plan"]["price"]


def test_configurable_tour_publication_and_live_quote_expire_each_departure_variant(client, monkeypatch):
    from datetime import datetime
    from importlib import import_module
    from . import tour_rules

    identifier, _ = configurable_tour_fixture()
    base = f"/api/public/tours/{identifier}"
    app_module = import_module("services.admin.app")
    clock = datetime.fromisoformat("2030-03-01T04:29:59+00:00")
    monkeypatch.setattr(app_module, "now", lambda: clock)
    monkeypatch.setattr(tour_rules, "now", lambda: clock)
    initial = dict(departure="D1", transport="T1", hotel="H1")
    quote = client.get(base + "/quote", params=initial)
    configuration = client.get(base + "/configuration")
    assert quote.status_code == 200 and configuration.status_code == 200
    quote_etag = {"If-None-Match": quote.headers["etag"]}
    configuration_etag = {"If-None-Match": configuration.headers["etag"]}
    assert client.get(base + "/quote", params=initial, headers=quote_etag).status_code == 304
    assert client.get(base + "/configuration", headers=configuration_etag).status_code == 304

    clock = datetime.fromisoformat("2030-03-01T04:30:00+00:00")
    assert client.get(base + "/quote", params=initial, headers=quote_etag).status_code == 409
    assert client.get(base + "/configuration", headers=configuration_etag).status_code == 200
    assert client.get(base + "/quote", params={**initial, "transport": "T2"}).status_code == 200
    public_url = f"/internal/catalog/tours?record_id={identifier}"
    item, = client.get(public_url).json()["items"]
    assert [value["external_id"] for value in item["details"]["departures"]] == ["D1", "D2"]
    assert [value["external_id"] for value in item["details"]["transport_options"]] == ["T2", "T3"]
    assert [value["external_id"] for value in item["details"]["hotel_options"]] == ["H1", "H3"]

    clock = datetime.fromisoformat("2030-04-01T20:30:00+00:00")
    assert client.get(public_url).json()["items"] == []
    assert client.get(base + "/configuration").json()["departures"] == []
    with SessionLocal() as db:
        record = db.get(Catalog, identifier)
        assert record.status == "published" and len(record.details["departures"]) == 2


@pytest.mark.parametrize("selection", [dict(departure="D1", transport="T3", hotel="H1"), dict(departure="D1", transport="T2", hotel="H2"),
    dict(departure="D1", transport="T1", hotel="H3"), dict(departure="D1", transport="T1", hotel="H1", travelers=4),
    dict(departure="D1", transport="T1", hotel="H1", months=5), dict(departure="D1", transport="T1", hotel="H1", travelers=0)])
def test_configurable_tour_rejects_mismatched_choices_and_capacity(client, selection):
    identifier, _ = configurable_tour_fixture()
    assert client.get(f"/api/public/tours/{identifier}/quote", params=selection).status_code in {400,409}


@pytest.mark.parametrize("change", ["expired", "deadline", "sold-out", "visa", "currency", "hotel", "carrier", "overflow", "fractional", "time"])
def test_configurable_tour_fails_closed_on_changed_inventory(client, change):
    from copy import deepcopy
    identifier, _ = configurable_tour_fixture("international")
    with SessionLocal.begin() as db:
        tour = db.get(Catalog, identifier)
        details = deepcopy(tour.details)
        if change == "expired": details["price_valid_until"] = "2020-01-01"
        elif change == "deadline": details["departures"][0]["booking_deadline"] = "2020-01-01"
        elif change == "sold-out": details["transport_options"][0]["availability"] = "sold_out"
        elif change == "visa": details.update(visa_mode="inquiry", visa_amount=0)
        elif change == "currency": tour.currency = "IRT"
        elif change == "hotel": db.get(Catalog, identifier+"-hotel").status = "archived"
        elif change == "carrier": db.get(Catalog, identifier+"-flight").details = {"transport":"bus"}
        elif change == "overflow": details["hotel_options"][0]["amount"] = 9_000_000_000_000
        elif change == "fractional": details["hotel_options"][0]["amount"] = 0.5
        elif change == "time": details["transport_options"][0]["return_time"] = "25:30"
        tour.details = details
    response = client.get(f"/api/public/tours/{identifier}/quote", params=dict(departure="D1", transport="T1", hotel="H1"))
    assert response.status_code in {400,409,410}, response.text


def test_configurable_tour_admin_roundtrip_validation_and_snapshot(client):
    from copy import deepcopy
    from .models import TravelRequest
    identifier, details = configurable_tour_fixture()
    form = {key:json.dumps(value) if isinstance(value, list) and key != "hotels" else str(value) if not isinstance(value, list) else value for key,value in details.items()}
    form.update(id=identifier, version="1", title="تور انتخابی ویرایش‌شده", currency="IRT", status="published", price="0", default_months="12")
    result = post(client, "/admin/catalog/tours/save", form)
    assert result.status_code == 303, result.text
    with SessionLocal() as db:
        tour = db.get(Catalog, identifier)
        assert tour.details["default_months"] == "12" and tour.details["transport_options"][0]["amount"] == 1000
        version = tour.version
    malformed = deepcopy(details["hotel_options"])
    malformed[0]["departure_id"] = "unknown"
    assert post(client, "/admin/catalog/tours/save", {**form, "version":str(version), "hotel_options":json.dumps(malformed)}).status_code == 400
    assert "data-row-options" in client.get("/admin/catalog/tours?edit="+identifier).text
    preview = post(client, "/admin/editor/preview/tours", form)
    assert preview.status_code == 200 and preview.json()["quote"]["months"] == 12, preview.text
    assert "PRIVATE" not in preview.text
    with SessionLocal() as db:
        assert db.get(Catalog, identifier).version == version
    headers = portal_account()
    params = dict(departure="D1", transport="T1", hotel="H1", months=9, travelers=2)
    quoted = client.get(f"/api/public/tours/{identifier}/quote", params=params).json()
    payload = dict(tour_id=identifier, departure_id="D1", transport_id="T1", hotel_option_id="H1", installment_months=9, travelers=2,
        accepted_fingerprint=quoted["fingerprint"], submission_key=str(uuid4()))
    assert client.post("/internal/customer/tour-requests", json=payload).status_code == 401
    stale = {**payload, "accepted_fingerprint":"0"*64}
    assert client.post("/internal/customer/tour-requests", headers=headers, json=stale).status_code == 409
    created = client.post("/internal/customer/tour-requests", headers=headers, json=payload)
    assert created.status_code == 200, created.text
    assert client.post("/internal/customer/tour-requests", headers=headers, json=payload).json() == created.json()
    assert client.post("/internal/customer/tour-requests", headers=headers, json={**payload, "travelers":1}).status_code == 409
    request_id = created.json()["id"]
    with SessionLocal.begin() as db:
        record = db.get(TravelRequest, request_id)
        assert record.service == "tour" and record.tour_details["total"] == quoted["total"]
        hotel = db.get(Catalog, identifier+"-hotel")
        hotel.title = "هتل با نام جدید"
    assert client.post("/internal/customer/tour-requests", headers=headers, json={**payload, "submission_key":str(uuid4())}).status_code == 409
    page = client.get("/admin/requests/"+request_id)
    assert page.status_code == 200 and "هتل انتخابی آزمون" in page.text and "نسخه ثابت قیمت" in page.text
    assert "PRIVATE-SUPPLIER" not in page.text
    with SessionLocal.begin() as db:
        record = db.get(TravelRequest, request_id)
        customer_id = record.customer_id
        policy = Policy(name="طرح انتخابی آزمون تور", months=9, terms="شرایط آزمون")
        db.add(policy); db.flush(); policy_id = policy.id
    case_form = dict(request_id=request_id, customer_id=customer_id, policy_id=policy_id, product_id=identifier,
        title="پیشنهاد کارشناس تور", total="2000", down_payment="600", guarantee_amount="1400", fee="0",
        first_due="2030-05-01", terms="شرایط نهایی پیشنهاد", traveler_count="1")
    assert post(client, "/admin/cases", case_form).status_code == 400
    converted = post(client, "/admin/cases", {**case_form, "traveler_count":"2"})
    assert converted.status_code == 303, converted.text
    with SessionLocal() as db:
        case = db.get(Case, db.get(TravelRequest, request_id).case_id)
        assert case.months == 9 and case.travel_snapshot["tour"]["hotel"]["title"] == "هتل انتخابی آزمون"
        assert case.travel_snapshot["tour"]["total"] == quoted["total"]


class TestPaymentProvider:
    """Only a dependency-injected test double; never imported by application code."""
    __test__ = False
    name = "test-provider"
    available = True

    def __init__(self):
        self.orders = {}
        self.amount_delta = 0
        self.currency = "IRT"
        self.is_paid = True

    async def create(self, *, merchant_order_id, amount, currency):
        from .gateway import PaymentSession
        self.orders[merchant_order_id] = amount
        return PaymentSession("authority-"+merchant_order_id, "https://payments.example.test/pay/"+merchant_order_id)

    def allows_redirect(self, url):
        return url.startswith("https://payments.example.test/pay/")

    async def verify(self, *, merchant_order_id, authority):
        from .gateway import Verification
        return Verification(self.is_paid, merchant_order_id, authority,
                            self.orders[merchant_order_id]+self.amount_delta, self.currency, "ref-"+merchant_order_id)


def checkout_case_fixture(client, months=3):
    from datetime import timedelta
    from .models import now
    case_id, headers = new_case(client)
    with SessionLocal.begin() as db:
        case = db.get(Case, case_id)
        case.months = months
        case.checkout_snapshot = {"version":1, "source_request_id":"fixture-request", "accepted_at":(now()-timedelta(days=50)).isoformat(),
            "first_due_rule":"one_calendar_month_after_guarantee_approval", "terms":case.terms, "quote":{"total":case.total+case.fee,"months":months}}
    return case_id, headers


def verify_test_gateway(client, case_id, headers, monkeypatch, provider=None):
    import asyncio
    from . import gateway
    from .models import GatewayAttempt
    provider = provider or TestPaymentProvider()
    monkeypatch.setattr(gateway, "get_provider", lambda:provider)
    started = customer_post(client,case_id,headers,"gateway",{"submission_key":uuid4().hex})
    assert started.status_code == 200, started.text
    attempt_id = started.json()["attempt_id"]
    with SessionLocal.begin() as db:
        authority = db.get(GatewayAttempt, attempt_id).authority
        result = asyncio.run(gateway.verify_attempt(db, attempt_id, authority))
    return provider, attempt_id, result


def test_demo_deposit_disabled_by_default_and_server_gated(client, monkeypatch):
    monkeypatch.delenv("ADMIN_DEMO_PAYMENTS", raising=False)
    case_id, headers = checkout_case_fixture(client)
    assert customer_post(client, case_id, headers, "demo-deposit", {"demo_accepted":"yes"}).status_code == 404
    assert post(client, f"/admin/cases/{case_id}/demo-deposit", {"demo_accepted":"yes"}).status_code == 404
    assert not client.get("/internal/customer/cases", headers=headers).json()["gateway"]["demo_available"]
    assert not ids(case_id, Payment)
    monkeypatch.setenv("ADMIN_DEMO_PAYMENTS", "true")
    assert customer_post(client, case_id, headers, "demo-deposit").status_code == 400
    assert client.post(f"/admin/cases/{case_id}/demo-deposit", data={"demo_accepted":"yes"}).status_code == 403
    assert customer_post(client, case_id, {**headers, "x-customer-id":"different"}, "demo-deposit", {"demo_accepted":"yes"}).status_code == 404
    assert not ids(case_id, Payment)


def test_demo_deposit_idempotent_labeled_and_excluded_from_real_summary(client, monkeypatch):
    from .models import GatewayAttempt, Activity
    from .finance import deposited
    monkeypatch.setenv("ADMIN_DEMO_PAYMENTS", "true")
    case_id, headers = checkout_case_fixture(client)
    result = customer_post(client, case_id, headers, "demo-deposit", {"demo_accepted":"yes", "amount":"1", "status":"verified"})
    assert result.status_code == 200 and result.json()["demo"] is True
    assert customer_post(client, case_id, headers, "demo-deposit", {"demo_accepted":"yes"}).json() == result.json()
    assert post(client, f"/admin/cases/{case_id}/demo-deposit", {"demo_accepted":"yes"}).status_code == 303
    with SessionLocal() as db:
        case = db.get(Case, case_id)
        attempt = db.get(GatewayAttempt, result.json()["attempt_id"])
        assert case.state == "awaiting_guarantee" and not case.activated_at
        assert deposited(db, case) == case.down_payment == 300000
        assert attempt.provider == "demo" and attempt.status == "simulated" and attempt.verified_at is None
        assert db.get(Payment, attempt.payment_id).note.startswith("آزمایشی")
        assert db.scalar(select(func.count()).select_from(Activity).where(Activity.target==case_id, Activity.action=="demo.deposit.simulated")) == 1
    assert len(ids(case_id, Payment)) == 1 and not ids(case_id, Installment)
    overview = client.get("/internal/customer/cases", headers=headers).json()
    assert overview["cases"][0]["demo"] and overview["cases"][0]["can_upload_guarantee"]
    assert overview["summary"]["paid"] == 0 and overview["summary"]["demo_cases"] == 1
    monkeypatch.setenv("ADMIN_DEMO_PAYMENTS", "false")
    assert customer_post(client, case_id, headers, "demo-deposit", {"demo_accepted":"yes"}).status_code == 404
    assert client.get("/internal/customer/cases", headers=headers).json()["cases"][0]["received"] == 300000
    assert "پروندهٔ آزمایشی" in client.get(f"/admin/cases/{case_id}").text
    assert "نمونهٔ آزمایشی" in client.get(f"/admin/contract/{case_id}").text


def test_demo_deposit_requires_consent_and_no_unresolved_gateway_attempt(client, monkeypatch):
    from .models import GatewayAttempt, now
    from datetime import timedelta
    monkeypatch.setenv("ADMIN_DEMO_PAYMENTS", "true")
    case_id, headers = checkout_case_fixture(client)
    with SessionLocal.begin() as db:
        case = db.get(Case, case_id)
        snapshot = dict(case.checkout_snapshot)
        case.checkout_snapshot = {**snapshot, "awaiting_consent":True}
    assert customer_post(client, case_id, headers, "demo-deposit", {"demo_accepted":"yes"}).status_code == 400
    with SessionLocal.begin() as db:
        case = db.get(Case, case_id); case.checkout_snapshot = snapshot
        db.add(GatewayAttempt(case_id=case_id, submission_key=uuid4().hex, provider="real-bank", amount=case.down_payment,
            status="pending", expires_at=now()+timedelta(minutes=30)))
    assert customer_post(client, case_id, headers, "demo-deposit", {"demo_accepted":"yes"}).status_code == 400
    assert not ids(case_id, Payment)


def test_demo_real_provider_takes_precedence(client, monkeypatch):
    from . import gateway
    monkeypatch.setenv("ADMIN_DEMO_PAYMENTS", "true")
    monkeypatch.setattr(gateway, "get_provider", lambda:TestPaymentProvider())
    case_id, headers = checkout_case_fixture(client)
    assert not gateway.metadata()["demo_available"]
    assert customer_post(client, case_id, headers, "demo-deposit", {"demo_accepted":"yes"}).status_code == 404


def test_demo_admin_permission_and_cheque_activation_without_real_money_actions(client, monkeypatch):
    monkeypatch.setenv("ADMIN_DEMO_PAYMENTS", "true")
    real_case, real_headers = checkout_case_fixture(client)
    with monkeypatch.context() as bank_patch:
        verify_test_gateway(client, real_case, real_headers, bank_patch)
    real_totals = re.findall(r'<strong class="amount">([^<]+)</strong>', client.get("/admin/reports").text)
    assert int(real_totals[0].replace("٬", "").translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789"))) >= 300000
    case_id, headers = checkout_case_fixture(client, months=6)
    staff_name = "demo-reviewer-"+uuid4().hex
    with SessionLocal.begin() as db:
        db.add(Staff(username=staff_name, name="Reviewer", role="reviewer", password_hash=passwords.hash("reviewer-test-password")))
    with TestClient(app, follow_redirects=False) as reviewer:
        token = csrf(reviewer.get("/admin/login"))
        assert reviewer.post("/admin/login", data={"csrf":token, "username":staff_name, "password":"reviewer-test-password"}).status_code == 303
        assert post(reviewer, f"/admin/cases/{case_id}/demo-deposit", {"demo_accepted":"yes"}).status_code == 403
    assert post(client, f"/admin/cases/{case_id}/demo-deposit", {"demo_accepted":"yes"}).status_code == 303
    assert customer_post(client, case_id, headers, "guarantee", cheque(), image()).status_code == 200
    guarantee_id = ids(case_id, Guarantee)[0]
    assert post(client, f"/admin/guarantees/{guarantee_id}/review", {"decision":"approved", "note":"آزمایش روند", "registry":"on", "original":"on"}).status_code == 303
    assert len(ids(case_id, Installment)) == 6
    overview = client.get("/internal/customer/cases", headers=headers).json()
    assert overview["cases"][0]["stage"] == "installments" and overview["cases"][0]["demo"]
    assert overview["summary"]["outstanding"] == overview["summary"]["paid"] == overview["summary"]["purchases"] == 0
    assert overview["summary"]["next_due"] is None
    assert re.findall(r'<strong class="amount">([^<]+)</strong>', client.get("/admin/reports").text) == real_totals
    assert post(client, f"/admin/cases/{case_id}/issue").status_code == 400
    assert post(client, f"/admin/cases/{case_id}/refund", {"amount":"1", "reason":"تست"}).status_code == 400
    assert customer_post(client, case_id, headers, "payment", {"terms_accepted":"yes", "kind":"installment"}).status_code == 400


def test_checkout_gateway_disabled_and_manual_bypass_denied(client):
    from .models import GatewayAttempt
    case_id, headers = checkout_case_fixture(client)
    overview = client.get("/internal/customer/cases", headers=headers).json()["cases"][0]
    assert overview["workflow"] == "checkout_v1" and overview["is_unpaid"] is True
    assert overview["gateway"]["available"] is False and overview["stage"] == "deposit"
    assert customer_post(client,case_id,headers,"gateway",{"submission_key":uuid4().hex}).status_code == 503
    assert customer_post(client,case_id,{**headers,"x-customer-id":"other"},"gateway",{"submission_key":uuid4().hex}).status_code == 404
    assert customer_post(client,case_id,headers,"payment",{"amount":"300000","reference":uuid4().hex,"terms_accepted":"yes"},image()).status_code == 400
    assert post(client,f"/admin/cases/{case_id}/payment",{"amount":"300000","reference":uuid4().hex},image()).status_code == 400
    assert customer_post(client,case_id,headers,"guarantee",cheque(),image()).status_code == 400
    with SessionLocal.begin() as db:
        p = Payment(case_id=case_id,kind="deposit",amount=300000,reference=uuid4().hex)
        db.add(p); db.flush(); payment_id=p.id
    assert post(client,f"/admin/payments/{payment_id}/review",{"decision":"approved","note":"تلاش دورزدن"}).status_code == 400
    assert not ids(case_id, GatewayAttempt)
    assert not ids(case_id, Installment)


@pytest.mark.parametrize("months", [3,4,6,9,12])
def test_checkout_verified_deposit_cheque_approval_activates_once(client, monkeypatch, months):
    import asyncio
    from datetime import datetime
    from zoneinfo import ZoneInfo
    from fastapi import HTTPException
    from . import gateway
    from .finance import month_after, review_guarantee
    from .models import GatewayAttempt, now
    case_id, headers = checkout_case_fixture(client, months)
    _, attempt_id, result = verify_test_gateway(client, case_id, headers, monkeypatch)
    assert result["status"] == "verified"
    with SessionLocal.begin() as db:
        attempt = db.get(GatewayAttempt, attempt_id)
        assert asyncio.run(gateway.verify_attempt(db,attempt.id,attempt.authority))["status"] == "verified"
    assert len(ids(case_id,Payment)) == 1
    assert customer_post(client,case_id,headers,"guarantee",{**cheque(),"amount":"1"},image()).status_code == 400
    check = cheque()
    assert customer_post(client,case_id,headers,"guarantee",check,image()).status_code == 200
    guarantee_id = ids(case_id,Guarantee)[-1]
    assert post(client,f"/admin/guarantees/{guarantee_id}/review",{"decision":"correction","note":"تصویر خوانا نیست"}).status_code == 303
    assert customer_post(client,case_id,headers,"guarantee",check,image()).status_code == 200
    latest = ids(case_id,Guarantee)[-1]
    with pytest.raises(HTTPException) as forbidden:
        with SessionLocal.begin() as db:
            reviewer = Staff(id=uuid4().hex,username="review",name="review",role="reviewer",password_hash="unused")
            review_guarantee(db,reviewer,latest,"approved","تطبیق",True,True)
    assert forbidden.value.status_code == 403
    waiting = client.get("/internal/customer/cases",headers=headers).json()["cases"][0]
    assert waiting["stage"] == "review" and waiting["is_unpaid"] and not waiting["installments"]
    decision = {"decision":"approved","note":"تطبیق اصل و صیاد","registry":"on","original":"on"}
    assert post(client,f"/admin/guarantees/{latest}/review",decision).status_code == 303
    assert post(client,f"/admin/guarantees/{latest}/review",decision).status_code == 400
    assert client.get(f"/admin/cases/{case_id}").status_code == 200
    result = client.get("/internal/customer/cases",headers=headers).json()
    case = result["cases"][0]
    assert case["state"] == "contracted" and case["stage"] == "installments" and not case["is_unpaid"]
    assert case["booking_state"] == "pending" and result["summary"]["purchases"] == 1
    assert len(case["installments"]) == months and sum(i["amount"] for i in case["installments"]) == 701001
    assert case["first_due"] == month_after(now().astimezone(ZoneInfo("Asia/Tehran")).date()).isoformat()
    assert datetime.fromisoformat(case["contract_accepted_at"]) < datetime.fromisoformat(case["activated_at"])
    assert customer_post(client,case_id,headers,"accept",{"accepted":"yes"}).status_code == 400


@pytest.mark.parametrize("change", ["amount", "currency", "cancelled", "authority"])
def test_checkout_gateway_verifies_authoritative_amount_currency_and_state(client, monkeypatch, change):
    import asyncio
    from fastapi import HTTPException
    from . import gateway
    from .models import GatewayAttempt
    case_id, headers = checkout_case_fixture(client)
    provider = TestPaymentProvider()
    monkeypatch.setattr(gateway,"get_provider",lambda:provider)
    key = uuid4().hex
    first = customer_post(client,case_id,headers,"gateway",{"submission_key":key}).json()
    assert customer_post(client,case_id,headers,"gateway",{"submission_key":key}).json() == first
    assert customer_post(client,case_id,headers,"gateway",{"submission_key":uuid4().hex}).json() == first
    assert len(ids(case_id,GatewayAttempt)) == 1
    if change == "amount": provider.amount_delta = 1
    if change == "currency": provider.currency = "USD"
    if change == "cancelled":
        with SessionLocal.begin() as db: db.get(Case,case_id).state="cancelled"
    with SessionLocal.begin() as db:
        attempt = db.get(GatewayAttempt,first["attempt_id"])
        if change == "authority":
            with pytest.raises(HTTPException): asyncio.run(gateway.verify_attempt(db,attempt.id,"forged-authority"))
        else:
            assert asyncio.run(gateway.verify_attempt(db,attempt.id,attempt.authority))["status"] == "review"
    assert not ids(case_id,Payment) and not ids(case_id,Installment)
    if change != "authority":
        assert "نیازمند تطبیق مالی" in client.get(f"/admin/cases/{case_id}").text


def test_checkout_guarantee_settings_are_validated_and_saved(client):
    from .models import Setting
    for invalid in (9999, 50001, "abc", "10000.1"):
        assert post(client,"/admin/settings",{"section":"purchase_checkout","guarantee_bps":invalid}).status_code == 400
    assert post(client,"/admin/settings",{"section":"purchase_checkout","guarantee_bps":12500}).status_code == 303
    with SessionLocal() as db:
        assert db.get(Setting,"purchase_checkout").value["guarantee_bps"] == 12500
    assert client.get("/admin/settings").status_code == 200
    assert post(client,"/admin/settings",{"section":"purchase_checkout","guarantee_bps":10000}).status_code == 303


def test_generic_request_preserves_selected_catalog_identity(client):
    from .models import Activity, TravelRequest
    identifier = uuid4().hex
    with SessionLocal.begin() as db:
        db.add(Catalog(id=identifier,kind="visas",title="ویزای آزمون خرید",status="published",currency="IRT",details={}))
    headers = portal_account()
    form = {"submission_key":uuid4().hex,"title":"درخواست ویزا","body":"بررسی شرایط ویزا","service":"visa","travelers":"1","catalog_id":identifier,"catalog_kind":"visas"}
    good = client.post("/internal/customer/requests",headers=headers,data=form)
    assert good.status_code == 200, good.text
    with SessionLocal() as db:
        lead = db.get(TravelRequest,good.json()["id"])
        event = db.scalar(select(Activity).where(Activity.target==lead.id,Activity.action=="catalog.requested"))
        assert json.loads(event.detail)["product_id"] == identifier
        assert lead.service == "visa"
    wrong = {**form,"submission_key":uuid4().hex,"service":"hotel"}
    assert client.post("/internal/customer/requests",headers=headers,data=wrong).status_code == 400
    with SessionLocal.begin() as db: db.get(Catalog,identifier).status="draft"
    assert client.post("/internal/customer/requests",headers=headers,data={**form,"submission_key":uuid4().hex}).status_code == 410


def test_purchase_migration_preserves_legacy_contracts_and_receipts(client, tmp_path, monkeypatch):
    import importlib
    from sqlalchemy import create_engine, MetaData, Table, text
    from alembic import command
    from .initialize import migration_config
    from .models import now
    case_id, _ = new_case(client)
    with SessionLocal() as db:
        case = db.get(Case,case_id)
        customer = db.get(Customer,case.customer_id)
    isolated = create_engine("sqlite:///"+str(tmp_path/"purchase-migration.db"))
    database = importlib.import_module("services.admin.db")
    try:
        with monkeypatch.context() as patch:
            patch.setattr(database,"engine",isolated)
            command.upgrade(migration_config(),"20261012_tour_intake")
            metadata = MetaData()
            customers = Table("finance_customers",metadata,autoload_with=isolated)
            cases = Table("installment_cases",metadata,autoload_with=isolated)
            payments = Table("finance_payments",metadata,autoload_with=isolated)
            with isolated.begin() as connection:
                connection.execute(customers.insert().values(**{c.name:getattr(customer,c.name) for c in customers.columns}))
                connection.execute(cases.insert().values(**{c.name:getattr(case,c.name) for c in cases.columns}))
                connection.execute(payments.insert().values(id=uuid4().hex,created_at=now(),case_id=case_id,kind="deposit",amount=300000,reference="old-bank-reference",status="approved",note="old receipt"))
            command.upgrade(migration_config(),"head")
            command.upgrade(migration_config(),"head")
            with isolated.connect() as connection:
                row = connection.execute(text("SELECT * FROM installment_cases WHERE id=:id"),{"id":case_id}).mappings().one()
                assert row["total"] == case.total and row["terms"] == case.terms and row["state"] == case.state
                assert row["checkout_snapshot"] is None and row["activated_at"] is None
                receipt = connection.execute(text("SELECT * FROM finance_payments WHERE case_id=:id"),{"id":case_id}).mappings().one()
                assert receipt["reference"] == "old-bank-reference" and receipt["status"] == "approved"
                assert receipt["approved_at"] is None
                assert connection.scalar(text("SELECT COUNT(*) FROM gateway_attempts")) == 0
    finally:
        isolated.dispose()


def test_checkout_admin_contract_labels_and_readable_service_snapshot(client):
    from .case_presentation import finance_facts, service_details
    case_id, headers = checkout_case_fixture(client)
    services = {
        "flight": {"title":"پرواز محفوظ", "origin":"تهران", "destination_text":"کیش", "departure":"2030-01-10", "time":"08:00", "flight_number":"TEST123", "internal_secret":"never-show"},
        "train": {"legs":[{"offer":{"title":"قطار محفوظ", "origin":{"city":"تهران","title":"ایستگاه تهران"}, "destination":{"city":"مشهد"}},"seats":2}]},
        "bus": {"offer":{"title":"اتوبوس محفوظ","origin":{"city":"تهران"},"destination":{"city":"یزد"}},"passengers":[{"seat":"12","document_number":"private-identity"}]},
        "tour": {"departure":{"date":"2030-02-01","return_date":"2030-02-05"},"transport":{"title":"حمل‌ونقل تور"},"hotel":{"title":"هتل تور محفوظ","room":"دوتخته"}},
        "hotel": {"title":"هتل محفوظ", "room":{"room":"اتاق ویژه","board":"صبحانه"},"stay":{"checkin":"2030-02-01","checkout":"2030-02-03","rooms":1,"nights":2,"guests":2}}}
    with SessionLocal.begin() as db:
        case = db.get(Case,case_id)
        case.checkout_snapshot = {**case.checkout_snapshot,"quote":{**case.checkout_snapshot["quote"],"cash":800000},"service":services}
        facts = finance_facts(case)
        assert facts == [("قیمت نقدی خدمت",800000),("تفاوت قیمت نقدی و اقساطی",201001),("مبلغ نهایی خرید",1001001)]
        details = json.dumps(service_details(case),ensure_ascii=False)
        assert "TEST123" in details and "اتاق ویژه" in details and "12" in details
        assert "never-show" not in details and "private-identity" not in details
    admin = client.get(f"/admin/cases/{case_id}")
    printed = client.get(f"/admin/contract/{case_id}")
    assert admin.status_code == printed.status_code == 200
    for response in (admin, printed):
        assert "قیمت نقدی خدمت" in response.text and "تفاوت قیمت نقدی و اقساطی" in response.text
        assert "هتل تور محفوظ" in response.text and "اتاق ویژه" in response.text and "TEST123" in response.text
        assert "never-show" not in response.text and "private-identity" not in response.text
    assert "مشتری شرایط این خرید را پذیرفته است" in printed.text
    assert client.get("/internal/customer/cases",headers=headers).json()["cases"][0]["service_details"]


@pytest.mark.skipif(engine.dialect.name != "postgresql", reason="Exercises real PostgreSQL row locks with concurrent transactions")
def test_checkout_postgres_concurrent_callbacks_and_approval_are_exactly_once(client, monkeypatch):
    import asyncio
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from fastapi import HTTPException
    from . import gateway
    from .finance import review_guarantee
    from .models import GatewayAttempt
    case_id, headers = checkout_case_fixture(client, 6)
    provider = TestPaymentProvider()
    monkeypatch.setattr(gateway, "get_provider", lambda:provider)
    response = customer_post(client,case_id,headers,"gateway",{"submission_key":uuid4().hex})
    assert response.status_code == 200, response.text
    attempt_id = response.json()["attempt_id"]
    with SessionLocal() as db: authority = db.get(GatewayAttempt,attempt_id).authority
    callbacks = Barrier(2)

    def callback():
        callbacks.wait(timeout=10)
        with SessionLocal.begin() as db:
            return asyncio.run(gateway.verify_attempt(db,attempt_id,authority))["status"]

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(callback) for _ in range(2)]
        assert [future.result(timeout=20) for future in futures] == ["verified", "verified"]
    assert len(ids(case_id,Payment)) == 1
    assert customer_post(client,case_id,headers,"guarantee",cheque(),image()).status_code == 200
    guarantee_id = ids(case_id,Guarantee)[-1]
    approvals = Barrier(2)

    def approval():
        approvals.wait(timeout=10)
        try:
            with SessionLocal.begin() as db:
                user = db.scalar(select(Staff).where(Staff.username == "testowner"))
                review_guarantee(db,user,guarantee_id,"approved","تطبیق همزمان",True,True)
            return 200
        except HTTPException as error:
            return error.status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(approval) for _ in range(2)]
        assert sorted(future.result(timeout=20) for future in futures) == [200, 400]
    with SessionLocal() as db:
        installments = list(db.scalars(select(Installment).where(Installment.case_id == case_id)))
        assert len(installments) == 6 and sum(i.amount for i in installments) == 701001
        assert db.get(Case,case_id).state == "contracted"


def test_catalog_json_error_identifies_field_without_creating_partial_record(client):
    form=catalog_form('hotels',title='عنوان محفوظ',status='draft',stars='9')
    response=client.post('/admin/catalog/hotels/save',data={'csrf':csrf(client.get('/admin')),**form},headers={'Accept':'application/json'})
    assert response.status_code==400
    assert response.json()['errors'][0]['field']=='stars'
    with SessionLocal() as db:
        assert not db.scalar(select(Catalog.id).where(Catalog.external_id==form['external_id']))
    fallback=post(client,'/admin/catalog/hotels/save',form)
    assert fallback.status_code==400 and 'value="عنوان محفوظ"' in fallback.text
    assert 'data-form-feedback' in fallback.text


def test_catalog_repeated_error_pinpoints_row_and_column(client):
    form=catalog_form('hotels',status='draft',rates=json.dumps([dict(starts='2030-05-05',ends='2030-01-01',amount=1234567,currency='IRT')]))
    response=client.post('/admin/catalog/hotels/save',data={'csrf':csrf(client.get('/admin')),**form},headers={'Accept':'application/json'})
    assert response.status_code==400,response.text
    error=response.json()['errors'][0]
    assert (error['field'],error['row'],error['column'])==('rates',0,'ends')


def test_catalog_json_save_uses_raw_amount_and_saved_identity(client):
    form=catalog_form('hotels',title='ذخیره بدون پاک شدن فرم',status='draft',price='12,345,678')
    response=client.post('/admin/catalog/hotels/save',data={'csrf':csrf(client.get('/admin')),**form},headers={'Accept':'application/json'})
    assert response.status_code==200,response.text
    with SessionLocal() as db:
        item=db.scalar(select(Catalog).where(Catalog.external_id==form['external_id']))
        assert item.price==12345678 and '?edit='+item.id in response.json()['redirect']


def test_catalog_city_choices_airport_and_removed_tour_fields(client):
    form=catalog_form('destinations',title='شهر انتخابی نمونه',status='draft',airport='abc')
    assert post(client,'/admin/catalog/destinations/save',form).status_code==303
    with SessionLocal() as db:
        city=db.scalar(select(Catalog).where(Catalog.external_id==form['external_id']))
        assert city.details['airport']=='ABC'
    page=client.get('/admin/catalog/tours')
    for key in ('latin_title','passport_notes','entry_requirements'):
        assert 'name="'+key+'"' not in page.text
    assert 'data-city-picker="title"' in page.text and 'data-airport-picker' in page.text
    assert 'شهر انتخابی نمونه' in page.text and 'ABC' in page.text
    assert post(client,'/admin/catalog/destinations/save',form|{'external_id':uuid4().hex,'airport':'not-a-code'}).status_code==400


def test_catalog_delete_restore_preserves_links_and_defaults_to_draft(client):
    from .models import CatalogLink
    form=catalog_form('hotels',title='آزمون حذف قابل بازیابی',status='draft')
    assert post(client,'/admin/catalog/hotels/save',form).status_code==303
    with SessionLocal.begin() as db:
        item=db.scalar(select(Catalog).where(Catalog.external_id==form['external_id']))
        identifier=item.id
        parent=Catalog(kind='tours',title='تور مرتبط',status='draft',details={})
        db.add(parent);db.flush();parent_id=parent.id
        db.add(CatalogLink(source_id=parent.id,field='hotels',target_id=identifier))
    assert post(client,'/admin/catalog/hotels/'+identifier+'/archive').status_code==303
    assert form['title'] not in client.get('/admin/catalog/hotels').text
    assert form['title'] in client.get('/admin/catalog/hotels?view=deleted').text
    assert post(client,'/admin/catalog/hotels/'+identifier+'/restore').status_code==303
    with SessionLocal() as db:
        assert db.get(Catalog,identifier).status=='draft'
        assert db.scalar(select(CatalogLink).where(CatalogLink.source_id==parent_id,CatalogLink.target_id==identifier))


def test_tour_nights_field_is_visible_saved_and_conditionally_required(client):
    from .catalog import field_required
    from .catalog_fields import protected
    field=next(f for f in CATALOG['tours']['fields'] if f['key']=='nights')
    assert not field_required(field,{'price_mode':'dated','status':'draft'})
    assert field_required(field,{'price_mode':'dated','status':'published'})
    assert not field_required(field,{'price_mode':'inquiry','status':'draft'})
    assert protected(field)
    page=client.get('/admin/catalog/tours')
    assert 'تعداد شب اقامت تور' in page.text
    assert 'name="nights" type="number"' in page.text and 'max="90"' in page.text
    form=catalog_form('tours',status='draft',price_mode='inquiry',nights='۶')
    assert post(client,'/admin/catalog/tours/save',form).status_code==303
    with SessionLocal() as db:
        item=db.scalar(select(Catalog).where(Catalog.external_id==form['external_id']))
        assert item.details['nights']==6


def test_tour_card_summary_visibility_keeps_text_and_has_separate_admin_control(client):
    for kind in ('hotels','tickets'):
        assert 'تور' not in next(field['label'] for field in CATALOG[kind]['fields'] if field['key']=='title')
    form=catalog_form('tours',price_mode='inquiry',summary='متن اختصاصی کارت منتخب و معرفی تور',show_card_summary='on')
    response=post(client,'/admin/catalog/tours/save',form)
    assert response.status_code==303,response.text
    with SessionLocal() as db:
        item=db.scalar(select(Catalog).where(Catalog.external_id==form['external_id']))
        identifier,version=item.id,item.version
        assert item.details['show_card_summary'] is True
    edit=client.get('/admin/catalog/tours?edit='+identifier)
    assert 'id="editor-card"' in edit.text and 'name="show_card_summary"' in edit.text
    assert 'خلاصه تور و متن کارت منتخب' in edit.text
    form.pop('show_card_summary')
    response=post(client,'/admin/catalog/tours/save',{**form,'id':identifier,'version':str(version)})
    assert response.status_code==303,response.text
    with SessionLocal() as db:
        item=db.get(Catalog,identifier)
        assert item.details['summary']==form['summary'] and item.details['show_card_summary'] is False
    listing=client.get('/internal/catalog/tours?view=listing').json()
    details=next(row['details'] for row in listing['items'] if row['id']==identifier)
    assert details['summary']==form['summary'] and details['show_card_summary'] is False


@pytest.mark.parametrize('mode,nights',[('dated',''),('dated','0'),('inquiry','91')])
def test_tour_nights_error_marks_only_its_field(client,mode,nights):
    form=catalog_form('tours',status='draft',price_mode=mode,nights=nights)
    response=client.post('/admin/catalog/tours/save',data={'csrf':csrf(client.get('/admin')),**form},headers={'Accept':'application/json'})
    if mode=='dated' and nights in {'','0'}:
        assert response.status_code==200,response.text
        return
    assert response.status_code==400,response.text
    assert response.json()['errors'][0]['field']=='nights'
    with SessionLocal() as db:
        assert not db.scalar(select(Catalog.id).where(Catalog.external_id==form['external_id']))


@pytest.mark.parametrize("kind,details,at,expired", [
    ("tickets", {"departure":"2030-01-10","time":"12:00"}, "2030-01-10T08:29:59+00:00", False),
    ("tickets", {"departure":"2030-01-10","time":"12:00"}, "2030-01-10T08:30:00+00:00", True),
    ("trains", {"departure":"2030-01-10","time":"12:00"}, "2030-01-10T08:30:00+00:00", True),
    ("tickets", {"departure":"2030-01-10","time":"12:00","origin_timezone":"Europe/Istanbul"}, "2030-01-10T08:45:00+00:00", False),
    ("tickets", {"departure":"2030-01-10","time":"12:00","origin_timezone":"Europe/Istanbul"}, "2030-01-10T09:00:00+00:00", True),
    ("tickets", {"departure":"2030-01-10"}, "2030-01-10T20:29:59+00:00", False),
    ("tickets", {"departure":"2030-01-10"}, "2030-01-10T20:30:00+00:00", True),
    ("bus-services", {"departure":"2030-01-10T12:00:00+03:00"}, "2030-01-10T08:59:59+00:00", False),
    ("bus-services", {"departure":"2030-01-10T12:00:00+03:00"}, "2030-01-10T09:00:00+00:00", True),
    ("bus-services", {"departure":"2030-01-10T12:00:00"}, "2030-01-11T00:00:00+00:00", False),
    ("tickets", {"departure":"invalid"}, "2030-01-11T00:00:00+00:00", False),
    ("tickets", {"departure":"2030-01-10","time":"invalid"}, "2030-01-11T00:00:00+00:00", False),
    ("tickets", {"departure":"2030-01-10","origin_timezone":"Invalid/Zone"}, "2030-01-11T00:00:00+00:00", False),
    ("tickets", {}, "2030-01-11T00:00:00+00:00", False),
    ("tours", {"departure":"2020-01-10"}, "2030-01-11T00:00:00+00:00", False),
])
def test_ticket_departure_expiry_boundaries(kind, details, at, expired):
    from datetime import datetime
    from .ticket_lifecycle import ticket_has_departed
    record = Catalog(kind=kind, details=details)
    assert ticket_has_departed(record, datetime.fromisoformat(at)) is expired


def test_ticket_expiry_preserves_purchases_links_and_logs_once(client):
    from copy import deepcopy
    from datetime import datetime, date
    from .models import Activity, CatalogLink
    from .ticket_lifecycle import archive_expired_tickets
    prefix = uuid4().hex[:10]
    clock = datetime.fromisoformat("2030-01-10T09:00:00+00:00")
    kinds = ["tickets", "tickets", "tickets", "trains", "bus-services"]
    with SessionLocal.begin() as db:
        records = [Catalog(id=prefix+str(i), kind=kind, title=prefix+str(i), status="published",
                   details={"departure":"2030-01-10T12:00:00+03:00"} if kind=="bus-services" else
                   {"departure":"2030-01-10", "time":"12:00", "transport":["flight","train","bus"][i] if i<3 else "train"}) for i,kind in enumerate(kinds)]
        db.add_all(records)
        future = Catalog(kind="tickets", title=prefix+"future", status="draft", details={"departure":"2030-01-10","time":"15:00"})
        tour = Catalog(kind="tours", title=prefix+"tour", status="published", details={"departure":"2020-01-01"})
        customer = Customer(external_user_id=uuid4().hex, name="Expiry Test", phone="09000000000")
        db.add_all([future,tour,customer]); db.flush()
        db.add(CatalogLink(source_id=tour.id, field="tickets", target_id=records[0].id))
        snapshot = {"flight":{"departure":"2030-01-10","passenger":"preserved"}}
        case = Case(code=prefix, customer_id=customer.id, product_id=records[0].id, title="خرید قبلی",
                    total=1000, down_payment=300, months=3, guarantee_amount=1000, first_due=date(2030,2,10), terms="kept", travel_snapshot=deepcopy(snapshot))
        db.add(case); db.flush()
        assert archive_expired_tickets(db, clock) >= 5
        assert archive_expired_tickets(db, clock) == 0
        assert all(db.get(Catalog,row.id).status=="archived" and row.version==2 for row in records)
        assert future.status=="draft" and tour.status=="published"
        assert db.get(CatalogLink,(tour.id,"tickets",records[0].id))
        db.refresh(case)
        assert case.product_id==records[0].id and case.travel_snapshot==snapshot
        assert db.scalar(select(func.count()).select_from(Activity).where(Activity.action=="catalog.expired", Activity.target.in_([r.id for r in records])))==5
        # Keep fixtures local to this assertion; historical data never reaches the live database.
        db.rollback()


def test_expired_tickets_disappear_from_active_admin_lists(client):
    identifiers = []
    with SessionLocal.begin() as db:
        for kind in ("tickets", "trains", "bus-services"):
            item = Catalog(kind=kind, title="expired-"+uuid4().hex, status="published", details={"departure":"2000-01-01T12:00:00+03:30"} if kind=="bus-services" else {"departure":"2000-01-01","time":"12:00"})
            db.add(item); db.flush(); identifiers.append((kind,item.id,item.title))
    for kind,identifier,title in identifiers:
        path="/admin/buses/services" if kind=="bus-services" else "/admin/catalog/"+kind
        assert '<b>'+title+'</b>' not in client.get(path).text
        assert '<b>'+title+'</b>' in client.get(path+"?view=deleted").text
        with SessionLocal() as db:
            assert db.get(Catalog,identifier).status=="archived"


def catalog_payload_from_html(page):
    """Read the actual rendered new-tour form, including repeats and selected hotels."""
    from html.parser import HTMLParser
    class FormParser(HTMLParser):
        active=False
        selection=None
        textarea=None
        def __init__(self):
            super().__init__(convert_charrefs=True)
            self.values={}
        def add(self,key,value):
            self.values.setdefault(key,[]).append(value)
        def handle_starttag(self,tag,attrs):
            attrs=dict(attrs)
            if tag=="form": self.active="data-catalog-form" in attrs
            if not self.active: return
            if tag=="input" and attrs.get("name") and attrs.get("type")!="file":
                if attrs.get("type") in {"checkbox","radio"} and "checked" not in attrs: return
                self.add(attrs["name"],attrs.get("value","on" if attrs.get("type")=="checkbox" else ""))
            if tag=="select": self.selection=attrs.get("name")
            if tag=="option" and self.selection:
                if self.selection not in self.values or "selected" in attrs: self.values[self.selection]=[attrs.get("value","")]
            if tag=="textarea":
                self.textarea=attrs.get("name")
                if self.textarea: self.values[self.textarea]=[""]
        def handle_endtag(self,tag):
            if tag=="form": self.active=False
            if tag=="select": self.selection=None
            if tag=="textarea": self.textarea=None
        def handle_data(self,data):
            if self.active and self.textarea: self.values[self.textarea][0]+=data
    parser=FormParser(); parser.feed(page)
    return {key:values if len(values)>1 else values[0] for key,values in parser.values.items()}


def test_new_dated_tour_can_be_saved_before_excel(client):
    page=client.get('/admin/catalog/tours')
    payload=catalog_payload_from_html(page.text)
    payload.update(title='تور قبل از ورود اکسل '+uuid4().hex)
    response=client.post('/admin/catalog/tours/save',data=payload,headers={'Accept':'application/json'})
    assert response.status_code==200,response.text
    with SessionLocal() as db:
        row=db.scalar(select(Catalog).where(Catalog.title==payload['title']))
        assert row.status=='draft' and row.price==0
        assert row.details.get('departures',[])==[] and row.details.get('dated_rates',[])==[]


def test_tour_copy_prefills_introduction_and_creates_independent_record(client):
    from copy import deepcopy
    from .models import CatalogField, CatalogLink, Departure
    identifier, details = configurable_tour_fixture("international")
    custom_key = "custom_copy_"+uuid4().hex[:8]
    with SessionLocal.begin() as db:
        source=db.get(Catalog,identifier)
        db.add(CatalogField(kind="tours",key=custom_key,label="اطلاعات کپی",field_type="text",public=False,active=True))
        cover=ManagedFile(name="cover.webp",path="cover.webp",mime="image/webp",size=1,private=False)
        gallery=ManagedFile(name="gallery.webp",path="gallery.webp",mime="image/webp",size=1,private=False)
        db.add_all([cover,gallery]); db.flush()
        source.external_id="original-"+uuid4().hex
        source.details={**details,"image":cover.id,"gallery":[gallery.id],"summary":"معرفی کامل تور",custom_key:"متن اختصاصی", "itinerary":[{"title":"اقامت", "city":"شهر آزمون", "days":5,"time":"10:00","body":"متن برنامه","stay_destination":"","nights":0}]}
        db.flush(); version=source.version; original=deepcopy(source.details)
        media_count=db.scalar(select(func.count()).select_from(ManagedFile))
    assert f'?copy={identifier}#catalog-editor' in client.get('/admin/catalog/tours').text
    page=client.get('/admin/catalog/tours?copy='+identifier)
    assert page.status_code==200
    payload=catalog_payload_from_html(page.text)
    assert payload['copy_from']==identifier and payload['copy_version']==str(version)
    assert 'id' not in payload and 'version' not in payload and payload['external_id']==''
    assert payload['price_mode']=='dated' and payload[custom_key]=='متن اختصاصی'
    assert json.loads(payload['departures'])==[]
    assert json.loads(payload['hotel_options'])==[]
    with SessionLocal() as db:
        assert db.get(Catalog,identifier).version==version
    payload.update(title="تور مستقل جدید",external_id="clone-"+uuid4().hex)
    response=client.post('/admin/catalog/tours/save',data=payload,headers={'Accept':'application/json'})
    assert response.status_code==200,response.text
    with SessionLocal.begin() as db:
        clone=db.scalar(select(Catalog).where(Catalog.external_id==payload['external_id']))
        source=db.get(Catalog,identifier)
        assert clone.id!=identifier and clone.title==payload['title']
        assert source.details==original and source.version==version
        for key in ('image','gallery',custom_key,'summary'):
            assert clone.details[key]==original[key]
        for key in ('transport_options','departures','itinerary','hotels','dated_rates','hotel_options','packages'):
            assert clone.details.get(key,[])==[]
        assert clone.status=='draft' and clone.price==0
        assert not set(db.scalars(select(CatalogLink.target_id).where(CatalogLink.source_id==clone.id))) & set(original['hotels'])
        assert db.scalar(select(func.count()).select_from(Departure).where(Departure.tour_id==clone.id))==0
        assert db.scalar(select(func.count()).select_from(ManagedFile))==media_count
        clone.details={**clone.details,'summary':'تغییر مستقل'}
    with SessionLocal() as db:
        assert db.get(Catalog,identifier).details==original


def test_tour_copy_errors_keep_new_record_mode_and_protect_source(client):
    identifier,_=configurable_tour_fixture()
    page=client.get('/admin/catalog/tours?copy='+identifier)
    payload=catalog_payload_from_html(page.text)
    payload.update(title='',external_id='copy-error-'+uuid4().hex)
    response=client.post('/admin/catalog/tours/save',data=payload)
    assert response.status_code==400
    retried=catalog_payload_from_html(response.text)
    assert retried['copy_from']==identifier and 'id' not in retried
    assert retried['external_id']==payload['external_id'] and retried['title']==''
    with SessionLocal.begin() as db:
        source=db.get(Catalog,identifier); source.title='نسخه جدید مبدأ'
    payload['title']='کپی قابل بررسی'
    response=client.post('/admin/catalog/tours/save',data=payload,headers={'Accept':'application/json'})
    assert response.status_code==409
    with SessionLocal() as db:
        assert db.get(Catalog,identifier).title=='نسخه جدید مبدأ'
        assert not db.scalar(select(Catalog.id).where(Catalog.external_id==payload['external_id']))


def test_departed_flight_is_unavailable_before_background_sweep():
    from datetime import datetime
    from .flight_pricing import flight_plans, DEFAULT_FLIGHT_MONTHS
    from .flight_rules import flight_is_publishable
    details=dict(transport='flight',scope='domestic',cash_price=1000000,deposit_percent=30,monthly_interest_percent=6,
                 departure='2030-01-10',time='12:00',availability='available')
    plan=next(p for p in flight_plans(details) if p['months']==DEFAULT_FLIGHT_MONTHS)
    details.update(installment_months=plan['months'],down_payment=plan['down_payment'],monthly_installment=plan['monthly_installment'])
    record=Catalog(kind='tickets',status='published',price=plan['price'],currency='IRT',details=details)
    assert flight_is_publishable(record,datetime.fromisoformat('2030-01-10T08:29:59+00:00'))
    assert not flight_is_publishable(record,datetime.fromisoformat('2030-01-10T08:30:00+00:00'))


def test_ticket_expiry_loop_runs_at_startup_and_retries(monkeypatch):
    import asyncio
    from . import ticket_lifecycle
    calls=[]
    async def run_sweep(function):
        assert function is ticket_lifecycle.sweep_expired_tickets
        calls.append('sweep')
        if len(calls)==1: raise RuntimeError('temporary unavailable database')
    async def pause(seconds):
        assert seconds==60
        if len(calls)==2: raise asyncio.CancelledError()
    monkeypatch.setattr(ticket_lifecycle.asyncio,'to_thread',run_sweep)
    monkeypatch.setattr(ticket_lifecycle.asyncio,'sleep',pause)
    with pytest.raises(asyncio.CancelledError): asyncio.run(ticket_lifecycle.expiry_loop())
    assert calls==['sweep','sweep']


@pytest.mark.parametrize('extra_flight', [None, '', '41000000 IRT'])
def test_tour_copy_clears_dated_excel_rates_and_combined_stays(client, extra_flight):
    from copy import deepcopy
    identifier,details=configurable_tour_fixture('international')
    hotel_id=details['hotels'][0]
    second_hotel=hotel_id+'-2'
    destination=details['destination']
    itinerary=[dict(title='اقامت '+str(i),city='شهر آزمون',days=2,nights=2,stay_destination=destination,time='',body='') for i in range(2)]
    stays=[dict(hotel_id=hid,room='Standard',board='BB',location='مرکز شهر') for hid in [hotel_id,second_hotel]]
    rate=dict(external_id='combined-rate',departure_id='D1',hotel_id=hotel_id,room='Standard',board='BB',
              double='€500',single='€800',child_bed='€250',child_no_bed='40000000 IRT',infant='4990000 IRT',extra='',
              flight_adult='42000000 IRT',flight_child='38000000 IRT',location='مرکز شهر',stays=stays)
    if extra_flight is not None:
        rate['flight_extra'] = extra_flight
    with SessionLocal.begin() as db:
        db.add(Catalog(id=second_hotel,kind='hotels',title='هتل دوم ترکیبی',status='published',details=dict(scope='international',destination=destination)))
        source=db.get(Catalog,identifier)
        source.details={**details,'price_mode':'dated','transport':'flight','airline':identifier+'-flight',
                        'hotels':[hotel_id,second_hotel],'itinerary':itinerary,'dated_rates':[rate]}
        db.flush(); original=deepcopy(source.details)
    payload=catalog_payload_from_html(client.get('/admin/catalog/tours?copy='+identifier).text)
    assert json.loads(payload['dated_rates'])==[]
    payload.update(title='کپی تور ترکیبی',external_id='dated-copy-'+uuid4().hex,nights='6',duration='7')
    response=client.post('/admin/catalog/tours/save',data=payload,headers={'Accept':'application/json'})
    assert response.status_code==200,response.text
    with SessionLocal() as db:
        clone=db.scalar(select(Catalog).where(Catalog.external_id==payload['external_id']))
        assert clone.details['dated_rates']==[]
        assert clone.details['hotels']==[]
        assert db.get(Catalog,identifier).details==original
    configuration=client.get('/api/public/tours/'+clone.id+'/configuration')
    assert configuration.status_code==404
    # A clean copy can be priced later: the existing Excel pipeline creates
    # the new departure and links the hotel without touching the source tour.
    from . import tour_price_import
    from .models import ImportBatch
    with SessionLocal.begin() as db:
        raw={'departure_date':'2030-04-02','hotel_name':db.get(Catalog,hotel_id).title,
             'service':'BB','room':'Standard','DBL':'500 EUR','flight per person':'42000000 IRT'}
        rows=tour_price_import.prepare(db,clone.id,[raw])
        assert not any(r['errors'] for r in rows),rows
        owner=db.scalar(select(Staff).where(Staff.username=='testowner'))
        batch=ImportBatch(kind='tours',actor=owner.id,rows=rows,status='preview')
        db.add(batch);db.flush()
        assert tour_price_import.apply(db,owner,batch)
        updated=db.get(Catalog,clone.id)
        assert len(updated.details['dated_rates'])==1
        assert updated.details['departures'][0]['return_date']=='2030-04-08'
        assert db.get(Catalog,identifier).details==original
    preview_payload=catalog_payload_from_html(client.get('/admin/catalog/tours?edit='+clone.id).text)
    preview_payload['preview_rate_id']=''
    preview=post(client,'/admin/editor/preview/tours',preview_payload)
    assert preview.status_code==200 and preview.json()['quote'] is None
    assert len(preview.json()['dated_rates'])==1
    preview_payload['preview_rate_id']=preview.json()['dated_rates'][0]['id']
    selected=post(client,'/admin/editor/preview/tours',preview_payload)
    assert selected.status_code==200 and selected.json()['ready'] is True

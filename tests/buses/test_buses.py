import os
import json
import re
import sys
import tempfile
from pathlib import Path
from copy import deepcopy
from datetime import datetime, timezone
from uuid import uuid4
import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(Path(__file__).parent))
TEMP = tempfile.TemporaryDirectory(prefix="ghestiroo-bus-tests-", ignore_cleanup_errors=True)
os.environ.update(ADMIN_DATABASE_URL="sqlite:///"+str(Path(TEMP.name)/"buses.db"), ADMIN_DATA_DIR=TEMP.name, ADMIN_AUTO_MIGRATE="false", ADMIN_REQUIRE_POSTGRES="false", ADMIN_BRIDGE_SECRET="bus-test-bridge-secret-12345678901234567890", ADMIN_BOOTSTRAP_PASSWORD="Bus-test-password-only-12345", WEBSITE_PROFILE_DIR=str(Path(TEMP.name)/"profiles"))
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import select
from services.admin.db import Base, engine, SessionLocal
from services.admin.models import Catalog, Staff, TravelRequest, WebsiteUser
from services.admin.bus_rules import public_offer, quote, validate, records, age_on, group_money, INSTALLMENT_MONTHS
from services.admin.finance import installment_quote
from services.admin.buses import passenger_intake
from services.admin.bus_schema import SCHEMA
from services.admin.security import passwords
from services.admin.app import app
from fixtures import seed


@pytest.fixture
def db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as session:
        seed(session); session.commit()
        yield session

def offer(db, key="bus-snapshot"):
    rows=records(db)
    return rows[key], public_offer(rows[key],rows)

def person(birth="2000-01-01", **values):
    return dict(first_name="مسافر",last_name="آزمایشی",nationality="IR",birth_date=birth,document_type="national_id",document_number="0012345679",needs_seat=True,**values)

def staff_client(db):
    db.add(Staff(username="busowner",name="مدیر آزمایشی",role="owner",password_hash=passwords.hash("Bus-test-only-password-12345")))
    db.commit()
    client=TestClient(app,follow_redirects=False)
    page=client.get("/admin/login")
    token=re.search(r'name="csrf" value="([^"]+)"',page.text).group(1)
    assert client.post("/admin/login",data=dict(csrf=token,username="busowner",password="Bus-test-only-password-12345")).status_code==303
    return client

def test_shared_bus_company_selection_logo_and_legacy_upload(db):
    import io
    from PIL import Image
    client = staff_client(db)
    token = re.search(r'name="csrf" value="([^"]+)"', client.get("/admin").text).group(1)
    buffer = io.BytesIO()
    Image.new("RGBA", (80, 40), (20, 100, 200, 0)).save(buffer, "PNG")
    shared = dict(csrf=token, title="شرکت مشترک اتوبوس", status="published", transport="bus")
    assert client.post("/admin/catalog/airlines/save", data=shared, files={"image":("logo.png", buffer.getvalue(), "image/png")}).status_code == 303
    company = db.scalar(select(Catalog).where(Catalog.title == shared["title"]))
    logo = company.details["image"]
    assert client.get("/internal/public-files/" + logo).status_code == 200
    page = client.get("/admin/buses/services").text
    assert f'value="{company.id}"' in page
    source = db.get(Catalog, "bus-snapshot")
    data = {k:json.dumps(v) if isinstance(v, list) else v for k,v in source.details.items() if v is not None}
    data.update(csrf=token, id=source.id, version=source.version, title=source.title, status="published", company=company.id)
    assert client.post("/admin/buses/services/save", data=data).status_code == 303
    db.expire_all()
    _, first = offer(db)
    assert first["company"] == dict(id=company.id, title=shared["title"], image=logo)
    company.title = "نام جدید شرکت اتوبوس"
    db.commit()
    _, updated = offer(db)
    assert updated["company"]["title"] == company.title and updated["company"]["image"] == logo
    assert updated["revision"] != first["revision"]
    # Other transport types and unpublished companies cannot become public bus operators.
    company.details = {**company.details, "transport":"flight"}
    db.commit()
    assert offer(db)[1] is None
    company.details = {**company.details, "transport":"bus"}
    company.status = "draft"
    db.commit()
    assert offer(db)[1] is None
    # Existing bus-only company records also upload a logo once, without recreating services.
    old = db.get(Catalog, "company")
    assert old is not None
    native = dict(csrf=token, id=old.id, version=old.version, title=old.title, status="published")
    assert client.post("/admin/buses/companies/save", data=native, files={"image":("logo.png", buffer.getvalue(), "image/png")}).status_code == 303
    db.expire_all()
    assert db.get(Catalog, old.id).details["image"]

def test_cms_render_crud_draft_publication_csrf_and_version(db):
    assert next(f for f in SCHEMA["services"][1] if f["key"]=="max_passengers")["default"] == 20
    client=staff_client(db)
    for kind in SCHEMA:
        response=client.get("/admin/buses/"+kind)
        if kind == "companies":
            assert response.status_code == 303 and response.headers["location"].startswith("/admin/catalog/airlines?transport=bus")
            continue
        assert response.status_code==200,response.text
    page=client.get("/admin/buses/services?edit=bus-snapshot")
    assert page.status_code==200 and "۱۵۸٬۶۶۷" in page.text
    token=re.search(r'name="csrf" value="([^"]+)"',page.text).group(1)
    url="/admin/buses/services/save"
    assert client.post(url,data=dict(title="ناقص",status="draft")).status_code==403
    created=client.post(url,data=dict(csrf=token,title="پیش‌نویس ناقص",status="draft"))
    assert created.status_code==303,created.text
    draft=db.scalar(select(Catalog).where(Catalog.title=="پیش‌نویس ناقص"))
    assert public_offer(draft,records(db)) is None
    assert client.get("/admin/buses/services?edit="+draft.id).status_code==200
    assert client.post(url,data=dict(csrf=token,title="ناقص",status="published",id=draft.id,version=draft.version)).status_code==400
    source=db.get(Catalog,"bus-snapshot")
    data={key:json.dumps(value) if isinstance(value,list) else "" if value is None else str(value) for key,value in source.details.items()}
    data.update(csrf=token,title=source.title,id=source.id,version=str(source.version),status="published",cash_price="۱۵۰۰۰۰۰")
    saved=client.post(url,data=data)
    assert saved.status_code==303,saved.text
    db.refresh(source)
    assert source.details["cash_price"]==1500000
    assert client.post(url,data=data).status_code==409
    assert TestClient(app,follow_redirects=False).get("/admin/buses/services").status_code==303

def test_finance_half_up_and_group():
    result=installment_quote(1000000)
    assert result == dict(cash=1000000,down_payment=300000,monthly_installment=100333,months=12,upfront_extra=0,total=1503996)
    assert installment_quote(5)["down_payment"]==2
    assert installment_quote(20)["monthly_installment"]==2
    assert installment_quote(3)["monthly_installment"]==0
    assert installment_quote(2000001)["total"]==installment_quote(2000001)["down_payment"]+12*installment_quote(2000001)["monthly_installment"]
    with pytest.raises(HTTPException): installment_quote(True)

def test_publication_and_dependencies(db):
    rows=records(db)
    assert public_offer(rows["bus-draft"],rows) is None
    assert public_offer(rows["bus-full"],rows)["availability"]=="sold_out"
    rows["company"].status="archived"
    assert public_offer(rows["bus-snapshot"],rows) is None

def test_unknown_capacity_is_null_no_fake_map(db):
    _,o=offer(db,"bus-manual")
    assert o["capacity"] is None and o["layout"] is None and o["seat_states"]==[]
    assert "inventory_source" not in o and "price_source" not in o

def test_expiry_and_past_services(db):
    rows=records(db); item=rows["bus-snapshot"]
    expired=public_offer(item,rows,datetime(2030,1,10,19,5,tzinfo=timezone.utc))
    assert expired["inventory_mode"]=="manual" and expired["availability"]=="on_request"
    assert expired["capacity"] is None and expired["unit_quote"] is None
    assert public_offer(item,rows,datetime(2030,1,11,tzinfo=timezone.utc)) is None

def test_overnight_and_foreign_zones(db):
    _,o=offer(db)
    assert o["departure_date"]=="2030-01-10" and o["arrival"].startswith("2030-01-11")
    _,foreign=offer(db,"bus-foreign")
    assert foreign["destination"]["timezone"]=="Europe/Istanbul" and foreign["scope"]=="international"

def test_age_tariffs_seats_and_extras(db):
    source,o=offer(db)
    o["departure_date"]="2026-10-10"
    result=quote(o,source.details,[person(),person("2015-01-01"),person("2025-01-01")],["service","cash-extra"])
    assert result["seats"]==2 and result["travelers"]==3
    assert result["money"]==installment_quote(2000000,upfront_extra=20000,months=6,use_rounded_balance=True)
    assert [r["cash"] for r in result["lines"]]==[1000000,800000,100000]
    assert age_on("2012-01-11","2030-01-10")==17
    with pytest.raises(HTTPException): quote(o,source.details,[person("2015-01-01")],[])
    with pytest.raises(HTTPException): quote(o,source.details,[person()]+[person("2015-01-01")]*3,[])

def test_inquiry_does_not_invent_price(db):
    source,o=offer(db,"bus-inquiry")
    result=quote(o,source.details,[person()],[])
    assert result["money"] is None and result["inquiry"] and result["seats"]==1

def test_finance_approved_group_amounts_are_exactly_scoped(db):
    source,o=offer(db)
    source.details=dict(source.details,final_quotes=[dict(months=6,cash=1000000,travelers=1,seats=1,down=400000,monthly=100000)])
    db.commit();source,o=offer(db)
    assert o["unit_quote"]["total"]==1000000
    assert quote(o,source.details,[person()],[])["money"]==o["unit_quote"]
    assert quote(o,source.details,[person(),person()],[])["money"]==installment_quote(2000000,months=6,use_rounded_balance=True)

def test_invalid_dates_map_dependencies_and_currency(db):
    source,_=offer(db); rows=records(db)
    for changes in [dict(departure="2030-01-10T15:00:00"),dict(arrival="2029-01-01T00:00:00Z"),dict(currency="USD"),dict(destination="south"),dict(seat_states=[dict(number="1",status="free")]),dict(boarding="not-found")]:
        with pytest.raises(HTTPException): validate("services",dict(source.details,**changes),"published",rows)
    validate("services",{},"draft",rows)
    first=rows["layout-12"].details; second=rows["layout-22"].details
    assert first["columns"]==4 and second["columns"]==5 and len(first["seats"])!=len(second["seats"])

def test_policy_edit_changes_offer_revision(db):
    _,before=offer(db); policy=db.get(Catalog,"policy")
    policy.details=dict(policy.details,terms="نسخه تازه قواعد آزمایشی")
    db.commit()
    _,after=offer(db)
    assert before["revision"]!=after["revision"]

def test_seat_rule_review_and_age_gaps_never_invent_a_tariff(db):
    policy=db.get(Catalog,"policy")
    policy.details=dict(policy.details,seat_restrictions="review")
    db.commit()
    source,o=offer(db)
    assert o["inventory_mode"]=="manual" and o["layout"] is None and o["availability"]=="on_request"
    policy.details=dict(policy.details,bands=[b for b in policy.details["bands"] if b["key"]!="adult"])
    db.commit()
    source,o=offer(db)
    result=quote(o,source.details,[person()],[])
    assert result["money"] is None and result["inquiry"]

def test_quote_rechecks_inventory_publication_and_request_limits(db):
    source,o=offer(db)
    data=dict(service_id=o["id"],revision=o["revision"],passengers=[person()],extras=[])
    client=TestClient(app)
    assert client.post("/internal/buses/quote",json=data).status_code==200
    assert client.post("/internal/buses/quote",json=dict(data,passengers=[person()]*7)).status_code==400
    states=[dict(s,status="blocked") if s["number"]=="1" else s for s in source.details["seat_states"]]
    source.details=dict(source.details,seat_states=states,capacity=9)
    db.commit()
    assert client.post("/internal/buses/quote",json=data).status_code==409
    for changes in [dict(availability="closed"),dict(availability="sold_out")]:
        source.details=dict(source.details,**changes);db.commit()
        assert client.post("/internal/buses/quote",json=data).status_code==410
    source.status="archived";db.commit()
    assert public_offer(source,records(db)) is None

def test_passport_expiry_uses_destination_local_calendar_day(db):
    source,o=offer(db,"bus-foreign")
    o["arrival"]="2030-01-11T22:30:00Z"  # January 12 in Istanbul.
    p=person(expiry="2030-01-11");p.update(document_type="passport",document_number="TEST12345")
    priced=quote(o,source.details,[p],[])
    with pytest.raises(HTTPException): passenger_intake(o,[p],priced)
    p["expiry"]="2030-01-12"
    assert passenger_intake(o,[p],priced)[0]["expiry"]=="2030-01-12"

@pytest.mark.parametrize("months", [3, 4, 6, 9])
def test_server_request_idempotency_snapshot_and_seat_conflict(db, months):
    identifier=str(uuid4())
    db.add(WebsiteUser(id=identifier,email="bus-test@example.invalid",name="کاربر آزمون",phone="09120000001",password_hash="unused-test-hash"));db.commit()
    source,o=offer(db); passengers=[person()]
    priced=quote(o,source.details,passengers,[],months)
    data=dict(service_id=o["id"],revision=o["revision"],months=months,passengers=passengers,extras=[],seats=["1"],preference="کنار پنجره",quote_token=priced["token"],submission_key=str(uuid4()))
    headers={"authorization":"Bearer "+os.environ["ADMIN_BRIDGE_SECRET"],"x-customer-id":identifier}
    client=TestClient(app)
    changed_period=client.post("/internal/customer/bus-requests",json=dict(data,months=4 if months==3 else 3),headers=headers)
    assert changed_period.status_code==409,changed_period.text
    invalid=client.post("/internal/customer/bus-requests",json=dict(data,seats=["2"]),headers=headers)
    assert invalid.status_code==409,invalid.text
    # Generate a checksum-valid synthetic national ID for the fixture.
    stem="123456789"; rem=sum(int(stem[i])*(10-i) for i in range(9))%11
    data["passengers"][0]["document_number"]=stem+str(rem if rem<2 else 11-rem)
    first=client.post("/internal/customer/bus-requests",json=data,headers=headers)
    assert first.status_code==200,first.text
    second=client.post("/internal/customer/bus-requests",json=data,headers=headers)
    assert second.json()==first.json()
    assert client.post("/internal/customer/bus-requests",json=dict(data,preference="تغییر داده"),headers=headers).status_code==409
    item=db.get(TravelRequest,first.json()["id"])
    assert item.bus_details["passengers"][0]["seat"]=="1"
    assert item.bus_details["quote"]["months"]==months
    assert item.bus_details["quote"]["money"]["months"]==months
    snapshot=deepcopy(item.bus_details)
    source.details=dict(source.details,cash_price=2000000);db.commit()
    db.refresh(item);assert item.bus_details==snapshot
    assert client.post("/internal/customer/bus-requests",json=dict(data,submission_key=str(uuid4())),headers=headers).status_code==409
    assert client.post("/internal/customer/bus-requests",json=data).status_code==401

def test_identity_not_in_public_and_foreign_domestic_remains_domestic(db):
    source,o=offer(db,"bus-manual")
    p=person();p.update(nationality="AF",document_type="residence",document_number="123456789012")
    priced=quote(o,source.details,[p],[])
    result=passenger_intake(o,[p],priced)
    assert result[0]["nationality"]=="AF" and o["scope"]=="domestic"
    catalog=TestClient(app).get("/internal/buses/catalog")
    assert catalog.status_code==200 and "document_number" not in catalog.text

def test_cms_scope_filter_new_service_and_edit_keep_their_scope(db):
    client = staff_client(db)
    page = client.get("/admin/buses/services?scope=international")
    assert page.status_code == 200
    scope_options = re.search(r'<select name="scope">(.*?)</select>', page.text, re.S).group(1)
    assert 'value="international" selected' in scope_options
    assert '?edit=bus-foreign&amp;scope=international' in page.text
    assert '?edit=bus-snapshot' not in page.text
    assert "استانبول، پایانه آزمایشی استانبول · TR" in page.text
    edited = client.get("/admin/buses/services?scope=international&edit=bus-snapshot")
    scope_options = re.search(r'<select name="scope">(.*?)</select>', edited.text, re.S).group(1)
    assert 'value="domestic" selected' in scope_options
    token = re.search(r'name="csrf" value="([^"]+)"', page.text).group(1)
    source = db.get(Catalog, "bus-foreign")
    data = {key: json.dumps(value) if isinstance(value, list) else "" if value is None else str(value) for key, value in source.details.items()}
    data.update(csrf=token, title="خارجی جدید آزمایشی", status="published")
    saved = client.post("/admin/buses/services/save", data=data)
    assert saved.status_code == 303, saved.text
    assert "scope=international" in saved.headers["location"]
    created = db.scalar(select(Catalog).where(Catalog.title == data["title"]))
    assert public_offer(created, records(db))["scope"] == "international"


def test_cms_scope_content_and_legacy_shared_content(db):
    client = staff_client(db)
    intro = db.get(Catalog, "intro")
    intro.details = {k: v for k, v in intro.details.items() if k != "scope"}
    db.commit()
    page = client.get("/admin/buses/page-content?scope=international&edit=intro")
    scope_options = re.search(r'<select name="scope">(.*?)</select>', page.text, re.S).group(1)
    assert 'value="all" selected' in scope_options
    token = re.search(r'name="csrf" value="([^"]+)"', page.text).group(1)
    data = dict(csrf=token, title="راهنمای خارجی آزمایشی", status="published", scope="international", section="guide", body="شرایط همان شرکت")
    saved = client.post("/admin/buses/page-content/save", data=data)
    assert saved.status_code == 303, saved.text
    foreign = db.scalar(select(Catalog).where(Catalog.title == data["title"]))
    foreign_list = client.get("/admin/buses/page-content?scope=international").text
    domestic_list = client.get("/admin/buses/page-content?scope=domestic").text
    assert '?edit=intro' in foreign_list and '?edit=intro' in domestic_list
    assert f'?edit={foreign.id}' in foreign_list and f'?edit={foreign.id}' not in domestic_list
    content = TestClient(app).get("/internal/buses/catalog").json()["content"]
    assert next(c for c in content if c["id"] == foreign.id)["scope"] == "international"
    assert client.post("/admin/buses/page-content/save", data=dict(data, scope="invalid")).status_code == 400
    legacy = client.post("/admin/buses/page-content/save", data={k: v for k, v in dict(data, title="محتوای مشترک قدیمی").items() if k != "scope"})
    assert legacy.status_code == 303, legacy.text
    assert db.scalar(select(Catalog).where(Catalog.title == "محتوای مشترک قدیمی")).details["scope"] == "all"


def test_scope_publication_requires_the_correct_countries(db):
    source, _ = offer(db)
    rows = records(db)
    for changes in [dict(scope="international"), dict(destination="istanbul-terminal")]:
        with pytest.raises(HTTPException):
            validate("services", dict(source.details, **changes), "published", rows)
    foreign, _ = offer(db, "bus-foreign")
    validate("services", deepcopy(foreign.details), "published", rows)


def test_international_request_requires_passport_and_keeps_currency_and_route(db):
    identifier = str(uuid4())
    db.add(WebsiteUser(id=identifier, email="foreign-bus@example.invalid", name="مسافر آزمایشی", phone="09120000002", password_hash="unused-test-hash"))
    db.commit()
    source, o = offer(db, "bus-foreign")
    passenger = person()
    priced = quote(o, source.details, [passenger], [])
    data = dict(service_id=o["id"], revision=o["revision"], passengers=[passenger], extras=[], seats=[], quote_token=priced["token"], submission_key=str(uuid4()))
    headers = {"authorization": "Bearer " + os.environ["ADMIN_BRIDGE_SECRET"], "x-customer-id": identifier}
    client = TestClient(app)
    refused = client.post("/internal/customer/bus-requests", json=data, headers=headers)
    assert refused.status_code == 400 and "گذرنامه" in refused.text
    passenger.update(document_type="passport", document_number="TEST12345", expiry="2031-01-01")
    saved = client.post("/internal/customer/bus-requests", json=data, headers=headers)
    assert saved.status_code == 200, saved.text
    snapshot = db.get(TravelRequest, saved.json()["id"]).bus_details
    assert snapshot["offer"]["scope"] == "international"
    assert snapshot["offer"]["destination"]["country"] == "TR"
    assert snapshot["quote"]["currency"] == "USD"
    assert snapshot["passengers"][0]["document_type"] == "passport"


@pytest.mark.parametrize("months,monthly,total", [(3,275333,1125999),(4,217000,1168000),(6,158667,1252002),(9,119778,1378002)])
def test_installment_plans_match_card_group_and_quote_api(db, months, monthly, total):
    source, o = offer(db)
    expected = dict(cash=1000000, down_payment=300000, monthly_installment=monthly, months=months, upfront_extra=0, total=total)
    assert o["installment_quotes"][str(months)] == expected
    assert o["unit_quote"] == o["installment_quotes"]["6"]
    client = TestClient(app)
    response = client.post("/internal/buses/quote", json=dict(service_id=o["id"], revision=o["revision"], months=months, passengers=[person()], extras=[]))
    assert response.status_code == 200, response.text
    assert response.json()["months"] == months
    assert response.json()["money"] == expected
    assert set(o["installment_quotes"]) == {str(m) for m in INSTALLMENT_MONTHS}


@pytest.mark.parametrize("months", [0, -3, 5, 12, True, "6", 6.5, None])
def test_invalid_bus_installment_periods_are_rejected(db, months):
    _, o = offer(db)
    response = TestClient(app).post("/internal/buses/quote", json=dict(service_id=o["id"], revision=o["revision"], months=months, passengers=[person()], extras=[]))
    assert response.status_code == 400


def test_rate_and_deposit_changes_apply_to_every_plan_and_change_revision(db):
    source, before = offer(db)
    for deposit in [0, 2999, 10001]:
        with pytest.raises(HTTPException):
            validate("services", dict(source.details, deposit_bps=deposit), "published", records(db))
    source.details = dict(source.details, deposit_bps=4000, interest_bps=500)
    db.commit()
    _, after = offer(db)
    assert before["revision"] != after["revision"]
    assert after["installment_quotes"]["6"]["down_payment"] == 400000
    assert after["installment_quotes"]["6"]["monthly_installment"] == 130000
    assert after["installment_quotes"]["6"]["total"] == 1180000
    assert TestClient(app).post("/internal/buses/quote", json=dict(service_id=before["id"], revision=before["revision"], months=6, passengers=[person()], extras=[])).status_code == 409


def test_approved_prices_are_scoped_to_period_and_legacy_twelve_month_rows_stay_legacy(db):
    source, _ = offer(db)
    legacy = dict(cash=1000000, travelers=1, seats=1, down=400000, monthly=100000)
    source.details = dict(source.details, final_quotes=[legacy, dict(legacy, months=3, monthly=240000)])
    db.commit()
    source, o = offer(db)
    assert o["installment_quotes"]["3"]["monthly_installment"] == 240000
    assert o["installment_quotes"]["6"]["monthly_installment"] == 158667
    assert source.details["final_quotes"][0] == legacy
    for invalid in [dict(legacy, months=6, down=299999), dict(legacy, months=6, down=1000001)]:
        with pytest.raises(HTTPException):
            validate("services", dict(source.details, final_quotes=[invalid]), "published", records(db))
    with pytest.raises(HTTPException):
        validate("services", dict(source.details, final_quotes=[dict(legacy, months=3)]*2), "published", records(db))


def test_plan_group_rounding_uses_actual_remaining_money_and_inquiry_keeps_term(db):
    source, o = offer(db)
    group = quote(o, source.details, [person(), person()], ["cash-extra"], 6)
    assert group["money"]["monthly_installment"] == 317333
    assert group["money"]["total"] == 2523998
    # Cash 5, rounded deposit 2 -> actual balance 3; six months at 6% is 1 per month.
    assert group_money(source.details, 5, 1, 1, months=6)["monthly_installment"] == 1
    source, inquiry = offer(db, "bus-inquiry")
    result = quote(inquiry, source.details, [person()], [], 9)
    assert result["money"] is None and result["months"] == 9
    assert all(value is None for value in inquiry["installment_quotes"].values())


def test_admin_preview_defaults_to_six_months_and_enforces_minimum_deposit(db):
    client = staff_client(db)
    page = client.get("/admin/buses/services?edit=bus-snapshot")
    assert re.search(r'name="preview_months" value="6" checked', page.text)
    assert 'name="deposit_bps" type="number" value="3000" min="3000"' in page.text
    assert 'data-bus-plan-quote="6"  aria-live=' in page.text
    assert "۱۵۸٬۶۶۷" in page.text
    token = re.search(r'name="csrf" value="([^"]+)"', page.text).group(1)
    response = client.post("/admin/buses/services/save", data=dict(csrf=token, title="کمتر از حد مجاز", status="draft", deposit_bps="۲۹۹۹"))
    assert response.status_code == 400


def test_migration_has_single_head_and_upgrades_temporary_database():
    from services.admin.initialize import initialize, verify_schema
    Base.metadata.drop_all(engine)
    initialize();verify_schema()
    from sqlalchemy import inspect
    assert "bus_details" in {c["name"] for c in inspect(engine).get_columns("travel_requests")}


def return_service(db, outbound_id="bus-snapshot", **changes):
    source, _ = offer(db, outbound_id)
    details = dict(deepcopy(source.details), origin=source.details["destination"], destination=source.details["origin"], boarding="", alighting="", departure="2030-01-15T10:00:00+03:30", arrival="2030-01-16T05:00:00+03:30", **changes)
    item = Catalog(id="bus-return", kind="bus-services", title="سرویس برگشت آزمایشی", status="published", details=details)
    db.add(item); db.commit()
    return offer(db, item.id)


@pytest.mark.parametrize("source_id", ["bus-snapshot", "bus-foreign"])
def test_round_trip_quote_and_atomic_request_snapshot(db, source_id):
    _, first = offer(db, source_id)
    back_source, back = return_service(db, source_id)
    passenger = person()
    if first["scope"] == "international": passenger.update(document_type="passport", document_number="A1234567", expiry="2031-01-01")
    data = dict(trip="round", service_id=first["id"], revision=first["revision"], return_service_id=back["id"], return_revision=back["revision"], months=9, passengers=[passenger], extras=[], return_extras=[])
    client = TestClient(app)
    response = client.post("/internal/buses/quote", json=data)
    assert response.status_code == 200, response.text
    priced = response.json()
    assert priced["return_quote"]["months"] == 9
    identifier = str(uuid4())
    db.add(WebsiteUser(id=identifier,email="round@example.invalid",name="آزمون",phone="09120000002",password_hash="unused-test-hash")); db.commit()
    headers = {"authorization":"Bearer "+os.environ["ADMIN_BRIDGE_SECRET"], "x-customer-id":identifier}
    data.update(quote_token=priced["token"],submission_key=str(uuid4()),seats=["1"] if first["inventory_mode"]=="snapshot" else [],return_seats=["4"] if back["inventory_mode"]=="snapshot" else [])
    # Changing only the return period/revision/seat must not create a partial outbound request.
    invalid = dict(data, return_revision="old")
    assert client.post("/internal/customer/bus-requests",json=invalid,headers=headers).status_code == 409
    if back["inventory_mode"] == "snapshot":
        assert client.post("/internal/customer/bus-requests",json=dict(data,return_seats=["2"]),headers=headers).status_code == 409
    if first["scope"] == "international":
        expired = dict(passenger, expiry="2030-01-12")
        assert client.post("/internal/customer/bus-requests",json=dict(data,passengers=[expired]),headers=headers).status_code == 400
    assert db.scalar(select(TravelRequest)) is None
    response = client.post("/internal/customer/bus-requests",json=data,headers=headers)
    assert response.status_code == 200, response.text
    assert client.post("/internal/customer/bus-requests",json=data,headers=headers).json() == response.json()
    item = db.get(TravelRequest,response.json()["id"])
    snapshot = deepcopy(item.bus_details)
    assert snapshot["trip"] == "round"
    assert snapshot["return_leg"]["offer"]["id"] == back["id"]
    assert snapshot["return_leg"]["quote"]["currency"] == back["currency"]
    if back["inventory_mode"] == "snapshot": assert snapshot["return_leg"]["passengers"][0]["seat"] == "4"
    back_source.details = dict(back_source.details,cash_price=2*back_source.details["cash_price"]); db.commit(); db.refresh(item)
    assert item.bus_details == snapshot
    assert client.post("/internal/buses/quote",json=data).status_code == 409
    # Both directions are visible to staff, using their immutable snapshots.
    staff=staff_client(db)
    page=staff.get("/admin/requests/"+item.id)
    assert page.status_code == 200, page.text
    assert "سرویس برگشت آزمایشی" in str(snapshot) and "برگشت" in page.text


def test_round_trip_rejects_wrong_route_time_missing_return_and_over_twenty(db):
    _, first=offer(db)
    source, back=return_service(db)
    client=TestClient(app)
    data=dict(trip="round",service_id=first["id"],revision=first["revision"],return_service_id=back["id"],return_revision=back["revision"],passengers=[person()],extras=[])
    assert client.post("/internal/buses/quote",json=dict(data,return_service_id=first["id"],return_revision=first["revision"])).status_code==400
    assert client.post("/internal/buses/quote",json=dict(data,return_service_id=None)).status_code==400
    for trip in ["one-way", "invalid", [], True]:
        assert client.post("/internal/buses/quote",json=dict(data,trip=trip)).status_code==400
    source.details=dict(source.details,departure="2030-01-10T23:30:00+03:30",arrival="2030-01-11T05:00:00+03:30");db.commit()
    _,back=offer(db,source.id)
    assert client.post("/internal/buses/quote",json=dict(data,return_revision=back["revision"])).status_code==400
    source,manual=offer(db,"bus-manual")
    source.details=dict(source.details,max_passengers=20);db.commit()
    source,manual=offer(db,"bus-manual")
    assert quote(manual,source.details,[person()]*20,[])["travelers"]==20
    with pytest.raises(HTTPException): quote(manual,source.details,[person()]*21,[])

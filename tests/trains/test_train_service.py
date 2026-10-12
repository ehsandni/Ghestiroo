"""Isolated rail integration/security tests; no live customer or supplier calls."""
import copy
import json
import os
import re
import sys
import tempfile
from pathlib import Path
from uuid import uuid4
import pytest
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
TEST_DIR=tempfile.TemporaryDirectory(prefix="ghestiroo-rail-tests-",ignore_cleanup_errors=True)
os.environ.update(ADMIN_DATABASE_URL="sqlite:///"+str(Path(TEST_DIR.name)/"test.db"),ADMIN_DATA_DIR=TEST_DIR.name,ADMIN_REQUIRE_POSTGRES="false",ADMIN_AUTO_MIGRATE="true",ADMIN_BOOTSTRAP_USER="traintest",ADMIN_BOOTSTRAP_PASSWORD="Train-test-only-Password-4689",ADMIN_BRIDGE_SECRET="train-test-only-bridge-secret-123456789")
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import select
from services.admin.app import app
from services.admin.db import SessionLocal,engine
from services.admin.models import Catalog,TravelRequest,WebsiteUser,Setting
from services.admin.train_rules import quote_journey,validate_train_record,public_offer
from services.admin.finance import simple_installment_quote
from fixtures import seed

@pytest.fixture(scope="module")
def client():
    with TestClient(app) as client:
        page=client.get("/admin/login")
        token=re.search(r'name="csrf" value="([^"]+)"',page.text).group(1)
        assert client.post("/admin/login",data={"csrf":token,"username":"traintest","password":"Train-test-only-Password-4689"},follow_redirects=False).status_code==303
        yield client
    engine.dispose();TEST_DIR.cleanup()

@pytest.fixture
def records(client):
    with SessionLocal.begin() as db:return seed(db,uuid4().hex[:12]+"-")

def selection(r,**kw):return {"legs":[r["out"].id],"counts":{"adults":1,"children":0,"infants":0,"infant_seats":0},"private":False,**kw}
def person(birth="1990-01-01",**kw):return {**dict(first_name="مسافر",last_name="آزمایشی",birth_date=birth,gender="female",nationality="IR",document_type="national_id",document_number="0123456789"),**kw}
def quote(r,**kw):
    with SessionLocal() as db:return quote_journey(db,selection(r,**kw))
def change(record,**kw):
    with SessionLocal.begin() as db:
        row=db.get(Catalog,record.id);row.details={**row.details,**kw}

def test_shared_rail_logo_upload_is_reused_and_updated(client, records):
    import io
    from PIL import Image
    buffer = io.BytesIO()
    Image.new("RGBA", (80, 40), (255, 0, 0, 0)).save(buffer, "PNG")
    token = re.search(r'name="csrf" value="([^"]+)"', client.get("/admin").text).group(1)
    with SessionLocal() as db:
        carrier = db.get(Catalog, records["carrier"].id)
        data = dict(csrf=token, id=carrier.id, version=carrier.version, title=carrier.title, status="published", transport="train")
    saved = client.post("/admin/catalog/airlines/save", data=data, files={"image":("logo.png", buffer.getvalue(), "image/png")}, follow_redirects=False)
    assert saved.status_code == 303, saved.text
    with SessionLocal() as db:
        offers = [public_offer(db, db.get(Catalog, records[key].id)) for key in ("out", "back")]
        logo = offers[0]["carrier"]["image"]
        assert logo and offers[1]["carrier"]["image"] == logo
        assert not db.get(Catalog, records["out"].id).details.get("image")
        carrier = db.get(Catalog, records["carrier"].id)
        data.update(version=carrier.version, title="نام جدید شرکت ریلی")
    response = client.get("/internal/public-files/" + logo)
    assert response.status_code == 200
    assert Image.open(io.BytesIO(response.content)).getpixel((0, 0))[3] == 0
    assert client.post("/admin/catalog/airlines/save", data=data, follow_redirects=False).status_code == 303
    with SessionLocal() as db:
        current = public_offer(db, db.get(Catalog, records["out"].id))["carrier"]
        assert current["title"] == data["title"] and current["image"] == logo
def account():
    identifier=str(uuid4())
    with SessionLocal.begin() as db:db.add(WebsiteUser(id=identifier,email=identifier+"@test.invalid",name="آزمون",phone="09"+str(int(uuid4().hex[:12],16))[:9],password_hash="test-only"))
    return {"Authorization":"Bearer "+os.environ["ADMIN_BRIDGE_SECRET"],"x-customer-id":identifier}
def intake(client,r,people=None,**kw):
    rows=people or [person()];data=selection(r,birth_dates=[p["birth_date"] for p in rows],**kw)
    result=client.post("/internal/trains/quote",json=data)
    assert result.status_code==200,result.text
    return {**data,"passengers":rows,"accepted_fingerprint":result.json()["fingerprint"],"submission_key":uuid4().hex}

@pytest.mark.parametrize("principal,down,monthly,total",[(1000000,300000,100333,1503996),(2000000,600000,200667,3008004),(15,5,2,29)])
def test_exact_simple_interest_round_half_up(principal,down,monthly,total):
    q=simple_installment_quote(principal,months=12)
    assert (q["down_payment"],q["monthly_installment"],q["total"])==(down,monthly,total)


@pytest.mark.parametrize("months,monthly,total",[(3,275333,1125999),(4,217000,1168000),(6,158667,1252002),(9,119778,1378002),(12,100333,1503996)])
def test_installment_period_prices_and_rounding(months,monthly,total):
    q=simple_installment_quote(1000000,months=months)
    assert (q["months"],q["down_payment"],q["monthly_installment"],q["total"])==(months,300000,monthly,total)
    assert q["total"]==q["down_payment"]+months*q["monthly_installment"]


@pytest.mark.parametrize("months",[0,1,5,18,True,"6",6.0,None])
def test_invalid_installment_period_is_rejected(records,months):
    with pytest.raises(HTTPException): quote(records,months=months)


def test_catalog_quotes_match_selected_journey_period(client,records):
    offer=next(o for o in client.get("/internal/trains").json()["offers"] if o["id"]==records["out"].id)
    assert offer["adult_quote"]["months"]==6
    for months in [3,4,6,9,12]:
        result=quote(records,months=months)
        assert result["months"]==months
        assert result["quote"]==offer["adult_quotes"][str(months)]
        assert result["legs"][0]["offer"]["adult_quote"]==result["quote"]
    assert quote(records,legs=[records["inquiry"].id],months=9)["months"]==9


def test_admin_default_period_flows_to_catalog_and_quote(client,records):
    page=client.get("/admin/settings")
    assert 'name="default_months"' in page.text
    token=re.search(r'name="csrf" value="([^"]+)"',page.text).group(1)
    assert client.get("/internal/trains").json()["default_months"]==6
    try:
        response=client.post("/admin/settings",data=dict(csrf=token,section="train_finance",default_months="9"),follow_redirects=False)
        assert response.status_code==303,response.text
        data=client.get("/internal/trains").json()
        assert data["default_months"]==9
        assert next(o for o in data["offers"] if o["id"]==records["out"].id)["adult_quote"]["months"]==9
        assert quote(records)["quote"]["months"]==9
        assert quote(records,months=4)["quote"]["months"]==4
        assert client.post("/admin/settings",data=dict(csrf=token,section="train_finance",default_months="5"),follow_redirects=False).status_code==400
    finally:
        with SessionLocal.begin() as db:
            item=db.get(Setting,"train_finance")
            if item: db.delete(item)


def test_period_tampering_requires_reconfirmation(client,records):
    payload=intake(client,records,months=6)
    headers=account()
    assert client.post("/internal/customer/train-requests",headers=headers,json={**payload,"months":12}).status_code==409
    response=client.post("/internal/customer/train-requests",headers=headers,json=payload)
    assert response.status_code==200,response.text
    with SessionLocal() as db:
        saved=db.get(TravelRequest,response.json()["id"]).train_details
        assert saved["months"]==6 and saved["quote"]["months"]==6

def test_combo_capacity_and_private_infant(records):
    counts=dict(adults=1,children=1,infants=1,infant_seats=0)
    normal=quote(records,counts=counts)
    private=quote(records,counts=counts,private=True)
    assert normal["legs"][0]["seats"]==2
    assert normal["quote"]["principal"]==3200000
    leg=private["legs"][0]
    assert (leg["seats"],leg["compartments"],leg["empty_places"],leg["reserved_places"])==(3,1,1,4)
    assert private["quote"]["principal"]==5650000

def test_multiple_compartments(records):
    q=quote(records,private=True,counts=dict(adults=5,children=0,infants=0,infant_seats=0))
    assert q["legs"][0]["compartments"]==2
    assert q["legs"][0]["empty_places"]==3
    change(records["out"],whole_compartments=1)
    with pytest.raises(HTTPException):quote(records,private=True,counts=dict(adults=5,children=0,infants=0,infant_seats=0))

@pytest.mark.parametrize("born,counts",[("2028-01-10",dict(adults=1,children=1,infants=0,infant_seats=0)),("2018-01-10",dict(adults=2,children=0,infants=0,infant_seats=0))])
def test_age_boundaries(records,born,counts,monkeypatch):
    monkeypatch.setattr("services.admin.train_rules.today",lambda:"2030-01-01")
    assert quote(records,counts=counts,birth_dates=["1990-01-01",born])["age_verified"]

def test_roundtrip_age_changes_and_reverse_route(records):
    q=quote(records,legs=[records["out"].id,records["back"].id],counts=dict(adults=1,children=1,infants=0,infant_seats=0),birth_dates=["1990-01-01","2018-01-12"])
    assert q["legs"][0]["groups"]==["adult","child"]
    assert q["legs"][1]["groups"]==["adult","adult"]
    assert q["quote"]["principal"]==7000000
    change(records["back"],origin_station=records["stations"]["qom"].id)
    with pytest.raises(HTTPException):quote(records,legs=[records["out"].id,records["back"].id])

def test_infant_becomes_child_on_return_uses_capacity(records,monkeypatch):
    monkeypatch.setattr("services.admin.train_rules.today",lambda:"2030-01-01")
    change(records["back"],capacity=1)
    with pytest.raises(HTTPException):quote(records,legs=[records["out"].id,records["back"].id],counts=dict(adults=1,children=0,infants=1,infant_seats=0),birth_dates=["1990-01-01","2028-01-12"])

def test_missing_tariff_inquiry_and_soldout(records):
    assert quote(records,legs=[records["inquiry"].id])["quote"] is None
    with pytest.raises(HTTPException):quote(records,legs=[records["sold"].id])
    change(records["out"],price_valid_until="2020-01-01")
    assert quote(records)["inquiry"]


def test_adult_only_can_publish_quote_and_submit_without_other_fares(client,records):
    change(records["out"],child_fare=0,infant_fare=0,infant_seat_fare=0)
    with SessionLocal() as db:
        row=db.get(Catalog,records["out"].id)
        values=dict(status="published")
        validate_train_record(db,"trains",row.details,values)
        offer=public_offer(db,row)
        assert offer["availability"]=="available"
        assert offer["adult_quote"]["principal"]==2000000
        assert offer["fare_available"]==dict(adults=True,children=False,infants=False,infant_seats=False)
    result=quote(records)
    assert not result["inquiry"] and result["quote"]["principal"]==2000000
    response=client.post("/internal/customer/train-requests",headers=account(),json=intake(client,records))
    assert response.status_code==200,response.text
    with SessionLocal() as db:
        saved=db.get(TravelRequest,response.json()["id"]).train_details
        assert not saved["inquiry"] and saved["quote"]["principal"]==2000000


@pytest.mark.parametrize("group,fare",[("children","child_fare"),("infants","infant_fare"),("infant_seats","infant_seat_fare")])
@pytest.mark.parametrize("missing",[0,None])
def test_only_selected_missing_fare_requires_inquiry(records,group,fare,missing):
    change(records["out"],**{fare:missing})
    assert not quote(records)["inquiry"]
    counts=dict(adults=1,children=0,infants=0,infant_seats=0)
    counts[group]=1
    result=quote(records,counts=counts)
    assert result["inquiry"] and result["quote"] is None
    change(records["out"],**{fare:100000})
    result=quote(records,counts=counts)
    assert not result["inquiry"] and result["quote"]["principal"]==2100000


def test_free_lap_infant_requires_explicit_confirmation(records):
    counts=dict(adults=1,children=0,infants=1,infant_seats=0)
    change(records["out"],infant_fare=0)
    assert quote(records,counts=counts)["inquiry"]
    change(records["out"],infant_free_confirmed=True)
    result=quote(records,counts=counts)
    assert not result["inquiry"] and result["quote"]["principal"]==2000000


def test_private_infant_checks_seat_fare_instead_of_unused_lap_fare(records):
    counts=dict(adults=1,children=0,infants=1,infant_seats=0)
    change(records["out"],infant_fare=0)
    assert not quote(records,counts=counts,private=True)["inquiry"]
    change(records["out"],infant_fare=200000,infant_seat_fare=0)
    assert not quote(records,counts=counts)["inquiry"]
    assert quote(records,counts=counts,private=True)["inquiry"]


def test_return_fares_follow_actual_age_on_each_leg(records,monkeypatch):
    monkeypatch.setattr("services.admin.train_rules.today",lambda:"2030-01-01")
    change(records["back"],child_fare=0)
    result=quote(records,legs=[records["out"].id,records["back"].id],counts=dict(adults=1,children=1,infants=0,infant_seats=0),birth_dates=["1990-01-01","2018-01-12"])
    assert not result["inquiry"] and result["quote"]["principal"]==7000000
    result=quote(records,legs=[records["out"].id,records["back"].id],counts=dict(adults=1,children=0,infants=1,infant_seats=0),birth_dates=["1990-01-01","2028-01-12"])
    assert result["legs"][1]["counts"]["children"]==1
    assert result["inquiry"] and result["quote"] is None


@pytest.mark.parametrize("patch",[{"adult_fare":0},{"tariff_confirmed":False},{"capacity_known":False},{"policy":""},{"availability":"on_request"}])
def test_adult_only_still_requires_complete_base_information(records,patch):
    change(records["out"],**patch)
    result=quote(records)
    assert result["inquiry"] and result["quote"] is None

def test_published_dependencies_and_drafts_hidden(client,records):
    data=client.get("/internal/trains").json()
    assert records["draft"].id not in [o["id"] for o in data["offers"]]
    with SessionLocal.begin() as db:db.get(Catalog,records["carrier"].id).status="archived"
    assert records["out"].id not in [o["id"] for o in client.get("/internal/trains").json()["offers"]]
    with pytest.raises(HTTPException):quote(records)

def test_extra_payment_is_explicit(records):
    q=quote(records,extras={records["out"].id:["meal"]})["quote"]
    assert (q["principal"],q["upfront_extras"],q["down_payment"])==(2000000,200000,800000)
    with pytest.raises(HTTPException):quote(records,extras={records["out"].id:["unknown"]})

@pytest.mark.parametrize("patch",[{"adults":True,"children":0,"infants":0,"infant_seats":0},{"adults":21,"children":0,"infants":0,"infant_seats":0},{"adults":0,"children":1,"infants":0,"infant_seats":0}])
def test_invalid_counts(records,patch):
    with pytest.raises(HTTPException):quote(records,counts=patch)

def test_car_transport_and_saloon_private_rejected(records):
    with pytest.raises(HTTPException):quote(records,car_transport=True)
    with SessionLocal() as db:
        saloon=db.scalar(select(Catalog).where(Catalog.kind=="train-vehicles",Catalog.title=="قطار سالنی · نمونه"))
        vehicle=saloon.id
    change(records["out"],vehicle=vehicle)
    with pytest.raises(HTTPException):quote(records,private=True)

def test_dates_and_draft_publish_validation(records):
    d=copy.deepcopy(records["out"].details)
    with SessionLocal() as db:
        validate_train_record(db,"trains",{},dict(status="draft"))
        with pytest.raises(HTTPException):validate_train_record(db,"trains",{**d,"arrival_date":"2030-01-09"},dict(status="published"))
        with pytest.raises(HTTPException):validate_train_record(db,"trains",{**d,"origin_station":d["destination_station"]},dict(status="published"))
        with pytest.raises(HTTPException):validate_train_record(db,"trains",{**d,"tariff_confirmed":False},dict(status="published"))
    assert quote(records)["legs"][0]["offer"]["days"]==1

def test_intake_auth_idempotency_and_immutable_snapshot(client,records):
    payload=intake(client,records);headers=account()
    assert client.post("/internal/customer/train-requests",json=payload).status_code==401
    first=client.post("/internal/customer/train-requests",json=payload,headers=headers)
    assert first.status_code==200,first.text
    assert client.post("/internal/customer/train-requests",json=payload,headers=headers).json()["id"]==first.json()["id"]
    change(records["out"],adult_fare=9000000)
    with SessionLocal() as db:assert db.get(TravelRequest,first.json()["id"]).train_details["quote"]["principal"]==2000000
    assert client.post("/internal/customer/train-requests",json={**payload,"submission_key":uuid4().hex},headers=headers).status_code==409
    assert client.post("/internal/customer/train-requests",json={**payload,"private":True},headers=headers).status_code==409

def test_foreign_domestic_and_document_validation(client,records):
    foreign=person(nationality="AF",document_type="passport",document_number="AB123456",expiry="2031-01-01",latin_first_name="Test",latin_last_name="Traveler")
    payload=intake(client,records,people=[foreign])
    assert client.post("/internal/customer/train-requests",headers=account(),json=payload).status_code==200
    payload=intake(client,records,people=[person(document_number="1111111111")])
    assert client.post("/internal/customer/train-requests",headers=account(),json=payload).status_code==400

def test_quota_gender_and_policy_version(client,records):
    change(records["out"],quota="women")
    payload=intake(client,records,people=[person(gender="male")])
    assert client.post("/internal/customer/train-requests",headers=account(),json=payload).status_code==400
    payload=intake(client,records)
    change(records["policy"],body="نسخه تازه شرایط")
    assert client.post("/internal/customer/train-requests",headers=account(),json=payload).status_code==409

def test_body_limits_and_malformed_payload(client):
    assert client.post("/internal/trains/quote",json=[]).status_code==400
    assert client.post("/internal/trains/quote",content="x"*65537,headers={"content-type":"application/json"}).status_code==413

def test_admin_forms_and_partial_draft(client):
    for kind in ("trains","train-stations","train-vehicles","train-policies","train-content"):
        page=client.get("/admin/catalog/"+kind)
        assert page.status_code==200,page.text
    page=client.get("/admin/catalog/trains")
    token=re.search(r'name="csrf" value="([^"]+)"',page.text).group(1)
    response=client.post("/admin/catalog/trains/save",data={"csrf":token,"title":"پیش‌نویس ناقص آزمون","status":"draft","availability":"on_request","quota":"general"},follow_redirects=False)
    assert response.status_code==303,response.text


def test_train_fields_do_not_change_other_catalog_definitions():
    from services.admin.catalog import CATALOG, defaults
    assert not any(f.get("rail_core") for f in CATALOG["tickets"]["fields"])
    assert defaults("train-policies")["deposit_bps"] == 3000
    assert defaults("train-policies")["interest_bps"] == 600


def test_unknown_age_policy_and_empty_fare_require_inquiry(records):
    change(records["out"],empty_fare_confirmed=False)
    assert quote(records,private=True)["quote"] is None
    change(records["out"],policy="")
    result=quote(records,birth_dates=["1990-01-01"])
    assert result["inquiry"] and not result["age_verified"]


def test_newly_enabled_seat_tariff_and_unknown_capacity_never_quote_zero(records):
    change(records["out"],infant_seat_fare=0)
    assert quote(records,counts=dict(adults=1,children=0,infants=0,infant_seats=1))["quote"] is None
    change(records["out"],infant_seat_fare=1000000,capacity_known=False)
    result=quote(records)
    assert result["inquiry"] and result["legs"][0]["offer"]["adult_quote"] is None


def test_dependency_revision_requires_reconfirmation(client,records):
    payload=intake(client,records)
    with SessionLocal.begin() as db:
        station=db.get(Catalog,records["stations"]["tehran"].id)
        station.details={**station.details,"image":"/images/destination-mashhad.jpg"}
    assert client.post("/internal/customer/train-requests",headers=account(),json=payload).status_code==409


@pytest.mark.parametrize("months",[3,4,6,9,12])
def test_rail_request_converts_to_existing_case_without_double_interest(client,records,months):
    from services.admin.models import Case, Policy
    from services.admin.journey import passenger_payload
    response=client.post("/internal/customer/train-requests",headers=account(),json=intake(client,records,months=months))
    assert response.status_code==200,response.text
    rid=response.json()["id"]
    with SessionLocal() as db:
        lead=db.get(TravelRequest,rid)
        customer_id=lead.customer_id
        q=lead.train_details["quote"]
        policy=db.scalar(select(Policy).where(Policy.months==q["months"])).id
    assert client.get("/admin/requests/"+rid).status_code==200
    page=client.get("/admin/cases?request="+rid)
    assert page.status_code==200,page.text
    assert 'value="'+str(q["total"])+'"' in page.text
    token=re.search(r'name="csrf" value="([^"]+)"',page.text).group(1)
    data=dict(csrf=token,request_id=rid,customer_id=customer_id,policy_id=policy,title="قطار آزمون",traveler_count=1,total=q["total"],down_payment=q["down_payment"],guarantee_amount=q["total"],fee=0,first_due="2030-02-01",terms="شرایط قطعی آزمون")
    assert client.post("/admin/cases",data={**data,"fee":1000},follow_redirects=False).status_code==400
    with SessionLocal() as db: wrong_policy=db.scalar(select(Policy).where(Policy.months==(12 if months!=12 else 6))).id
    assert client.post("/admin/cases",data={**data,"policy_id":wrong_policy},follow_redirects=False).status_code==400
    saved=client.post("/admin/cases",data=data,follow_redirects=False)
    assert saved.status_code==303,saved.text
    with SessionLocal() as db:
        case=db.get(Case,db.get(TravelRequest,rid).case_id)
        assert case.months==months and (case.total-case.down_payment)//months==q["monthly_installment"]
        assert case.travel_snapshot["train"]["quote"]==q
        assert passenger_payload(db,case)["passengers"][0]["document_number"]=="0123456789"

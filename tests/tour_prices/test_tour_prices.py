"""Workbook and purchase contracts in a disposable database; run as its own process."""
import io
import json
import os
import tempfile
from copy import deepcopy
from datetime import timedelta
from pathlib import Path
from uuid import uuid4

import pytest
from openpyxl import load_workbook

TEMP = tempfile.TemporaryDirectory(prefix="ghestiroo-tariff-test-", ignore_cleanup_errors=True)
BRIDGE = "tariff-test-only-bridge-secret-at-least-32-characters"
os.environ.update(ADMIN_DATABASE_URL="sqlite:///"+str(Path(TEMP.name)/"test.db"), ADMIN_DATA_DIR=TEMP.name,
                  ADMIN_REQUIRE_POSTGRES="false", ADMIN_AUTO_MIGRATE="false", ADMIN_BRIDGE_SECRET=BRIDGE,
                  WEBSITE_PROFILE_DIR=str(Path(TEMP.name)/"profiles"))
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import select
from services.admin.app import app
from services.admin.db import Base, SessionLocal, engine
from services.admin.models import Catalog, CatalogLink, Departure, ImportBatch, Staff, LoginSession, Policy, Setting, TravelRequest, WebsiteUser, Case, now
from services.admin.security import COOKIE, hash_token
from services.admin.occupancy_pricing import money, parts, aggregate, basket, MONEY_KEYS
from services.admin.persian_dates import departure_date
from services.admin.tour_price_import import TEMPLATE, COLUMNS
from services.admin.tour_rules import quote


@pytest.fixture
def client():
    assert Path(engine.url.database).resolve()==(Path(TEMP.name)/"test.db").resolve()
    with engine.connect() as db:
        db.exec_driver_sql("PRAGMA foreign_keys=OFF")
        Base.metadata.drop_all(db); Base.metadata.create_all(db); db.commit()
        db.exec_driver_sql("PRAGMA foreign_keys=ON")
    with SessionLocal.begin() as db:
        db.add_all([Catalog(id="hotel",kind="hotels",title="هتل آزمون",status="published",details={"scope":"international","room_offers":[{"nightly_price":888}]}),
                    Catalog(id="tour",kind="tours",title="تور آزمون",status="published",currency="EUR",details={"scope":"international","price_mode":"inquiry","nights":7,"transport":"flight","departures":[{"external_id":"D1","departure":"2030-01-10","return_date":"2030-01-17","capacity":9,"availability":"sold_out","booking_deadline":"2030-01-08"}]})])
        db.add_all(Policy(name=f"test {m}",months=m,terms="test",original_required=True) for m in (3,4,6,9,12))
    client=TestClient(app,follow_redirects=False)
    token,csrf=uuid4().hex,uuid4().hex
    with SessionLocal.begin() as db:
        staff=Staff(username="tarifftest",name="Test",role="owner",password_hash="unused")
        db.add(staff);db.flush()
        db.add(LoginSession(token_hash=hash_token(token),staff_id=staff.id,csrf=csrf,expires_at=now()+timedelta(hours=1)))
    client.cookies.set(COOKIE,token)
    client.csrf=csrf
    yield client
    client.close()


def row(**values):
    return {"departure_date":"2030-02-01","hotel_name":"  هتل   آزمون ","loc":"LARA","room":"Standard","service":"5* UALL","DBL":"€850","SGL":"€1000","CHD W BED":"€400","child no bed":"2000000","infant":"500000","flight per person":"10000000","flight child w bed":"8000000","EXTRA":"€600",**values}


def combined_setup(count=2):
    with SessionLocal.begin() as db:
        for i in range(count):
            db.add(Catalog(id=f"dest-{i}",kind="destinations",title=f"مقصد {i}",status="published",details={}))
            db.add(Catalog(id=f"combo-hotel-{i}",external_id=f"HTL-{i}",kind="hotels",title=f"هتل ترکیبی {i}",status="published",details={"scope":"international","destination":f"dest-{i}","stars":4}))
        tour=db.get(Catalog,"tour")
        tour.details={**tour.details,"nights":sum(3+i for i in range(count)),"itinerary":[{"title":f"اقامت {i}","stay_destination":f"dest-{i}","nights":3+i} for i in range(count)]}


def combined_workbook(count=2, change=None):
    from openpyxl import Workbook
    from services.admin.combined_tour_import import COLUMNS as columns
    book=Workbook(); sheet=book.active; sheet.title="قیمت تور"; sheet.append(list(columns))
    for i in range(count):
        values={**(row() if i==0 else {}),"hotel_id":f"HTL-{i}","hotel_name":"","service":"5* UALL","room":"" if i==0 else "Deluxe"}
        sheet.append([values.get(c,"") for c in columns])
    for key in MONEY_KEYS:
        column=next(i for i,c in enumerate(columns,1) if columns[c]==key)
        sheet.merge_cells(start_row=2,end_row=count+1,start_column=column,end_column=column)
    if change: change(sheet)
    data=io.BytesIO();book.save(data);book.close();return data.getvalue()


def combined_preview(client, count=2, change=None):
    response=client.post("/admin/imports/tour-prices/preview",data={"csrf":client.csrf,"tour_id":"tour","pricing_mode":"combined"},files={"file":("combination.xlsx",combined_workbook(count,change))})
    assert response.status_code==303,response.text
    identifier=response.headers["location"].split("batch=")[1]
    page=client.get(response.headers["location"])
    assert page.status_code==200,page.text
    return identifier,page


@pytest.mark.parametrize("count",[2,3])
def test_combined_one_price_all_stays_and_idempotent_reimport(client,count):
    from services.admin.dated_tours import configuration, hotel_tours, hotel_rate_map
    combined_setup(count)
    identifier,page=combined_preview(client,count)
    assert 'قیمت کل ترکیب برای هر نفر' in page.text
    assert 'Standard' in page.text and 'Deluxe' in page.text
    assert apply(client,identifier).status_code==303
    with SessionLocal() as db:
        assert db.get(ImportBatch,identifier).status=="applied"
        tour=db.get(Catalog,"tour"); rate=tour.details["dated_rates"][0]
        assert len(tour.details["dated_rates"])==1 and len(rate["stays"])==count
        assert len(tour.details["hotels"])==count
        assert all(db.get(CatalogLink,("tour","hotels",f"combo-hotel-{i}")) for i in range(count))
        config=configuration(db,tour)
        assert len(config["hotels"])==1 and len(config["hotels"][0]["stays"])==count
        option=config["hotels"][0]
        assert [s["nights"] for s in option["stays"]]==[3+i for i in range(count)]
        assert next(c for c in option["categories"] if c["group"]=="double")["components"]==[{"currency":"EUR","amount":"850"},{"currency":"IRT","amount":"10000000"}]
        assert len(hotel_tours(db,f"combo-hotel-{count-1}"))==1
        assert f"combo-hotel-{count-1}" in hotel_rate_map(db)
        result=quote(db,tour,{"departure_id":rate["departure_id"],"hotel_option_id":rate["external_id"],"travelers":2,"party":{"double":2},"installment_months":6})
        assert result["components"]==[{"currency":"EUR","amount":"1700"},{"currency":"IRT","amount":"20000000"}]
        assert len(result["hotel"]["stays"])==count
    again,_=combined_preview(client,count,lambda s:setattr(s['G2'],'value','€900'))
    apply(client,again)
    with SessionLocal() as db:
        assert db.get(ImportBatch,again).status=="applied"
        rates=db.get(Catalog,"tour").details["dated_rates"]
        assert len(rates)==1 and rates[0]["external_id"]==rate["external_id"] and rates[0]["double"]=="900 EUR"


@pytest.mark.parametrize('child_flight,expected_flight', [('115000000','115000000'), (None,'10000000'), (0,'0')])
def test_combined_foreign_child_without_bed_adds_child_flight_once(client,child_flight,expected_flight):
    combined_setup()
    def change(s): s['J2']='€200';s['M2']=child_flight;s['H2']=None
    identifier,_=combined_preview(client,change=change);apply(client,identifier)
    with SessionLocal() as db:
        rate=db.get(Catalog,'tour').details['dated_rates'][0]
        expected=[{'currency':'EUR','amount':'200'},{'currency':'IRT','amount':expected_flight}]
        assert aggregate(parts(rate,'child_no_bed'))==expected
        assert aggregate(parts(rate,'child_bed'))==[{'currency':'EUR','amount':'400'},{'currency':'IRT','amount':expected_flight}]
        assert parts(rate,'single') is None
        assert aggregate(parts(rate,'extra'))==[{'currency':'EUR','amount':'600'},{'currency':'IRT','amount':'10000000'}]
        from services.admin.dated_tours import configuration
        option=configuration(db,db.get(Catalog,'tour'))['hotels'][0]
        assert next(c for c in option['categories'] if c['group']=='child_no_bed')['components']==expected
        result=quote(db,db.get(Catalog,'tour'),{'departure_id':rate['departure_id'],'hotel_option_id':rate['external_id'],'travelers':2,'party':{'double':1,'child_no_bed':1},'installment_months':6})
        assert result['components']==[{'currency':'EUR','amount':'1050'},{'currency':'IRT','amount':str(10000000+int(expected_flight))}]


def test_combined_toman_child_without_bed_and_infant_remain_final(client):
    combined_setup()
    identifier,_=combined_preview(client);apply(client,identifier)
    with SessionLocal() as db:
        rate=db.get(Catalog,'tour').details['dated_rates'][0]
        assert aggregate(parts(rate,'child_no_bed'))==[{'currency':'IRT','amount':'2000000'}]
        assert aggregate(parts(rate,'infant'))==[{'currency':'IRT','amount':'500000'}]


@pytest.mark.parametrize('extra_flight,expected', [('143000000','143000000'), (None,'10000000'), (0,'0')])
def test_combined_extra_flight_import_configuration_and_quote(client,extra_flight,expected):
    combined_setup()
    def change(s):
        headers={c.value:c.column for c in s[1]}
        s.cell(2,headers['flight extra'],extra_flight)
    identifier,_=combined_preview(client,change=change);apply(client,identifier)
    with SessionLocal() as db:
        tour=db.get(Catalog,'tour');rate=tour.details['dated_rates'][0]
        expected_parts=[{'currency':'EUR','amount':'600'},{'currency':'IRT','amount':expected}]
        assert aggregate(parts(rate,'extra'))==expected_parts
        from services.admin.dated_tours import configuration
        option=configuration(db,tour)['hotels'][0]
        assert next(c for c in option['categories'] if c['group']=='extra')['components']==expected_parts
        result=quote(db,tour,{'departure_id':rate['departure_id'],'hotel_option_id':rate['external_id'],
                            'travelers':2,'party':{'double':1,'extra':1},'installment_months':6})
        assert result['components']==[{'currency':'EUR','amount':'1450'},
                                      {'currency':'IRT','amount':str(10000000+int(expected))}]
        # Toman EXTRA remains a final fare even when a separate flight was supplied.
        assert aggregate(parts({**rate,'extra':'2000000 IRT'},'extra'))==[{'currency':'IRT','amount':'2000000'}]


def test_extra_flight_rejects_invalid_and_foreign_domestic_fares(client):
    from services.admin.dated_tours import validate
    details=install(client)
    with SessionLocal() as db:
        details['dated_rates'][0]['flight_extra']='invalid'
        with pytest.raises(HTTPException): validate(db,details)
        details['dated_rates'][0]['flight_extra']='10 EUR'
        details['scope']='domestic'
        db.get(Catalog,'hotel').details={'scope':'domestic'}
        details['dated_rates'][0].update(double='100 IRT',single='',child_bed='',extra='',child_no_bed='',infant='',flight_adult='',flight_child='')
        with pytest.raises(HTTPException): validate(db,details)


@pytest.mark.parametrize('mutation', ['missing_id','unknown_id','wrong_order','different_date','bad_room','missing_nights','bad_total','duplicate_price','formula','mismatched_merge'])
def test_combined_invalid_package_never_partially_applies(client,mutation):
    combined_setup()
    def change(s):
        if mutation=='missing_id':s['A3']=''
        if mutation=='unknown_id':s['A3']='missing'
        if mutation=='wrong_order':s['A2']='HTL-1';s['A3']='HTL-0'
        if mutation=='different_date':s['B3']='2030-02-02'
        if mutation=='bad_room':s['E3']='X'*201
        if mutation=='duplicate_price':s.unmerge_cells('H2:H3');s['H3']='€1000'
        if mutation=='formula':s['G2']='=100+200'
        if mutation=='mismatched_merge':s.unmerge_cells('H2:H3');s.merge_cells('H2:H4')
    if mutation in {'missing_nights','bad_total'}:
        with SessionLocal.begin() as db:
            tour=db.get(Catalog,'tour');details=deepcopy(tour.details)
            if mutation=='missing_nights':details['itinerary'][1]['nights']=0
            else:details['departures'].append({'external_id':'existing','departure':'2030-02-01','return_date':'2030-02-09','capacity':5,'availability':'available'})
            tour.details=details
    identifier,_=combined_preview(client,change=change)
    with SessionLocal() as db:
        batch=db.get(ImportBatch,identifier)
        assert batch.status=='invalid' and batch.rows[0]['errors']
        assert not db.get(Catalog,'tour').details.get('dated_rates')
    assert apply(client,identifier).status_code==400


def test_combined_second_hotel_change_invalidates_preview_and_quote(client):
    combined_setup();identifier,_=combined_preview(client)
    with SessionLocal.begin() as db: db.get(Catalog,'combo-hotel-1').title='هتل تغییر کرده'
    apply(client,identifier)
    with SessionLocal() as db:
        assert db.get(ImportBatch,identifier).status=='invalid'
        assert not db.get(Catalog,'tour').details.get('dated_rates')
    identifier,_=combined_preview(client);apply(client,identifier)
    def get_quote():
        with SessionLocal() as db:
            tour=db.get(Catalog,'tour');rate=tour.details['dated_rates'][0]
            return quote(db,tour,{'departure_id':rate['departure_id'],'hotel_option_id':rate['external_id'],'travelers':1})
    before=get_quote()
    from types import SimpleNamespace
    from services.admin.booking_review import selection_source
    lead=SimpleNamespace(service='tour',tour_details=before,travelers=1)
    with SessionLocal() as db: reviewed=selection_source(db,lead)
    with SessionLocal.begin() as db: db.get(Catalog,'combo-hotel-1').details={**db.get(Catalog,'combo-hotel-1').details,'internal_note':'version change'}
    assert get_quote()['fingerprint']!=before['fingerprint']
    with SessionLocal() as db: assert selection_source(db,lead)!=reviewed


def test_combined_rooms_can_be_reviewed_and_hidden_payload_survives_tour_save(client):
    import html,re
    from services.admin.tour_price_import import revision
    combined_setup();identifier,page=combined_preview(client)
    with SessionLocal() as db: rev=revision(db.get(ImportBatch,identifier))
    result=client.post(f'/admin/imports/{identifier}/rooms',data={'csrf':client.csrf,'revision':rev,'room_2':'Premium','room_3':'Suite'})
    assert result.status_code==303,result.text
    apply(client,identifier)
    page=client.get('/admin/catalog/tours?edit=tour')
    assert page.status_code==200,page.text
    raw=re.search(r'name="dated_rates" value=\'([^\']*)\'',page.text).group(1)
    with SessionLocal() as db:
        tour=db.get(Catalog,'tour');d=deepcopy(tour.details);version=tour.version
    result=client.post('/admin/catalog/tours/save',data={'csrf':client.csrf,**tour_form(), 'id':'tour','version':version,'scope':'international','hotels':d['hotels'],'itinerary':json.dumps(d['itinerary']),'departures':json.dumps(d['departures']),'dated_rates':html.unescape(raw)},headers={'Accept':'application/json'})
    assert result.status_code==200,result.text
    with SessionLocal() as db:
        stays=db.get(Catalog,'tour').details['dated_rates'][0]['stays']
        assert [s['room'] for s in stays]==['Premium','Suite']


def test_combined_template_is_downloadable_but_empty_input_is_not_a_rate(client):
    response=client.get('/admin/imports/tour-prices/combined-template')
    assert response.status_code==200
    result=client.post('/admin/imports/tour-prices/preview',data={'csrf':client.csrf,'tour_id':'tour','pricing_mode':'combined'},files={'file':('empty.xlsx',response.content)})
    assert result.status_code==400 and 'قالب ترکیبی خالی است' in result.text


@pytest.mark.parametrize("status",["draft","archived"])
def test_combined_unpublished_member_hides_entire_package(client,status):
    from services.admin.dated_tours import configuration
    combined_setup();identifier,_=combined_preview(client);apply(client,identifier)
    with SessionLocal.begin() as db:db.get(Catalog,'combo-hotel-1').status=status
    with SessionLocal() as db:assert configuration(db,db.get(Catalog,'tour'))['hotels']==[]


def test_supplied_combined_template_accepts_filled_block_and_formatted_currency(client):
    from services.admin.combined_tour_import import TEMPLATE as combined_template
    combined_setup()
    book=load_workbook(combined_template);sheet=book["قیمت تور"]
    for key,value in {"A2":"HTL-0","A3":"HTL-1","B2":"2030-02-01","F2":"UALL","F3":"BB","G2":850,"L2":10000000}.items():
        sheet[key]=value
    sheet["G2"].number_format='[$€-2] #,##0'
    stream=io.BytesIO();book.save(stream);book.close()
    response=client.post('/admin/imports/tour-prices/preview',data={'csrf':client.csrf,'tour_id':'tour','pricing_mode':'combined'},files={'file':('combined.xlsx',stream.getvalue())})
    assert response.status_code==303,response.text
    identifier=response.headers['location'].split('batch=')[1]
    assert apply(client,identifier).status_code==303
    with SessionLocal() as db:
        assert db.get(ImportBatch,identifier).status=='applied'
        rate=db.get(Catalog,'tour').details['dated_rates'][0]
        assert rate['double']=='850 EUR' and rate['flight_adult']=='10000000 IRT'
        assert [s['room'] for s in rate['stays']]==['Standard','Standard']


def test_combined_purchase_preserves_all_stays_and_rejects_changed_itinerary(client):
    from services.admin.checkout import tour_quotes
    combined_setup();identifier,_=combined_preview(client);apply(client,identifier)
    uid=str(uuid4())
    with SessionLocal.begin() as db:
        db.add(Setting(key="exchange",value={"EUR":100000}))
        db.add(WebsiteUser(id=uid,email="combined@example.invalid",name="Test",phone="09120000001",password_hash="unused"))
        rate=db.get(Catalog,"tour").details["dated_rates"][0]
    headers={"Authorization":"Bearer "+BRIDGE,"x-customer-id":uid}
    params=dict(departure=rate["departure_id"],transport="priced-flight",hotel=rate["external_id"],months=6,travelers=1)
    response=client.get("/api/public/tours/tour/quote",params=params)
    assert response.status_code==200,response.text
    q=response.json()
    assert q["settlement"]["cash"]==95000000
    payload=dict(tour_id="tour",departure_id=params["departure"],transport_id="priced-flight",hotel_option_id=params["hotel"],installment_months=6,travelers=1,party=q["party"],accepted_fingerprint=q["fingerprint"],submission_key=uuid4().hex)
    response=client.post("/internal/customer/tour-requests",headers=headers,json=payload)
    assert response.status_code==200,response.text
    rid=response.json()["id"]
    assert "هتل ترکیبی 1" in client.get(f"/admin/requests/{rid}").text
    # Same departure/return dates and total nights must not hide a changed stay split.
    with SessionLocal() as db:
        tour=db.get(Catalog,"tour");changed=deepcopy(tour.details)
        changed["itinerary"][0]["nights"]=2;changed["itinerary"][1]["nights"]=5
        tour.details=changed
        with pytest.raises(HTTPException,match="انتخاب جدید مسافر"):
            tour_quotes(db,db.get(TravelRequest,rid))
        db.rollback()
    with SessionLocal() as db:version=db.get(TravelRequest,rid).version
    approved=client.post(f"/admin/requests/{rid}/availability",data=dict(csrf=client.csrf,version=version,decision="approved",note="Both hotels confirmed"))
    assert approved.status_code==303,approved.text
    checkout=client.get(f"/internal/customer/requests/{rid}/checkout",headers=headers).json()
    assert checkout["status"]=="ready",checkout
    assert len(checkout["details"]["tour"]["hotel"]["stays"])==2
    response=client.post(f"/internal/customer/requests/{rid}/confirm",headers=headers,data=dict(months=6,fingerprint=checkout["fingerprint"],accepted="yes"))
    assert response.status_code==200,response.text
    with SessionLocal() as db:
        case=db.get(Case,response.json()["case_id"])
        stays=case.travel_snapshot["tour"]["hotel"]["stays"]
        assert [s["hotel_id"] for s in stays]==["combo-hotel-0","combo-hotel-1"]
        assert [s["nights"] for s in stays]==[3,4]
        assert case.travel_snapshot["tour"]["settlement"]["cash"]==95000000
    page=client.get(f"/admin/cases/{response.json()['case_id']}")
    assert page.status_code==200 and "هتل ترکیبی 1" in page.text


def workbook(rows):
    book=load_workbook(TEMPLATE);sheet=book["قیمت تور"]
    for value in rows: sheet.append([value.get(c,"") for c in COLUMNS])
    data=io.BytesIO();book.save(data);book.close();return data.getvalue()


def preview(client,rows):
    response=client.post("/admin/imports/tour-prices/preview",data={"csrf":client.csrf,"tour_id":"tour"},files={"file":("rates.xlsx",workbook(rows))})
    assert response.status_code==303,response.text
    identifier=response.headers["location"].split("batch=")[1]
    page=client.get(response.headers["location"])
    assert page.status_code==200,page.text
    return identifier,page


def apply(client,identifier):
    return client.post(f"/admin/imports/{identifier}/apply",data={"csrf":client.csrf})


def install(client,rows=None):
    identifier,_=preview(client,rows or [row()])
    response=apply(client,identifier)
    assert response.status_code==303,response.text
    with SessionLocal() as db:
        batch=db.get(ImportBatch,identifier)
        assert batch.status=="applied",batch.rows
        return deepcopy(db.get(Catalog,"tour").details)


def tour_form(**changes):
    from services.admin.catalog import CATALOG
    return {**{field["key"]:field["options"][0][0] for field in CATALOG["tours"]["fields"] if field["type"]=="select"},
            "title":"تور آزمون فرم", "status":"draft", "nights":"7", "price_mode":"dated", **changes}


@pytest.mark.parametrize("scope", ["domestic", "international"])
@pytest.mark.parametrize("currency", ["IRT", "EUR", "USD"])
def test_flight_currency_is_independent_from_tour_scope(client,scope,currency):
    response=client.post("/admin/catalog/tours/save",data={"csrf":client.csrf,**tour_form(scope=scope,flight_price="250",flight_currency=currency,tour_rating="4")},headers={"Accept":"application/json"})
    assert response.status_code==200,response.text
    identifier=response.json()["redirect"].split("edit=")[1].split("&")[0]
    with SessionLocal() as db:
        tour=db.get(Catalog,identifier)
        assert tour.details["flight_currency"]==currency and tour.details["flight_price"]==250
        assert tour.details["tour_rating"]=="4" and tour.details["scope"]==scope


@pytest.mark.parametrize("rating", ["0", "6", "-1", "1.5", "invalid"])
def test_tour_rating_rejects_values_outside_one_to_five(client,rating):
    response=client.post("/admin/catalog/tours/save",data={"csrf":client.csrf,**tour_form(tour_rating=rating)},headers={"Accept":"application/json"})
    assert response.status_code==400,response.text
    assert response.json()["errors"][0]["field"]=="tour_rating"


def test_new_tours_start_with_excel_and_existing_tours_keep_their_mode(client):
    page=client.get("/admin/catalog/tours")
    assert page.status_code==200,page.text
    assert '<option value="dated" selected>' in page.text
    assert 'data-tour-manual-rooms hidden' in page.text
    assert 'ابتدا تور را ذخیره کنید' in page.text
    old=client.get("/admin/catalog/tours?edit=tour")
    assert old.status_code==200,old.text
    assert '<option value="inquiry" selected>' in old.text
    assert '<option value="EUR" selected>' in old.text  # Legacy flight currency follows its former base currency.
    assert 'data-tour-manual-rooms hidden' not in old.text


def test_excel_link_preselects_only_a_real_tour(client):
    page=client.get("/admin/imports?tour=tour")
    assert page.status_code==200,page.text
    assert 'value="tour" selected' in page.text
    assert 'value="tour" selected' not in client.get("/admin/imports?tour=hotel").text


def test_import_preserves_rating_and_separate_flight_currency_and_shows_read_only_rates(client):
    with SessionLocal.begin() as db:
        tour=db.get(Catalog,"tour"); tour.details={**tour.details,"tour_rating":"5","flight_currency":"USD","flight_price":250}
    details=install(client)
    assert details["tour_rating"]=="5" and details["flight_currency"]=="USD"
    assert money(details["dated_rates"][0]["flight_adult"])=={"amount":"10000000","currency":"IRT"}  # Unsuffixed Excel amounts remain toman.
    page=client.get("/admin/catalog/tours?edit=tour")
    assert page.status_code==200,page.text
    assert 'href="/admin/imports?tour=tour#tour-price-import"' in page.text
    assert 'مشاهده هتل‌ها و اتاق‌های خوانده‌شده از فایل' in page.text
    assert '۸۵۰ یورو' in page.text and '۱۰٬۰۰۰٬۰۰۰ تومان' in page.text
    assert 'data-tour-manual-rooms hidden' in page.text
    assert 'name="dated_rates"' in page.text


def test_invalid_flight_currency_is_a_field_error(client):
    response=client.post("/admin/catalog/tours/save",data={"csrf":client.csrf,**tour_form(flight_currency="TRY")},headers={"Accept":"application/json"})
    assert response.status_code==400,response.text
    assert response.json()["errors"][0]["field"]=="flight_currency"


def test_editing_tour_metadata_keeps_imported_room_and_flight_tariffs(client):
    import html
    import re
    details=install(client)
    page=client.get("/admin/catalog/tours?edit=tour")
    # Submit the exact hidden rate payload rendered by the new read-only section.
    raw=re.search(r'name="dated_rates" value=\'([^\']*)\'',page.text).group(1)
    rates=html.unescape(raw)
    with SessionLocal() as db: version=db.get(Catalog,"tour").version
    data=tour_form(id="tour",version=str(version),tour_rating="4",scope="international",currency="EUR",
                   title="عنوان ویرایش‌شده",dated_rates=rates,departures=json.dumps(details["departures"]),hotels=details["hotels"])
    response=client.post("/admin/catalog/tours/save",data={"csrf":client.csrf,**data},headers={"Accept":"application/json"})
    assert response.status_code==200,response.text
    with SessionLocal() as db:
        saved=db.get(Catalog,"tour")
        assert saved.title=="عنوان ویرایش‌شده" and saved.details["tour_rating"]=="4"
        assert saved.details["hotels"]==details["hotels"]
        assert [r["external_id"] for r in saved.details["dated_rates"]]==[r["external_id"] for r in details["dated_rates"]]
        for key in MONEY_KEYS:
            assert saved.details["dated_rates"][0][key]==details["dated_rates"][0][key]


def test_hotel_popup_uses_live_public_hotel_record_without_inventory(client):
    with SessionLocal.begin() as db:
        hotel=db.get(Catalog,"hotel")
        hotel.details={**hotel.details,"body":"Full hotel description","summary":"Short description","amenities":"Pool\nBeach","rules":"Hotel rules","refund_rules":"Cancellation rules","gallery":["photo-one","photo-two"],"check_in":"14:00","check_out":"12:00","address":"Hotel address","price_source":"PRIVATE-SUPPLIER","rooms_available":88,"private_notes":"PRIVATE-NOTES"}
    result=client.get("/internal/hotels/hotel/profile")
    assert result.status_code==200,result.text
    profile=result.json()
    assert profile["body"]=="Full hotel description" and profile["refund_rules"]=="Cancellation rules"
    assert profile["gallery"]==["photo-one","photo-two"] and profile["check_in"]=="14:00"
    assert "rooms_available" not in result.text and "room_offers" not in result.text and "PRIVATE" not in result.text
    with SessionLocal.begin() as db:
        hotel=db.get(Catalog,"hotel");hotel.details={**hotel.details,"body":"Updated description"}
    assert client.get("/internal/hotels/hotel/profile").json()["body"]=="Updated description"
    with SessionLocal.begin() as db: db.get(Catalog,"hotel").status="draft"
    assert client.get("/internal/hotels/hotel/profile").status_code==404


@pytest.mark.parametrize("value,expected",[("€۸۵۰.۵۰",("850.5","EUR")),("32,000,000",("32000000","IRT")),("0",("0","IRT")),("₺120",("120","TRY")),("$12.25",("12.25","USD"))])
def test_money(value,expected):
    result=money(value); assert (result["amount"],result["currency"])==expected


@pytest.mark.parametrize("value",["-1","1e4","1,23","1.5 IRT","$20 EUR",True,"=2+3","NaN","9000000000001"])
def test_invalid_money(value):
    with pytest.raises(HTTPException):money(value)


def test_dates_and_missing_zero():
    assert departure_date("۱۴۰۵/۰۵/۱۰")=="2026-08-01"
    assert departure_date("1403/12/30")=="2025-03-20"
    with pytest.raises(HTTPException):departure_date("1404/12/30")
    assert money("") is None and money("0")["amount"]=="0"


def test_tariff_rules():
    value=dict(double="€850",single="$950",extra="2000000",child_bed="€400",child_no_bed="1000000",infant="€50",flight_adult="10000000",flight_child="0")
    assert aggregate(parts(value,"double"))==[{"currency":"EUR","amount":"850"},{"currency":"IRT","amount":"10000000"}]
    assert aggregate(parts(value,"extra"))==[{"currency":"IRT","amount":"2000000"}]
    assert aggregate(parts(value,"child_no_bed"))==[{"currency":"IRT","amount":"1000000"}]
    assert aggregate(parts(value,"infant"))==[{"currency":"EUR","amount":"50"}]
    assert aggregate(parts(value,"child_bed"))[1]["amount"]=="0"
    value.update(extra="€600",child_no_bed="€100",flight_child="")
    assert aggregate(parts(value,"extra"))[1]["amount"]=="10000000"
    assert aggregate(parts(value,"child_no_bed"))[1]["amount"]=="10000000"
    assert parts(value,"double",nights=7)==parts(value,"double",nights=1)
    assert parts({},"extra") is None


def test_template_preview_apply_and_preservation(client):
    assert client.get("/admin/imports/tour-prices/template").content==TEMPLATE.read_bytes()
    identifier,page=preview(client,[row(),row(departure_date="2030-01-10",EXTRA="2000000")])
    assert "قیمت تور" in page.text and "EUR" in page.text
    with SessionLocal() as db:
        assert db.get(Catalog,"tour").details["price_mode"]=="inquiry"
        hotel_before=deepcopy(db.get(Catalog,"hotel").details)
    assert apply(client,identifier).status_code==303
    with SessionLocal() as db:
        tour=db.get(Catalog,"tour")
        assert tour.details["departures"][0]["availability"]=="sold_out"
        assert tour.details["departures"][0]["capacity"]==9
        assert tour.details["departures"][0]["booking_deadline"]=="2030-01-08"
        new=tour.details["departures"][1]
        assert (new["return_date"],new["capacity"],new["availability"])==("2030-02-08",0,"on_request")
        assert db.get(Catalog,"hotel").details==hotel_before
        assert len(tour.details["dated_rates"])==2
        assert db.get(CatalogLink,("tour","hotels","hotel"))
        assert db.scalar(select(Departure).where(Departure.tour_id=="tour"))
    assert apply(client,identifier).status_code==400
    # Re-import only this row: retain the other date and preserve the stable ID.
    details=install(client,[row(DBL="€900")])
    assert len(details["dated_rates"])==2
    assert details["dated_rates"][0]["double"]=="900 EUR"
    config=client.get("/api/public/tours/tour/configuration").json()
    assert config["mode"]=="dated" and len(config["departures"])==2
    assert config["departures"][0]["availability"]=="sold_out"
    assert all(d["capacity"] is None for d in config["departures"])
    hotels=client.get("/internal/hotels").json()
    assert hotels["items"][0]["tour_rates"][0]["categories"][0]["components"][0]["amount"]=="900"
    assert client.get("/admin/catalog/tours?edit=tour").status_code==200
    assert client.get("/admin/catalog/hotels?edit=hotel").status_code==200


@pytest.mark.parametrize("rows",[[row(hotel_name="missing")],[row(),row()],[row(DBL="=1+2")],[row(service="bad")],[row(DBL="")]])
def test_invalid_batches_never_apply(client,rows):
    identifier,_=preview(client,rows)
    with SessionLocal() as db: assert db.get(ImportBatch,identifier).status=="invalid"
    assert apply(client,identifier).status_code==400
    with SessionLocal() as db:assert db.get(Catalog,"tour").details["price_mode"]=="inquiry"


def test_stale_and_csrf(client):
    identifier,_=preview(client,[row()])
    assert client.post(f"/admin/imports/{identifier}/apply",data={"csrf":"wrong"}).status_code==403
    with SessionLocal.begin() as db: db.get(Catalog,"hotel").title="changed"
    assert apply(client,identifier).status_code==303
    with SessionLocal() as db:
        assert db.get(ImportBatch,identifier).status=="invalid"
        assert db.get(Catalog,"tour").details["price_mode"]=="inquiry"


def test_native_totals_fx_purchase_and_fixed_debt(client):
    details=install(client,[row(departure_date="2027-02-01")])
    selected=details["dated_rates"][0]
    party=dict(double=1,single=1,extra=0,child_bed=1,child_no_bed=1,infant=1)
    params=dict(departure=selected["departure_id"],transport="priced-flight",hotel=selected["external_id"],months=12,travelers=5,party=json.dumps(party),deposit_percent=50)
    response=client.get("/api/public/tours/tour/quote",params=params)
    assert response.status_code==200,response.text
    q=response.json();assert q["settlement"] is None and q["missing_rates"]==["EUR"]
    assert q["components"]==[{"currency":"EUR","amount":"2250"},{"currency":"IRT","amount":"30500000"}]
    with SessionLocal.begin() as db:
        db.add(Setting(key="exchange",value={"EUR":100000,"updated_at":now().isoformat()}))
        uid=str(uuid4());db.add(WebsiteUser(id=uid,email="test@example.invalid",name="test",phone="09120000000",password_hash="unused"))
    headers={"Authorization":"Bearer "+BRIDGE,"x-customer-id":uid}
    q=client.get("/api/public/tours/tour/quote",params=params).json()
    assert q["settlement"]["cash"]==255500000
    assert q["settlement"]["down_payment"]==127750000
    payload=dict(tour_id="tour",departure_id=params["departure"],transport_id="priced-flight",hotel_option_id=params["hotel"],installment_months=12,travelers=5,party=party,deposit_percent=50,accepted_fingerprint=q["fingerprint"],submission_key=uuid4().hex)
    r=client.post("/internal/customer/tour-requests",headers=headers,json=payload)
    assert r.status_code==200,r.text
    rid=r.json()["id"]
    assert client.get(f"/admin/requests/{rid}").status_code==200
    with SessionLocal() as db: version=db.get(TravelRequest,rid).version
    r=client.post(f"/admin/requests/{rid}/availability",data=dict(csrf=client.csrf,version=version,decision="approved",note="Supplier confirmed"))
    assert r.status_code==303,r.text
    url=f"/internal/customer/requests/{rid}/checkout"
    c=client.get(url,headers=headers,params={"deposit_percent":50}).json()
    assert c["status"]=="ready",c
    assert c["details"]["tour"]["party"]==party
    # A saved but disabled rate cannot fund a new purchase, even from an old quote.
    from services.admin.exchange import currency_cards
    with SessionLocal() as db:
        eur=next(rate for rate in currency_cards(db) if rate["currency"]=="EUR")
    disabled=client.post("/admin/pricing",data=dict(csrf=client.csrf,section="currency",currency="EUR",action="disable",revision=eur["revision"]),headers={"Accept":"application/json"})
    assert disabled.status_code==200,disabled.text
    blocked=client.get("/api/public/tours/tour/quote",params=params).json()
    assert blocked["settlement"] is None and blocked["missing_rates"]==["EUR"]
    old_accept=dict(months=12,fingerprint=c["fingerprint"],accepted="yes",deposit_percent=50)
    assert client.post(f"/internal/customer/requests/{rid}/confirm",headers=headers,data=old_accept).status_code==409
    enabled=client.post("/admin/pricing",data=dict(csrf=client.csrf,section="currency",currency="EUR",action="enable",revision=disabled.json()["currency"]["revision"]),headers={"Accept":"application/json"})
    assert enabled.status_code==200,enabled.text
    # Changed FX invalidates acceptance and requires the fresh amount/rate to be shown.
    with SessionLocal.begin() as db:db.get(Setting,"exchange").value={"EUR":110000,"updated_at":now().isoformat()}
    body=dict(months=12,fingerprint=c["fingerprint"],accepted="yes",deposit_percent=50)
    confirm=f"/internal/customer/requests/{rid}/confirm"
    assert client.post(confirm,headers=headers,data=body).status_code==409
    c=client.get(url,headers=headers,params={"deposit_percent":50}).json()
    body["fingerprint"]=c["fingerprint"]
    r=client.post(confirm,headers=headers,data=body);assert r.status_code==200,r.text
    case_id=r.json()["case_id"]
    from services.admin.journey import passenger_payload
    with SessionLocal() as db:
        case=db.get(Case,case_id);total=case.total
        initial=passenger_payload(db,case)
        assert [p["fare_group"] for p in initial["passengers"]]==["double","single","child_bed","child_no_bed","infant"]
        assert case.travel_snapshot["tour"]["exchange_rates"]["EUR"]["rate"]==110000
        eur=next(rate for rate in currency_cards(db) if rate["currency"]=="EUR")
    assert client.post("/admin/pricing",data=dict(csrf=client.csrf,section="currency",currency="EUR",action="disable",revision=eur["revision"]),headers={"Accept":"application/json"}).status_code==200
    with SessionLocal() as db:
        assert db.get(Case,case_id).total==total
        assert db.get(Case,case_id).travel_snapshot["tour"]["exchange_rates"]["EUR"]["rate"]==110000
    with SessionLocal.begin() as db:db.get(Setting,"exchange").value={"EUR":500000}
    with SessionLocal() as db:assert db.get(Case,case_id).total==total
    people=[dict(first_name="Test",last_name="Passenger",nationality="IR",gender="female",birth_date=born,
                 document_type="passport",document_number=f"TEST000{i}",expiry="2031-03-01",latin_first_name="Test",latin_last_name="Passenger",fare_group="double")
            for i,born in enumerate(["2000-01-01","2001-01-01","2022-01-01","2023-01-01","2025-03-01"])]
    wrong=deepcopy(people);wrong[2]["birth_date"]="2000-01-01"
    def send(passengers):
        return client.post(f"/internal/customer/cases/{case_id}/passengers",headers=headers,
            data={"revision":"0","passengers":json.dumps(passengers)},files={f"document_{i}":(f"test-{i}.pdf",b"%PDF-1.4\nSynthetic test document only","application/pdf") for i in range(5)})
    rejected=send(wrong)
    assert rejected.status_code==400 and "سن" in rejected.text
    accepted=send(people)
    assert accepted.status_code==200,accepted.text
    with SessionLocal() as db:
        case=db.get(Case,case_id)
        actual=passenger_payload(db,case)
        assert [p["fare_group"] for p in actual["passengers"]]==["double","single","child_bed","child_no_bed","infant"]
        assert actual["passengers"][2]["passenger_type"]=="child"
    page=client.get(f"/admin/cases/{case_id}")
    assert page.status_code==200 and "تعرفه مسافران و نرخ ارز هنگام خرید" in page.text


def test_dated_tour_money_input_keeps_exact_irt_amount_and_rejects_outside_bounds(client):
    details = install(client,[row(departure_date="2027-02-01")])
    selected = details["dated_rates"][0]
    with SessionLocal.begin() as db: db.add(Setting(key="exchange",value={"EUR":100_000}))
    params = dict(departure=selected["departure_id"],transport="priced-flight",hotel=selected["external_id"],months=6,travelers=1)
    base = client.get("/api/public/tours/tour/quote",params=params).json()
    cash = base["settlement"]["cash"]
    low, high = (cash*30+99)//100, cash*90//100
    for valid in (low,low+1,high):
        response=client.get("/api/public/tours/tour/quote",params={**params,"deposit_amount":valid})
        assert response.status_code==200,response.text
        result=response.json()
        assert result["deposit_amount"]==result["settlement"]["down_payment"]==valid
        assert result["settlement"]["total"]==valid+6*result["settlement"]["monthly_installment"]
    for invalid in (low-1,high+1):
        response=client.get("/api/public/tours/tour/quote",params={**params,"deposit_amount":invalid},headers={"Accept":"application/json"})
        assert response.status_code==400 and "تومان" in response.json()["detail"],response.text


def test_missing_groups_and_invalid_counts(client):
    details=install(client,[row(SGL="",EXTRA="",**{"CHD W BED":""})])
    rate=details["dated_rates"][0]
    with SessionLocal() as db:
        for party in ({"single":1},{"child_no_bed":1},{"double":True},{"double":10}):
            with pytest.raises(HTTPException):quote(db,db.get(Catalog,"tour"),dict(departure_id=rate["departure_id"],hotel_option_id=rate["external_id"],party=party))


def test_owner_legacy_workbook_optional_extra_and_default_standard_room(client):
    from openpyxl import Workbook
    with SessionLocal.begin() as db:
        hotel=db.get(Catalog,"hotel");hotel.details={**hotel.details,"room":"Double"}
    book=Workbook();sheet=book.active;sheet.title="قیمت تور"
    columns=[c for c in COLUMNS if c!="EXTRA"]
    sheet.append(columns)
    values=row(room="",service="24H ALL",SGL=1218,DBL="$840")
    sheet.append([values.get(c,"") for c in columns]);sheet.cell(2,columns.index("SGL")+1).number_format='[$$-2809]#,##0'
    stream=io.BytesIO();book.save(stream)
    response=client.post("/admin/imports/tour-prices/preview",data={"csrf":client.csrf,"tour_id":"tour"},files={"file":("legacy.xlsx",stream.getvalue())})
    assert response.status_code==303,response.text
    identifier=response.headers["location"].split("batch=")[1]
    with SessionLocal() as db:
        batch=db.get(ImportBatch,identifier)
        assert batch.status=="preview",batch.rows
        assert batch.rows[0]["values"]["room"]=="Standard"
    assert apply(client,identifier).status_code==303
    with SessionLocal() as db:
        assert db.get(Catalog,"tour").details["dated_rates"][0]["single"]=="1218 USD"
        assert db.get(Catalog,"tour").details["dated_rates"][0]["room"]=="Standard"
        assert db.get(Catalog,"hotel").details["room"]=="Double"


@pytest.mark.parametrize("blank", ["", " \t ", None])
def test_blank_excel_room_defaults_in_preview_storage_and_public_options(client, blank):
    identifier,page=preview(client,[row(room=blank,DBL="€180"),row(room="Deluxe Sea View",DBL="€240")])
    assert 'value="Standard"' in page.text
    with SessionLocal() as db:
        batch=db.get(ImportBatch,identifier)
        assert batch.status=="preview",batch.rows
        assert [r["values"]["room"] for r in batch.rows]==["Standard","Deluxe Sea View"]
        assert not db.get(Catalog,"tour").details.get("dated_rates")
    assert apply(client,identifier).status_code==303
    config=client.get("/api/public/tours/tour/configuration").json()
    assert {option["room"] for option in config["hotels"]}=={"Standard","Deluxe Sea View"}
    # Reimporting the same blank room updates Standard, without making another option.
    again,_=preview(client,[row(room=blank,DBL="€190")])
    assert apply(client,again).status_code==303
    with SessionLocal() as db:
        rates=db.get(Catalog,"tour").details["dated_rates"]
        assert {r["room"]:r["double"] for r in rates}=={"Standard":"190 EUR","Deluxe Sea View":"240 EUR"}


def test_workbook_without_room_column_uses_standard(client):
    from openpyxl import Workbook
    book=Workbook();sheet=book.active;sheet.title="قیمت تور"
    columns=[key for key in COLUMNS if key!="room"]
    sheet.append(columns)
    values=row()
    sheet.append([values.get(key,"") for key in columns])
    stream=io.BytesIO();book.save(stream);book.close()
    response=client.post("/admin/imports/tour-prices/preview",data={"csrf":client.csrf,"tour_id":"tour"},files={"file":("no-room.xlsx",stream.getvalue())})
    assert response.status_code==303,response.text
    identifier=response.headers["location"].split("batch=")[1]
    assert apply(client,identifier).status_code==303
    with SessionLocal() as db:
        assert db.get(Catalog,"tour").details["dated_rates"][0]["room"]=="Standard"


def review_rooms(client,identifier,rooms,revision=None):
    from services.admin.tour_price_import import revision as batch_revision
    with SessionLocal() as db:
        batch=db.get(ImportBatch,identifier)
        data={"csrf":client.csrf,"revision":revision if revision is not None else batch_revision(batch)}
        data.update({"room_"+str(row["row"]):room for row,room in zip(batch.rows,rooms)})
    return client.post(f"/admin/imports/{identifier}/rooms",data=data)


def test_admin_dated_preview_matches_public_monthly_quote_without_saving(client):
    details=install(client)
    with SessionLocal.begin() as db: db.add(Setting(key="exchange",value={"EUR":90000}))
    from services.admin.catalog import CATALOG
    fields={field["key"]:field for field in CATALOG["tours"]["fields"]}
    data={"csrf":client.csrf,"title":"پیش‌نمایش","currency":"EUR"}
    for key,value in details.items():
        if key not in fields: continue
        data[key]=json.dumps(value) if fields[key]["type"]=="repeat" else value
    rate=details["dated_rates"][0]
    totals=[]
    for months in (3,6,12):
        response=client.post("/admin/editor/preview/tours",data={**data,"preview_months":str(months),"preview_rate_id":rate["external_id"]})
        assert response.status_code==200,response.text
        result=response.json()
        assert result["ready"] and result["quote"],result
        public_response=client.get("/api/public/tours/tour/quote",params={"departure":rate["departure_id"],"transport":"priced-flight","hotel":rate["external_id"],"months":months,"travelers":1})
        assert public_response.status_code==200,public_response.text
        public=public_response.json()
        assert result["quote"]==public["settlement"]
        assert result["quote"]["currency"]=="IRT" and result["quote"]["months"]==months
        assert result["dated_rates"][0]["id"]==rate["external_id"]
        totals.append(result["quote"]["total"])
    assert totals[0]<totals[1]<totals[2]
    with SessionLocal.begin() as db: db.delete(db.get(Setting,"exchange"))
    missing=client.post("/admin/editor/preview/tours",data={**data,"preview_months":"6","preview_rate_id":rate["external_id"]}).json()
    assert missing["quote"] is None and "EUR" in missing["message"]
    with SessionLocal() as db: assert db.get(Catalog,"tour").details==details


def test_blank_rooms_review_separate_hotel_options_and_no_preview_catalog_writes(client):
    identifier,page=preview(client,[row(room="",service="UALL",DBL="€180"),row(room="",service="UALL",DBL="€240")])
    assert 'name="room_2"' in page.text and 'name="room_3"' in page.text
    assert apply(client,identifier).status_code==400
    assert review_rooms(client,identifier,["Standard","Deluxe"]).status_code==303
    with SessionLocal() as db:
        batch=db.get(ImportBatch,identifier)
        assert batch.status=="preview" and len({r["values"]["external_id"] for r in batch.rows})==2
        assert not db.get(Catalog,"tour").details.get("dated_rates")
    assert apply(client,identifier).status_code==303
    config=client.get("/api/public/tours/tour/configuration").json()
    assert {option["room"] for option in config["hotels"]}=={"Standard","Deluxe"}
    with SessionLocal() as db:
        rates=db.get(Catalog,"tour").details["dated_rates"]
        assert {r["room"]:r["double"] for r in rates}=={"Standard":"180 EUR","Deluxe":"240 EUR"}
    assert review_rooms(client,identifier,["Other","Room"]).status_code==400


def test_room_review_keeps_duplicates_invalid_and_rejects_stale_or_changed_catalog(client):
    from services.admin.tour_price_import import revision
    identifier,_=preview(client,[row(room=""),row(room="")])
    with SessionLocal() as db: old_revision=revision(db.get(ImportBatch,identifier))
    assert review_rooms(client,identifier,["Same","Same"]).status_code==303
    with SessionLocal() as db:
        batch=db.get(ImportBatch,identifier)
        assert batch.status=="invalid" and all(any("تکراری" in e for e in r["errors"]) for r in batch.rows)
    assert review_rooms(client,identifier,["Standard","Deluxe"],old_revision).status_code==400
    with SessionLocal.begin() as db:
        hotel=db.get(Catalog,"hotel");hotel.version+=1
    assert review_rooms(client,identifier,["Standard","Deluxe"]).status_code==400
    assert apply(client,identifier).status_code==400


def test_empty_price_file_error_is_next_to_price_form_and_keeps_tour(client):
    response=client.post("/admin/imports/tour-prices/preview",data={"csrf":client.csrf,"tour_id":"tour"},files={"file":("empty.xlsx",workbook([]))})
    assert response.status_code==400
    assert "فایل فقط سرستون دارد" in response.text
    assert response.text.index("فایل فقط سرستون دارد")<response.text.index("ورود گروهی هتل‌ها")
    assert 'value="tour" selected' in response.text
    with SessionLocal() as db:
        assert db.get(Catalog,"tour").details["price_mode"]=="inquiry"


def test_import_error_report_identifies_unknown_header_cells_and_escapes_input(client):
    book=load_workbook(io.BytesIO(workbook([row()])))
    sheet=book['قیمت تور']
    sheet['B1']='نام هتل'
    sheet['D1']='<script>alert(1)</script>'
    response=rate_upload(client,book)
    assert response.status_code==400
    assert 'data-import-errors="tour"' in response.text
    assert 'id="tour-file-issues"' in response.text
    assert 'مشاهده گزارش خطا' in response.text
    assert 'سلول B1' in response.text and 'سلول D1' in response.text
    assert 'شیت «قیمت تور»' in response.text and 'hotel_name' in response.text
    assert '<script>alert(1)</script>' not in response.text
    assert '&lt;script&gt;alert(1)&lt;/script&gt;' in response.text
    assert 'value="tour" selected' in response.text
    with SessionLocal() as db:
        assert not list(db.scalars(select(ImportBatch)))
        assert not db.get(Catalog,'tour').details.get('dated_rates')


def test_import_row_report_includes_sheet_cell_hotel_and_service_field(client):
    book=load_workbook(io.BytesIO(workbook([row(service=190)])))
    book['قیمت تور']['C2']='=[1]Sheet1!B2'
    response=rate_upload(client,book)
    assert response.status_code==303
    page=client.get(response.headers['location'])
    assert 'id="tour-rows-issues"' in page.text
    assert 'data-import-status="invalid"' in page.text
    assert 'ردیف ۲ Excel' in page.text
    assert 'سلول C2' in page.text and 'ستون loc' in page.text
    assert 'ستون service (خدمات)' in page.text and 'مقدار «190»' in page.text
    assert 'هتل   آزمون' in page.text
    assert 'تأیید و ثبت قیمت‌ها' not in page.text
    with SessionLocal() as db:
        assert not db.get(Catalog,'tour').details.get('dated_rates')


def rate_upload(client, book):
    stream=io.BytesIO();book.save(stream);book.close()
    return client.post("/admin/imports/tour-prices/preview",data={"csrf":client.csrf,"tour_id":"tour"},files={"file":("rates.xlsx",stream.getvalue())})


def test_tour_table_ignores_unlabelled_tail_with_visible_warning_and_no_price_changes(client):
    with SessionLocal.begin() as db:
        tour=db.get(Catalog,"tour");tour.details={**tour.details,"nights":6}
    book=load_workbook(io.BytesIO(workbook([row(DBL=180)])))
    sheet=book["قیمت تور"]
    sheet["F2"].number_format='[$$-2809]#,##0'
    for column in range(1630,16330): sheet.cell(12,column,"Copied note outside table")
    response=rate_upload(client,book)
    assert response.status_code==303,response.text
    identifier=response.headers["location"].split("batch=")[1]
    page=client.get(response.headers["location"])
    assert "بیرون از جدول" in page.text and "BJR12" in page.text
    with SessionLocal() as db:
        batch=db.get(ImportBatch,identifier)
        assert batch.status=="preview" and len(batch.rows)==1
        assert batch.rows[0]["row"]==2 and batch.rows[0]["values"]["double"]=="180 USD"
        assert "14700" in batch.rows[0]["warnings"][0]
        assert not db.get(Catalog,"tour").details.get("dated_rates")
    assert apply(client,identifier).status_code==303
    with SessionLocal() as db:
        assert db.get(Catalog,"tour").details["dated_rates"][0]["double"]=="180 USD"
        assert db.get(Catalog,"tour").details["departures"][-1]["return_date"]=="2030-02-07"
        assert db.get(ImportBatch,identifier).rows[0]["warnings"]


def test_tour_table_empty_formatted_tail_needs_no_warning(client):
    from openpyxl.styles import PatternFill
    book=load_workbook(io.BytesIO(workbook([row(service="UALL")])))
    book["قیمت تور"].cell(12,16329).fill=PatternFill("solid",fgColor="FFFF00")
    response=rate_upload(client,book)
    assert response.status_code==303,response.text
    identifier=response.headers["location"].split("batch=")[1]
    with SessionLocal() as db:
        batch=db.get(ImportBatch,identifier)
        assert batch.status=="preview" and len(batch.rows)==1
        assert batch.rows[0]["warnings"]==[]


def test_other_importers_keep_strict_header_validation():
    import asyncio
    from starlette.datastructures import UploadFile
    from services.admin.spreadsheets import read_sheets
    book=load_workbook(io.BytesIO(workbook([row()])))
    book["قیمت تور"].cell(12,100,"Outside table")
    stream=io.BytesIO();book.save(stream);book.close();stream.seek(0)
    upload=UploadFile(filename="rates.xlsx",file=stream)
    try:
        with pytest.raises(HTTPException,match="نام ستون‌ها"):
            asyncio.run(read_sheets(upload,locations=True))
    finally: stream.close()


@pytest.mark.parametrize("mutation,expected",[
    ("duplicate","نام ستون‌ها"),("internal_blank","نام ستون‌ها"),
    ("unknown","ستون‌های ناشناخته"),("formula","فرمول یا خطای Excel"),
    ("too_many","نام ستون‌ها"),
])
def test_tour_table_still_validates_real_headers_and_price_cells(client,mutation,expected):
    book=load_workbook(io.BytesIO(workbook([row()])))
    sheet=book["قیمت تور"]
    if mutation=="duplicate": sheet["N1"]="DBL"
    elif mutation=="internal_blank": sheet["D1"]=None
    elif mutation=="unknown": sheet["N1"]="DBLL"
    elif mutation=="formula": sheet["F2"]="=100+80"
    else: sheet.cell(1,81,"unexpected")
    response=rate_upload(client,book)
    if mutation=="formula":
        assert response.status_code==303,response.text
        page=client.get(response.headers["location"])
        assert expected in page.text
    else:
        assert response.status_code==400 and expected in response.text
    with SessionLocal() as db:
        assert not db.get(Catalog,"tour").details.get("dated_rates")


def test_import_validation_failure_returns_report_without_partial_save(client):
    identifier,_=preview(client,[row()])
    # A legacy inconsistent plan makes final validation fail after rates are built.
    with SessionLocal.begin() as db:
        tour=db.get(Catalog,"tour");tour.details={**tour.details,"deposit_percent":10}
    # Re-preview against the new version so the final domain validation is reached.
    identifier,_=preview(client,[row()])
    assert apply(client,identifier).status_code==303
    page=client.get("/admin/imports?batch="+identifier)
    assert page.status_code==200 and "۳۰ تا ۹۰" in page.text
    with SessionLocal() as db:
        assert db.get(Catalog,"tour").details["price_mode"]=="inquiry"
        assert db.get(ImportBatch,identifier).status=="invalid"
        assert not list(db.scalars(select(Departure)))


def test_dated_roundtrip_is_fixed_per_date_and_frozen_in_quote(client):
    install(client)
    with SessionLocal.begin() as db:
        db.add(Catalog(id="carrier",kind="airlines",title="شرکت پرواز نمونه",status="published",details={"transport":"flight","image":"/admin/files/logo"}))
        tour=db.get(Catalog,"tour");details=deepcopy(tour.details)
        details["origin"]="تهران";details["origin_airport"]="IKA"
        details["departures"][1].update(carrier_id="carrier",flight_number="TEST101",return_flight_number="TEST102",departure_time="04:45",return_departure_time="08:45",capacity=5,availability="available")
        tour.details=details
    config=client.get("/api/public/tours/tour/configuration").json()
    dep=next(d for d in config["departures"] if d["availability"]=="available")
    hotel=next(h for h in config["hotels"] if h["departure_id"]==dep["id"])
    assert dep["capacity"] is None
    assert dep["transport"]["outbound_number"]=="TEST101"
    assert dep["transport"]["carrier"]=="شرکت پرواز نمونه"
    params=dict(departure=dep["id"],hotel=hotel["id"],transport="priced-flight",months=6,travelers=1)
    response=client.get("/api/public/tours/tour/quote",params=params)
    assert response.status_code==200,response.text
    assert response.json()["transport"]==dep["transport"]
    assert client.get("/api/public/tours/tour/quote",params={**params,"transport":"other-flight"}).status_code==400
    assert client.get("/api/public/tours/tour/quote",params={**params,"travelers":6}).status_code==400


def test_more_than_200_hotel_tariffs_apply_atomically(client):
    rows=[row(room=f"Room {i}") for i in range(205)]
    details=install(client,rows)
    assert len(details["dated_rates"])==205
    response=client.get("/api/public/tours/tour/configuration")
    assert response.status_code==200 and len(response.json()["hotels"])==205


@pytest.mark.parametrize("fmt,expected",[('[$$-2809]#,##0','USD'),('[$€-2]\\ #,##0','EUR'),('[$-409]#,##0',''),('#,##0',''),('"₺" #,##0','TRY')])
def test_excel_currency_number_format(fmt,expected):
    from services.admin.spreadsheets import formatted_currency
    assert formatted_currency(fmt)==expected


def test_unique_single_character_hotel_match_but_not_ambiguous(client):
    identifier,_=preview(client,[row(hotel_name="هتل آزموx")])
    with SessionLocal() as db:
        batch=db.get(ImportBatch,identifier)
        assert batch.status=="preview"
        assert batch.rows[0]["hotel_id"]=="hotel" and "یک‌حرفی" in batch.rows[0]["warnings"][0]
    with SessionLocal.begin() as db:
        db.add(Catalog(id="other",kind="hotels",title="هتل آزموس",status="published",details={"scope":"international"}))
    identifier,_=preview(client,[row(hotel_name="هتل آزموx")])
    with SessionLocal() as db: assert db.get(ImportBatch,identifier).status=="invalid"


def test_explicit_tour_nights_define_new_return_but_never_multiply_prices(client):
    from services.admin.tour_price_import import prepare
    with SessionLocal.begin() as db:
        tour=db.get(Catalog,"tour")
        tour.details={**tour.details,"nights":6,"duration":99}
        parsed=prepare(db,tour.id,[row()])[0]
        assert not parsed["errors"]
        assert parsed["values"]["return_date"]=="2030-02-07"
        assert parsed["values"]["double"]=="850 EUR"
        assert parsed["prices"][0]["components"]==[{"currency":"EUR","amount":"850"},{"currency":"IRT","amount":"10000000"}]
        # Explicit existing return dates survive changing the tour's default nights.
        existing=prepare(db,tour.id,[row(departure_date="2030-01-10")])[0]
        assert not existing["errors"] and not existing["new_date"]
        assert "return_date" not in existing["values"]
        assert tour.details["departures"][0]["return_date"]=="2030-01-17"


@pytest.mark.parametrize("nights",[None,0,91,True])
def test_import_does_not_guess_nights_from_duration(client,nights):
    from services.admin.tour_price_import import prepare
    with SessionLocal.begin() as db:
        tour=db.get(Catalog,"tour");tour.details={**tour.details,"nights":nights,"duration":8}
        parsed=prepare(db,tour.id,[row()])[0]
        assert "تعداد شب اقامت تور" in parsed["errors"][0]
        assert tour.details["price_mode"]=="inquiry"

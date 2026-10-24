"""Real forms, migration and public API against a disposable database."""
import importlib
import io
import os
import re
import tempfile
from pathlib import Path

import pytest

TEMP = tempfile.TemporaryDirectory(prefix="ghestiroo-geo-", ignore_cleanup_errors=True)
os.environ.update(ADMIN_DATABASE_URL="sqlite:///"+str(Path(TEMP.name)/"geo.db"), ADMIN_DATA_DIR=TEMP.name,
                  ADMIN_REQUIRE_POSTGRES="false", ADMIN_AUTO_MIGRATE="true", ADMIN_SECURE_COOKIES="false",
                  WEBSITE_PROFILE_DIR=str(Path(TEMP.name)/"no-profiles"),
                  ADMIN_BOOTSTRAP_USER="geotest", ADMIN_BOOTSTRAP_PASSWORD="Geo-test-only-password-7285")
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import delete, select, text, create_engine
from sqlalchemy.exc import IntegrityError
from alembic.migration import MigrationContext
from alembic.operations import Operations
from services.admin.app import app
from services.admin.db import SessionLocal, engine
from services.admin.models import Catalog, CatalogLink, ManagedFile
from services.admin.storage import UPLOADS


@pytest.fixture(scope="module")
def browser():
    with TestClient(app, follow_redirects=False) as client:
        login=client.get("/admin/login")
        token=re.search(r'name="csrf" value="([^"]*)"', login.text).group(1)
        response=client.post("/admin/login", data=dict(username="geotest",password="Geo-test-only-password-7285",csrf=token))
        assert response.status_code==303
        yield client
    engine.dispose()
    TEMP.cleanup()


@pytest.fixture
def client(browser):
    with SessionLocal.begin() as db:
        db.execute(delete(CatalogLink))
        db.execute(delete(Catalog).where(Catalog.kind.in_(["countries","destinations"])))
    return browser


def save(client, kind, data, **kwargs):
    if kind in {"tours", "tickets"}:
        from services.admin.catalog import CATALOG
        data={**{f["key"]:f["options"][0][0] for f in CATALOG[kind]["fields"] if f["type"]=="select"}, **data}
    page=client.get("/admin/catalog/"+kind)
    assert page.status_code==200, page.text[:500]
    csrf=re.search(r'name="csrf" value="([^"]*)"', page.text).group(1)
    return client.post("/admin/catalog/"+kind+"/save", data={"csrf":csrf, **data}, headers={"accept":"application/json"}, **kwargs)


def country(client, title="ترکیه", code="TR", **extra):
    response=save(client,"countries",dict(title=title,flag=code,status="published",**extra))
    assert response.status_code==200, response.text
    return response.json()["redirect"].split("edit=")[1].split("&")[0]


def city(client, parent, title="استانبول", **extra):
    response=save(client,"destinations",dict(country=parent,title=title,status="published",**extra))
    assert response.status_code==200, response.text
    return response.json()["redirect"].split("edit=")[1].split("&")[0]


def record(identifier):
    with SessionLocal() as db:
        row=db.get(Catalog,identifier)
        return dict(id=row.id,title=row.title,flag=row.details.get("flag",""),country=row.details.get("country",""),status=row.status,sort_order=row.sort_order,version=row.version,details=row.details,external_id=row.external_id)


def test_country_defaults_uppercase_and_duplicate_guard(client):
    first=country(client,code="tr")
    second=country(client,"امارات","ae")
    assert record(first)["flag"]=="TR"
    assert [record(first)["sort_order"],record(second)["sort_order"]]==[1,2]
    for code in ["12","تR","ıR","T", "ABC", "tr"]:
        response=save(client,"countries",dict(title="دادهٔ آزمایشی",flag=code,status="draft"))
        assert response.status_code==400
        assert response.json()["errors"][0]["field"]=="flag"


def test_priority_collision_is_explicit_and_shifts_in_transaction(client):
    first=country(client)
    second=country(client,"امارات","AE")
    third=country(client,"عمان","OM")
    response=save(client,"countries",dict(title="ژاپن",flag="JP",status="draft",sort_order=2))
    assert response.status_code==400 and "امارات" in response.json()["detail"]
    assert record(second)["sort_order"]==2
    inserted=country(client,"ژاپن","JP",sort_order=2,insert_priority="on")
    assert [record(i)["sort_order"] for i in [first,inserted,second,third]]==[1,2,3,4]
    current=record(third)
    response=save(client,"countries",dict(id=third,version=current["version"],title=current["title"],flag="OM",status="published",sort_order=1,insert_priority="on"))
    assert response.status_code==200,response.text
    assert [record(i)["sort_order"] for i in [third,first,inserted,second]]==[1,2,3,4]
    stale=save(client,"countries",dict(id=second,version=1,title="نام قدیمی",flag="AE",status="published",sort_order=4))
    assert stale.status_code==409


def test_city_priorities_are_scoped_and_move_between_countries(client):
    tr=country(client)
    ae=country(client,"امارات","AE")
    ist=city(client,tr,airport="ist")
    ank=city(client,tr,"آنکارا",airport="ESB")
    dubai=city(client,ae,"دبی",airport="DXB")
    assert record(ist)["details"]["airport"]=="IST"
    assert [record(i)["sort_order"] for i in [ist,ank,dubai]]==[1,2,1]
    current=record(ank)
    response=save(client,"destinations",dict(id=ank,version=current["version"],title="آنکارا",country=ae,airport="ESB",status="published",sort_order=1,insert_priority="on"))
    assert response.status_code==200,response.text
    assert record(dubai)["sort_order"]==2 and record(ist)["sort_order"]==1
    assert record(ank)["country"]==ae


def test_invalid_codes_and_missing_country_are_field_errors(client):
    tr=country(client)
    for value in ["12A","ABCD","ıst","تست"]:
        response=save(client,"destinations",dict(title="مقصد",country=tr,airport=value,status="draft"))
        assert response.status_code==400 and response.json()["errors"][0]["field"]=="airport"
    response=save(client,"destinations",dict(title="مقصد",status="draft"))
    assert response.status_code==400 and response.json()["errors"][0]["field"]=="country"


@pytest.mark.parametrize("kind", ["tours", "tickets"])
def test_manual_airport_codes_round_trip_without_creating_a_destination(client, kind):
    response=save(client,kind,dict(title="آزمون ورود دستی",status="draft",origin="تهران",destination_text="استانبول",
                                  origin_airport="ika",destination_airport="saw",time="00:07",arrival="23:59"))
    assert response.status_code==200,response.text
    identifier=response.json()["redirect"].split("edit=")[1].split("&")[0]
    details=record(identifier)["details"]
    assert details["origin_airport"]=="IKA" and details["destination_airport"]=="SAW"
    if kind=="tickets": assert details["time"]=="00:07" and details["arrival"]=="23:59"
    with SessionLocal() as db:
        assert not db.scalars(select(Catalog).where(Catalog.kind=="destinations")).all()
    page=client.get("/admin/catalog/"+kind+"?edit="+identifier)
    assert page.status_code==200
    assert page.text.count('data-airport-control')==2
    assert 'name="origin_airport" value="IKA" type="text"' in page.text
    assert 'aria-label="کد فرودگاه' in page.text and 'ورود دستی' in page.text


@pytest.mark.parametrize("kind", ["tours", "tickets"])
@pytest.mark.parametrize("code", ["ıka", "İST", "۱۲۳", "A1B", "تهر", "ABCD", "AB"])
def test_manual_airport_codes_reject_non_ascii_and_wrong_length(client, kind, code):
    response=save(client,kind,dict(title="داده آزمایشی",status="draft",origin="تهران",destination_text="استانبول",origin_airport=code))
    assert response.status_code==400,response.text
    assert response.json()["errors"][0]["field"]=="origin_airport"


def test_destination_has_separate_manual_code_and_dropdown(client):
    tr=country(client)
    identifier=city(client,tr,airport="saw")
    page=client.get("/admin/catalog/destinations?edit="+identifier)
    assert page.status_code==200
    assert page.text.count('data-airport-control')==1
    assert 'name="airport" value="SAW" type="text"' in page.text
    assert 'data-airport-picker' in page.text


def test_tour_repeated_times_round_trip_and_errors_identify_column(client):
    import json
    data=dict(title="آزمون ساعت نوبت",status="draft",departures=json.dumps([
        dict(external_id="time-test",departure="2030-01-10",departure_time="00:07",arrival_time="23:59")]))
    response=save(client,"tours",data)
    assert response.status_code==200,response.text
    identifier=response.json()["redirect"].split("edit=")[1].split("&")[0]
    row=record(identifier)["details"]["departures"][0]
    assert row["departure_time"]=="00:07" and row["arrival_time"]=="23:59"
    data["departures"]=json.dumps([dict(external_id="bad-time",departure="2030-01-10",departure_time="24:01")])
    response=save(client,"tours",data)
    assert response.status_code==400
    error=response.json()["errors"][0]
    assert (error["field"],error["row"],error["column"])==("departures",0,"departure_time")


def test_draft_archive_and_parent_publication_are_real(client):
    tr=country(client)
    ist=city(client,tr,featured="on",summary="خلاصه",body="متن کامل",alt="نمای استانبول")
    draft=save(client,"countries",dict(title="ژاپن",flag="JP",status="draft"))
    jp=draft.json()["redirect"].split("edit=")[1].split("&")[0]
    response=save(client,"destinations",dict(title="توکیو",country=jp,status="published"))
    assert response.status_code==400 and response.json()["errors"][0]["field"]=="country"
    assert [r["id"] for r in client.get("/internal/published/countries").json()]==[tr]
    assert client.get("/internal/published/destinations").json()[0]["details"]["featured"] is True
    current=record(tr)
    response=save(client,"countries",dict(id=tr,version=current["version"],title="ترکیه",flag="TR",status="archived",sort_order=1))
    assert response.status_code==200
    assert client.get("/internal/published/destinations").json()==[]
    assert "بایگانی" in client.get("/admin/catalog/countries").text
    assert record(ist)["status"]=="published"  # Parent state never destroys child data.


def test_uploads_convert_remove_and_preserve_independent_images(client):
    raw=io.BytesIO(); Image.new("RGB",(24,16),"blue").save(raw,"PNG")
    response=save(client,"countries",dict(title="ترکیه",flag="TR",status="published"),files={"image":("card.png",raw.getvalue(),"image/png"),"flag_image":("flag.png",raw.getvalue(),"image/png")})
    assert response.status_code==200,response.text
    identifier=response.json()["redirect"].split("edit=")[1].split("&")[0]
    before=record(identifier)
    for key in ["image","flag_image"]:
        media=client.get("/internal/public-files/"+before["details"][key])
        assert media.status_code==200 and media.headers["content-type"]=="image/webp"
        assert Image.open(io.BytesIO(media.content)).format=="WEBP"
    response=save(client,"countries",dict(id=identifier,version=before["version"],title="ترکیه",flag="TR",status="published",sort_order=1,remove_flag_image="on"))
    assert response.status_code==200
    after=record(identifier)
    assert "flag_image" not in after["details"] and after["details"]["image"]==before["details"]["image"]
    assert client.get("/internal/public-files/"+before["details"]["flag_image"]).status_code==404


def test_fragment_filters_all_statuses_without_editor_or_preview(client):
    tr=country(client)
    ae=country(client,"امارات","AE")
    city(client,tr)
    city(client,ae,"دبی")
    page=client.get("/admin/catalog/destinations").text
    assert 'data-travel-editor' not in page and 'data-preview' not in page
    assert 'data-geo-filter' in page and 'data-geo-upload' in page
    fragment=client.get("/admin/catalog/destinations",params=dict(country=tr,partial="list"))
    assert fragment.status_code==200
    assert "استانبول" in fragment.text and "دبی" not in fragment.text
    assert "<html" not in fragment.text and "geo-form" not in fragment.text
    assert 'name="csrf" value=""' not in fragment.text


def test_failed_html_form_preserves_text_and_selected_country(client):
    tr=country(client)
    page=client.get("/admin/catalog/destinations")
    csrf=re.search(r'name="csrf" value="([^"]*)"',page.text).group(1)
    response=client.post("/admin/catalog/destinations/save",data=dict(csrf=csrf,country=tr,title="نام حفظ‌شده",summary="شرح حفظ‌شده",airport="12",status="draft"))
    assert response.status_code==400
    assert 'value="نام حفظ‌شده"' in response.text and 'value="شرح حفظ‌شده"' in response.text
    assert re.search(f'value="{tr}"\\s+selected', response.text)


def test_edit_preserves_legacy_links_and_gallery(client):
    tr=country(client)
    with SessionLocal.begin() as db:
        row=db.get(Catalog,tr); row.external_id="legacy-country"; row.details={**row.details,"gallery":["legacy-photo"],"custom_note":"keep"}
    before=record(tr)
    response=save(client,"countries",dict(id=tr,version=before["version"],title="ترکیه",flag="TR",sort_order=1,status="published"))
    assert response.status_code==200
    after=record(tr)
    assert after["external_id"]=="legacy-country" and after["details"]["gallery"]==["legacy-photo"]
    assert after["details"]["custom_note"]=="keep"


def test_migration_repairs_legacy_duplicates_and_enforces_scoped_unique_indexes(monkeypatch):
    migration=importlib.import_module("services.admin.migrations.versions.20261021_geo_priorities")
    scratch=create_engine("sqlite://")
    with scratch.begin() as db:
        db.execute(text("CREATE TABLE travel_records (id TEXT PRIMARY KEY, kind TEXT, sort_order INTEGER, details JSON, created_at TEXT, version INTEGER)"))
        for identifier,kind,parent in [("c1","countries",""),("c2","countries",""),("d1","destinations","c1"),("d2","destinations","c1"),("d3","destinations","c2")]:
            db.execute(text("INSERT INTO travel_records VALUES (:id,:kind,0,json_object('country',:parent),'2026-10-21',1)"),dict(id=identifier,kind=kind,parent=parent))
        monkeypatch.setattr(migration,"op",Operations(MigrationContext.configure(db)))
        migration.upgrade()
        rows=dict(db.execute(text("SELECT id, sort_order FROM travel_records")).all())
        assert rows==dict(c1=1,c2=2,d1=1,d2=2,d3=1)
        with pytest.raises(IntegrityError):
            db.execute(text("UPDATE travel_records SET sort_order=1 WHERE id='c2'"))
    scratch.dispose()

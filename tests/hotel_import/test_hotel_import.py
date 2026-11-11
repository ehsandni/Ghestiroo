"""Real admin endpoints, isolated SQLite database; never uses personal data."""
import io
import os
import re
import tempfile
from pathlib import Path

import pytest
from openpyxl import load_workbook, Workbook

TEMP = tempfile.TemporaryDirectory(prefix="ghestiroo-hotel-import-", ignore_cleanup_errors=True)
os.environ.update(ADMIN_DATABASE_URL="sqlite:///"+str(Path(TEMP.name)/"test.db"), ADMIN_DATA_DIR=TEMP.name,
                  ADMIN_REQUIRE_POSTGRES="false", ADMIN_AUTO_MIGRATE="true", ADMIN_BRIDGE_SECRET="import-test-bridge-secret-"+"0"*32,
                  WEBSITE_PROFILE_DIR=str(Path(TEMP.name)/"no-profiles"), ADMIN_SECURE_COOKIES="false",
                  ADMIN_BOOTSTRAP_USER="importtest", ADMIN_BOOTSTRAP_PASSWORD="Import-test-only-password-9187")

from fastapi.testclient import TestClient
from sqlalchemy import select, func
from services.admin.app import app
from services.admin.db import SessionLocal, engine
from services.admin.models import Catalog, ImportBatch, Activity, Staff
from services.admin.hotel_import import TEMPLATE, COLUMNS
from fastapi import HTTPException


def csrf(response):
    return re.search(r'name="csrf" value="([^"]+)"', response.text).group(1)


@pytest.fixture(scope="module")
def client():
    with TestClient(app, follow_redirects=False) as client:
        login = client.get("/admin/login")
        assert client.post("/admin/login", data=dict(csrf=csrf(login), username="importtest", password="Import-test-only-password-9187")).status_code == 303
        with SessionLocal.begin() as db:
            db.add_all([
                Catalog(id="country-ir", kind="countries", title="ایران", details={"flag":"IR"}, status="published", sort_order=1),
                Catalog(id="country-tr", kind="countries", title="ترکیه", details={"flag":"TR"}, status="published", sort_order=2),
            ])
            db.flush()
            db.add_all([
                Catalog(id="dest-tehran", kind="destinations", title="تهران", details={"country":"country-ir", "province":"تهران"}, status="published"),
                Catalog(id="dest-istanbul", kind="destinations", title="استانبول", details={"country":"country-tr"}, status="published"),
            ])
        yield client
    engine.dispose(); TEMP.cleanup()


def workbook(rows, *, blank_row=False):
    book = load_workbook(TEMPLATE)
    sheet = book["Hotels"]; sheet.delete_rows(2, sheet.max_row)
    if blank_row: sheet.append([None]*18)
    for row in rows: sheet.append([row.get(column, "") for column in COLUMNS])
    stream = io.BytesIO(); book.save(stream)
    return stream.getvalue()


def hotel(identifier="HTL-test", **kwargs):
    return {"شناسه هتل":identifier, "نام هتل":"هتل آزمایشی "+identifier, "مقصد":"تهران", "شهر":"تهران",
            "آدرس":"آدرس آزمایشی", "تعداد ستاره":5, "درجه خدمات":"لوکس", "نوع خدمات":"BB", "وضعیت":"منتشرشده",
            "پرفروش":True, "امکانات":"استخر|وای‌فای", "یادداشت":"PRIVATE-IMPORT-NOTE", **kwargs}


def preview(client, rows=None, *, content=None, blank_row=False):
    page = client.get("/admin/imports")
    response = client.post("/admin/imports/preview", data=dict(csrf=csrf(page), kind="hotels"),
                           files={"file":("hotels.xlsx", content if content is not None else workbook(rows, blank_row=blank_row), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")})
    assert response.status_code == 303, response.text
    identifier = response.headers["location"].split("batch=")[1]
    page = client.get(response.headers["location"])
    assert page.status_code == 200, page.text
    return identifier, page


def apply(client, identifier, page):
    return client.post(f"/admin/imports/{identifier}/apply", data=dict(csrf=csrf(page)))


def record(identifier):
    with SessionLocal() as db:
        return db.scalar(select(Catalog).where(Catalog.kind=="hotels", Catalog.external_id==identifier))


def test_exact_template_download_and_guide(client):
    response = client.get("/admin/imports/template/hotels")
    assert response.status_code == 200 and response.content == TEMPLATE.read_bytes()
    page = client.get("/admin/imports")
    assert "ورود گروهی هتل‌ها" in page.text and "قوانین استرداد" in page.text
    assert "اتصال فایل قیمت تور با نام هتل" in page.text
    book = load_workbook(io.BytesIO(client.get("/admin/imports/template/hotels?format=advanced").content))
    assert "Data" in book.sheetnames and "room_offers" in book.sheetnames


def test_preview_no_writes_apply_counts_mapping_private_note_and_replay(client):
    identifier, page = preview(client, [hotel("HTL-domestic"), hotel("HTL-foreign", **{"مقصد":"استانبول", "شهر":"استانبول"})])
    assert record("HTL-domestic") is None and record("HTL-foreign") is None
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(Activity).where(Activity.action=="catalog.saved")) == 0
    response = apply(client, identifier, page)
    assert response.status_code == 303
    result = client.get(response.headers["location"])
    assert "هتل اضافه شد" in result.text and "نتیجه ثبت هتل‌ها" in result.text
    domestic, foreign = record("HTL-domestic"), record("HTL-foreign")
    assert domestic.details["scope"] == "domestic" and domestic.details["province"] == "تهران"
    assert foreign.details["scope"] == "international" and foreign.details["country"] == "country-tr"
    assert domestic.details["featured"] is True and domestic.details["amenities"] == "استخر\nوای‌فای"
    assert domestic.details["service_grade"] == "لوکس"
    assert "PRIVATE-IMPORT-NOTE" not in client.get("/internal/hotels").text
    assert apply(client, identifier, result).status_code == 400


def test_update_preserves_prices_rooms_images_and_identity(client):
    before = record("HTL-domestic")
    with SessionLocal.begin() as db:
        item=db.get(Catalog,before.id)
        item.price=123456
        item.details={**item.details,"image":"uploaded-image-id","gallery":["uploaded-gallery-id"],"rates":[dict(external_id="legacy",starts="2030-01-01",ends="2030-02-01",amount=555,currency="IRT")],
                      "room_offers":[dict(external_id="suite",room="اتاق موجود",occupancy=2,rooms_available=0,starts="2030-01-01",ends="2030-02-01",nightly_price=0,currency="IRT",availability="on_request")]}
    identifier,page=preview(client,[hotel("HTL-domestic", **{"نام هتل":"نام تازه", "پرفروش":False})])
    assert "به‌روزرسانی هتل موجود" in page.text
    assert apply(client,identifier,page).status_code==303
    after=record("HTL-domestic")
    assert after.id==before.id and after.price==123456 and after.title=="نام تازه"
    assert after.details["image"]=="uploaded-image-id" and after.details["gallery"]==["uploaded-gallery-id"]
    assert after.details["rates"][0]["amount"]==555 and after.details["featured"] is False
    assert after.details["room_offers"][0]["external_id"]=="suite" and after.details["room_offers"][0]["room"]=="اتاق موجود"


@pytest.mark.parametrize("changes,expected", [
    ({"تعداد ستاره":6},"تعداد ستاره"), ({"پرفروش":"yes"},"پرفروش"),
    ({"وضعیت":"فعال"},"وضعیت"), ({"نوع خدمات":"BAD"},"نوع خدمات"),
    ({"مقصد":"ناموجود"},"مقصد"),
    ({"نام هتل":"=1+1"},"فرمول"), ({"نام هتل":""},"نام هتل"),
])
def test_row_errors_block_entire_batch(client, changes, expected):
    identifier,page=preview(client,[hotel("HTL-invalid",**changes),hotel("HTL-must-not-save")],blank_row=True)
    assert expected in page.text and "نیازمند اصلاح" in page.text
    # The shared import page also names this step in its navigation; only the
    # actual confirmation action must be absent for an invalid batch.
    assert f'action="/admin/imports/{identifier}/apply"' not in page.text
    with SessionLocal() as db:
        batch=db.get(ImportBatch,identifier)
        assert batch.status=="invalid" and batch.rows[0]["row"]==3
    assert apply(client,identifier,page).status_code==400
    assert record("HTL-must-not-save") is None


def test_duplicate_ids_all_flagged_and_unknown_columns(client):
    identifier,page=preview(client,[hotel("HTL-dupe"),hotel("HTL-dupe")])
    with SessionLocal() as db:
        assert all(row["errors"] for row in db.get(ImportBatch,identifier).rows)
    book=load_workbook(TEMPLATE); book["Hotels"].cell(1,19,"ستون اشتباه"); book["Hotels"].cell(2,19,"مقدار")
    stream=io.BytesIO(); book.save(stream)
    _,page=preview(client,content=stream.getvalue())
    assert "ستون ناشناخته" in page.text


def test_stale_preview_rolls_back_other_rows(client):
    identifier,page=preview(client,[hotel("HTL-new-stale"),hotel("HTL-domestic")])
    with SessionLocal.begin() as db:
        item=db.scalar(select(Catalog).where(Catalog.external_id=="HTL-domestic"))
        item.title="ویرایش هم‌زمان مدیر"
    response=apply(client,identifier,page)
    assert response.status_code==303
    assert "پس از پیش‌نمایش تغییر کرده" in client.get(response.headers["location"]).text
    assert record("HTL-new-stale") is None and record("HTL-domestic").title=="ویرایش هم‌زمان مدیر"


def test_image_links_and_export_roundtrip(client):
    identifier,page=preview(client,[hotel("HTL-links",**{"آدرس تصویر اصلی":"https://images.example.com/main.webp","تصاویر گالری":"https://images.example.com/1.webp|https://images.example.com/2.webp"})])
    assert apply(client,identifier,page).status_code==303
    assert not record("HTL-links").details.get("image")
    assert not record("HTL-links").details.get("gallery")
    response=client.get("/admin/imports/export/hotels?city=تهران")
    book=load_workbook(io.BytesIO(response.content))
    assert book.sheetnames==["Hotels","راهنما"]
    assert list(next(book["Hotels"].values))==list(COLUMNS)
    assert all(row[13] is None and row[14] is None for row in list(book["Hotels"].values)[1:])
    _,page=preview(client,content=response.content)
    assert "نیازمند اصلاح" not in page.text


def test_malformed_file_stays_in_import_page_and_csrf(client):
    page=client.get("/admin/imports")
    response=client.post("/admin/imports/preview",data=dict(csrf=csrf(page),kind="hotels"),files={"file":("bad.xlsx",b"not-zip")})
    assert response.status_code==400 and "فایل Excel قابل خواندن نیست" in response.text and "بارگذاری و نمایش پیش‌نمایش" in response.text
    assert 'id="catalog-file-issues"' in response.text and 'مشاهده گزارش خطا' in response.text
    response=client.post("/admin/imports/preview",data=dict(csrf="bad",kind="hotels"),files={"file":("bad.xlsx",b"not-zip")})
    assert response.status_code==403


def test_batch_owner_only(client):
    identifier,page=preview(client,[hotel("HTL-owner")])
    with SessionLocal.begin() as db:
        other=Staff(username="other-import",name="Other",password_hash="not-a-password",role="content")
        db.add(other); db.flush()
        db.get(ImportBatch,identifier).actor=other.id
    assert client.get("/admin/imports?batch="+identifier).status_code==404
    assert apply(client,identifier,page).status_code==400


def test_legacy_data_template_remains_supported(client):
    book=Workbook(); sheet=book.active; sheet.title="Data"
    sheet.append(["external_id","title","status"]); sheet.append(["legacy-hotel","Legacy hotel","draft"])
    stream=io.BytesIO(); book.save(stream)
    identifier,page=preview(client,content=stream.getvalue())
    assert apply(client,identifier,page).status_code==303
    assert record("legacy-hotel").title=="Legacy hotel"


def test_apply_failure_is_atomic_including_audit_entries(client, monkeypatch):
    from services.admin import hotel_import
    identifier,page=preview(client,[hotel("HTL-atomic-one"),hotel("HTL-atomic-two")])
    original=hotel_import.save_record
    calls=0
    async def fail_on_second_apply(*args,**kwargs):
        nonlocal calls
        calls+=1
        # Two dry-run revalidations, then first real save, then fail second save.
        if calls==4: raise HTTPException(400,"خطای کنترل‌شدهٔ ردیف دوم")
        return await original(*args,**kwargs)
    monkeypatch.setattr(hotel_import,"save_record",fail_on_second_apply)
    response=apply(client,identifier,page)
    assert response.status_code==303
    assert "خطای کنترل‌شده" in client.get(response.headers["location"]).text
    assert record("HTL-atomic-one") is None and record("HTL-atomic-two") is None
    with SessionLocal() as db:
        assert db.get(ImportBatch,identifier).status=="invalid"
        assert not db.scalar(select(Activity).where(Activity.action=="catalog.saved",Activity.detail.like("%HTL-atomic%")))


@pytest.mark.parametrize("url",["file:///etc/passwd","http://localhost/a.png","http://10.0.0.1/a.png",
    "http://[::1]/a.png","https://user:password@images.example.com/a.png","http://2130706433/a.png",
    "https://images.example.com:8040/a.png","https://images.example.com/a b.png","=SUM(1,2)","#REF!"])
def test_image_columns_are_completely_ignored_and_preserve_manual_uploads(client, url):
    identifier,page=preview(client,[hotel("HTL-domestic",**{"آدرس تصویر اصلی":url,"تصاویر گالری":"=1+1"})])
    assert "نیازمند اصلاح" not in page.text
    with SessionLocal() as db:
        batch=db.get(ImportBatch,identifier)
        assert "آدرس تصویر اصلی" not in batch.rows[0]["raw"]
        assert "تصاویر گالری" not in batch.rows[0]["raw"]
    assert apply(client,identifier,page).status_code==303
    assert record("HTL-domestic").details["image"]=="uploaded-image-id"
    assert record("HTL-domestic").details["gallery"]==["uploaded-gallery-id"]


def test_file_size_and_row_limits_report_in_panel(client):
    page=client.get("/admin/imports")
    response=client.post("/admin/imports/preview",data=dict(csrf=csrf(page),kind="hotels"),
                         files={"file":("large.xlsx",b"x"*(5*1024*1024+1))})
    assert response.status_code==400 and "حداکثر حجم فایل" in response.text
    book=Workbook(); sheet=book.active; sheet.title="Hotels"
    sheet.append(["شناسه هتل","نام هتل","وضعیت"])
    for i in range(1001): sheet.append([str(i),"هتل","پیش‌نویس"])
    stream=io.BytesIO(); book.save(stream)
    response=client.post("/admin/imports/preview",data=dict(csrf=csrf(page),kind="hotels"),files={"file":("many.xlsx",stream.getvalue())})
    assert response.status_code==400 and "۱۰۰۰" in response.text


def test_only_identity_name_and_status_are_required_for_excel(client):
    identifier,page=preview(client,[{"شناسه هتل":"هتل ساده ۱","نام هتل":"هتل بدون نشانی","وضعیت":"منتشرشده"}])
    assert "نیازمند اصلاح" not in page.text
    assert apply(client,identifier,page).status_code==303
    item=record("هتل ساده ۱")
    assert item.status=="published" and item.title=="هتل بدون نشانی"
    assert not item.details.get("address") and not item.details.get("scope")


def test_optional_location_and_address_do_not_block_published_hotel(client):
    identifier,page=preview(client,[hotel("HTL-no-address",**{"آدرس":"","شهر":""})])
    assert "نیازمند اصلاح" not in page.text
    assert apply(client,identifier,page).status_code==303
    assert record("HTL-no-address").details["scope"]=="domestic"


def test_destination_without_country_is_warning_not_error(client):
    with SessionLocal.begin() as db:
        db.add(Catalog(id="dest-basic",kind="destinations",title="مقصد پایه",status="published",details={}))
    identifier,page=preview(client,[hotel("HTL-basic-dest",**{"مقصد":"مقصد پایه","آدرس":"","شهر":""})])
    assert "نیازمند اصلاح" not in page.text
    assert apply(client,identifier,page).status_code==303
    assert record("HTL-basic-dest").details["destination"]=="dest-basic"


def test_manual_form_shares_the_three_required_fields(client):
    from services.admin.catalog_fields import catalog_config
    with SessionLocal() as db:
        fields=catalog_config(db,"hotels")["fields"]
        assert {f["key"] for f in fields if f["required"]}=={"external_id","title","status"}
        assert not any(f.get("publish_required") for f in fields)
    page=client.get("/admin/catalog/hotels")
    data=dict(csrf=csrf(page),external_id="HTL-minimal-manual",title="هتل ثبت دستی پایه",status="published")
    assert client.post("/admin/catalog/hotels/save",data=data).status_code==303
    assert record("HTL-minimal-manual").status=="published"
    assert client.post("/admin/catalog/hotels/save",data=data|{"external_id":""}).status_code==400
    assert client.post("/admin/catalog/hotels/save",data=data).status_code==409
    data.update(external_id="HTL-manual-infer",destination="dest-istanbul",service="uall")
    assert client.post("/admin/catalog/hotels/save",data=data).status_code==303
    item=record("HTL-manual-infer")
    assert item.details["scope"]=="international" and item.details["country"]=="country-tr"
    assert item.details["service"]=="UALL"


def test_manual_card_photo_upload_is_public_and_excel_preserves_it(client):
    from PIL import Image
    stream = io.BytesIO()
    Image.new("RGB", (48, 32), "#b80f50").save(stream, "PNG")
    page = client.get("/admin/catalog/hotels")
    assert 'name="discovery_image"' in page.text
    response = client.post("/admin/catalog/hotels/save",
        data=dict(csrf=csrf(page), external_id="HTL-card-cover", title="هتل عکس کارت", status="published", scope="domestic"),
        files={"discovery_image": ("card.png", stream.getvalue(), "image/png")})
    assert response.status_code == 303, response.text
    item = record("HTL-card-cover")
    cover = item.details["discovery_image"]
    assert len(cover) == 32 and not item.details.get("image")
    public = client.get("/internal/hotels").json()
    assert next(row for row in public["items"] if row["id"] == item.id)["discovery_image"] == cover
    identifier, preview_page = preview(client, [hotel("HTL-card-cover")])
    assert apply(client, identifier, preview_page).status_code == 303
    assert record("HTL-card-cover").details["discovery_image"] == cover

"""Isolated integration tests: never connect to the shared development database."""
import io
import os
import re
import tempfile
from pathlib import Path
from uuid import uuid4
import pytest
from PIL import Image
from openpyxl import Workbook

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

def test_all_admin_pages_render(client):
    pages=["", "/customers","/cases","/queue/deposits","/queue/guarantees","/installments","/pricing","/imports","/posters","/reports","/audit","/settings","/staff","/password","/media"]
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
    rows=[["external_id","title","flag","status"],[ext,"کشور نمونه","TR","published"]]
    assert apply(rows).status_code==303
    rows[1][1]="کشور ویرایش‌شده"
    assert apply(rows).status_code==303
    with SessionLocal() as db:
        records=list(db.scalars(select(Catalog).where(Catalog.external_id==ext)))
        assert len(records)==1 and records[0].title=="کشور ویرایش‌شده"
    broken=[["external_id","title","flag","status"],[ext,"نباید ذخیره شود","TR","published"],[uuid4().hex,"خراب","TR","wrong-status"]]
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

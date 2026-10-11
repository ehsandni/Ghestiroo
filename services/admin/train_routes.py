"""Rail public catalog, authoritative quotation, and authenticated request intake."""
import hashlib
import json
import re
from datetime import timedelta
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select, func
from .db import session
from .models import Catalog, TravelRequest, RequestMessage, now
from .finance import fail, audit
from .journey import portal_customer
from .train_rules import public_offer, quote_journey, calendar, months_old, today, default_installment_months
from .flight_intake import field
from .catalog_service import digits

def digest(value): return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()

async def read_payload(request):
    if not request.headers.get("content-type", "").startswith("application/json"): raise HTTPException(415)
    raw = bytearray()
    async for chunk in request.stream():
        raw.extend(chunk)
        if len(raw) > 65536: raise HTTPException(413, "حجم اطلاعات بیشتر از حد مجاز است.")
    try: data = json.loads(raw)
    except (ValueError, UnicodeDecodeError): fail("اطلاعات ارسالی معتبر نیست.")
    if not isinstance(data, dict): fail("اطلاعات ارسالی معتبر نیست.")
    return data

def passengers_from(data, itinerary):
    rows = data.get("passengers")
    if not isinstance(rows, list) or len(rows) != sum(itinerary["counts"].values()): fail("اطلاعات تمام مسافران لازم است.")
    output, documents = [], set()
    end = max(leg["offer"]["arrival_date"] for leg in itinerary["legs"])
    for index, row in enumerate(rows):
        if not isinstance(row, dict): fail("اطلاعات مسافر معتبر نیست.")
        person = {k: field(row,k,label) for k,label in [("first_name","نام"),("last_name","نام خانوادگی") ]}
        person["birth_date"] = calendar(row.get("birth_date")).isoformat()
        person["nationality"] = field(row,"nationality","ملیت",2).upper()
        if not re.fullmatch(r"[A-Z]{2}",person["nationality"]): fail("کد دوحرفی ملیت معتبر نیست.")
        person["gender"] = field(row,"gender","جنسیت",6)
        if person["gender"] not in {"male","female"}: fail("جنسیت معتبر نیست.")
        typ = field(row,"document_type","نوع مدرک",20)
        if typ not in {"national_id","passport"} or (person["nationality"] != "IR" and typ != "passport"): fail("برای اتباع داخلی مشخصات گذرنامه لازم است.")
        number = digits(field(row,"document_number","شماره مدرک",20)).upper()
        if typ == "national_id":
            if not re.fullmatch(r"[0-9]{10}",number) or len(set(number)) == 1: fail("کد ملی معتبر نیست.")
            remainder = sum(int(number[i])*(10-i) for i in range(9))%11
            if int(number[-1]) != (remainder if remainder < 2 else 11-remainder): fail("رقم کنترل کد ملی معتبر نیست.")
        else:
            if not re.fullmatch(r"[A-Z0-9]{5,20}",number): fail("شماره گذرنامه معتبر نیست.")
            person["expiry"] = calendar(row.get("expiry")).isoformat()
            if person["expiry"] < end: fail("گذرنامه باید تا پایان سفر معتبر باشد.")
            for key in ("latin_first_name","latin_last_name"):
                person[key] = field(row,key,"نام لاتین")
                if not re.fullmatch(r"[A-Za-z .'-]+",person[key]) or not re.search(r"[A-Za-z]",person[key]): fail("نام لاتین معتبر نیست.")
        identity = (person["nationality"],typ,number)
        if identity in documents: fail("مدرک هویتی برای دو مسافر تکرار شده است.")
        documents.add(identity)
        for leg in itinerary["legs"]:
            quota = leg["offer"]["quota"]
            if quota != "general":
                exception = leg["policy"].get("quota_exception_months",0)
                age = months_old(calendar(person["birth_date"]),calendar(leg["offer"]["departure"]))
                if age >= exception and person["gender"] != {"women":"female","men":"male"}[quota]: fail("ترکیب مسافر با سهمیه انتخابی هماهنگ نیست.")
        person.update(document_type=typ,document_number=number,passenger_type=itinerary["legs"][0]["groups"][index])
        output.append(person)
    return output

def register_trains(app):
    @app.get("/internal/trains")
    def catalog(db=Depends(session,scope="function")):
        rows = db.scalars(select(Catalog).where(Catalog.kind=="trains",Catalog.status=="published").order_by(Catalog.sort_order,Catalog.id))
        default_months = default_installment_months(db)
        offers = [offer for row in rows if (offer := public_offer(db,row,default_months)) is not None]
        content = [dict(id=r.id,title=r.title,**{k:r.details.get(k,"") for k in ("placement","summary","body","image","alt")}) for r in db.scalars(select(Catalog).where(Catalog.kind=="train-content",Catalog.status=="published").order_by(Catalog.sort_order,Catalog.id))]
        return dict(offers=offers,content=content,today=today(),car_transport=False,default_months=default_months)

    @app.post("/internal/trains/quote")
    async def quote(request:Request,db=Depends(session,scope="function")):
        result = quote_journey(db,await read_payload(request))
        return {**result,"fingerprint":digest(result)}

    @app.post("/internal/customer/train-requests")
    async def submit(request:Request,db=Depends(session,scope="function")):
        customer = portal_customer(request,db)
        data = await read_payload(request)
        key = data.get("submission_key")
        if not isinstance(key,str) or not re.fullmatch(r"[a-zA-Z0-9-]{16,64}",key): fail("شناسه ارسال معتبر نیست.")
        fingerprint = digest(data)
        existing = db.scalar(select(TravelRequest).where(TravelRequest.customer_id==customer.id,TravelRequest.submission_key==key))
        if existing:
            if not existing.train_details or existing.train_details.get("submission_hash") != fingerprint: raise HTTPException(409,"این شناسه قبلاً با اطلاعات دیگری ثبت شده است.")
            return dict(ok=True,id=existing.id)
        if db.scalar(select(func.count()).select_from(TravelRequest).where(TravelRequest.customer_id==customer.id,TravelRequest.created_at>now()-timedelta(hours=1)))>=10: raise HTTPException(429,"تعداد درخواست‌ها از حد مجاز بیشتر است.")
        persons = data.get("passengers")
        if not isinstance(persons,list) or any(not isinstance(p,dict) for p in persons): fail("مسافران معتبر نیستند.")
        payload = {**data,"birth_dates":[p.get("birth_date") for p in persons]}
        # Deterministic lock order avoids round-trip/opposite-direction deadlocks.
        ids = payload.get("legs",[])
        if isinstance(ids,list) and len(ids) <= 2 and all(isinstance(i,str) for i in ids):
            def lock(identifiers):
                return list(db.scalars(select(Catalog).where(Catalog.id.in_([i for i in identifiers if isinstance(i,str)])).order_by(Catalog.id).with_for_update().execution_options(populate_existing=True)))
            legs = lock(ids)
            vehicles = lock([leg.details.get("vehicle") for leg in legs])
            lock([leg.details.get(key) for leg in legs for key in ("origin_station","destination_station","policy")] + [vehicle.details.get("carrier") for vehicle in vehicles])
        result = quote_journey(db,payload)
        if data.get("accepted_fingerprint") != digest(result): raise HTTPException(409,"قیمت یا شرایط تغییر کرده است؛ خلاصه را دوباره بررسی و تأیید کنید.")
        passengers = passengers_from(data,result)
        first = result["legs"][0]["offer"]
        item = TravelRequest(customer_id=customer.id,submission_key=key,kind="travel",service="train",title=("قطار "+first["origin"]["city"]+" به "+first["destination"]["city"])[:240],destination=first["destination"]["city"][:160],travel_date=first["departure"],travelers=len(passengers),train_details={**result,"passengers":passengers,"submission_hash":fingerprint})
        db.add(item); db.flush()
        db.add(RequestMessage(request_id=item.id,author_kind="customer",author_name=customer.name,body="درخواست بررسی سفر با قطار ثبت شد. تخصیص کوپه، ظرفیت و صدور پس از بررسی عملیات انجام می‌شود."))
        audit(db,"customer:"+customer.external_user_id,"train_request.created",item.id,"travelers="+str(len(passengers)))
        return dict(ok=True,id=item.id)

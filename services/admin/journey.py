"""Customer requests and travel operations; financial approval stays in finance.py."""
import json
import hashlib
import re
from datetime import date, timedelta
from uuid import UUID
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select, func, or_
from .db import session
from .models import Customer, WebsiteUser, TravelRequest, RequestMessage, PassengerSubmission, Staff, Case, Catalog, Departure, Rate, ManagedFile, Activity, now
from .security import bridge_customer, require, form_data
from .catalog import PERMISSIONS, SCOPED_KINDS, SCOPES
from .catalog_service import integer, digits
from .finance import fail, audit, lock_case, notify
from .storage import save_upload
from .travel_documents import issuance_payload
from .booking_review import review as capacity_review

REQUEST_STATES = {"new":"جدید / نیازمند پاسخ", "contacted":"در حال پیگیری", "waiting_customer":"منتظر پاسخ مشتری", "quoted":"پیشنهاد اقساطی ارسال شد", "closed":"بسته‌شده"}
SERVICES = {"tour":"تور", "hotel":"هتل", "flight":"هواپیما", "train":"قطار", "bus":"اتوبوس", "visa":"ویزا", "other":"سایر"}
PASSENGER_STATES = {"saved":"ثبت‌شده در خرید", "pending":"در انتظار بررسی عملیات", "approved":"اطلاعات تأییدشده", "correction":"نیازمند اصلاح"}

def text(data, key, limit=240, required=False):
    value = str(data.get(key, "")).strip()
    labels={"title":"موضوع","body":"متن پیام","destination":"مقصد","first_name":"نام","last_name":"نام خانوادگی","nationality":"ملیت","latin_first_name":"نام لاتین","latin_last_name":"نام خانوادگی لاتین","note":"توضیح بررسی","room":"نوع اتاق","board":"خدمات اقامت"}
    if len(value)>limit or (required and not value): fail("مقدار «"+labels.get(key,"فیلد الزامی")+"» خالی یا بیش از اندازه است.")
    return value

def iso_date(value, required=False):
    if not value and not required: return None
    try: return date.fromisoformat(str(value))
    except (ValueError, TypeError): fail("تاریخ معتبر با قالب YYYY-MM-DD وارد کنید.")

def portal_customer(request, db):
    identifier = bridge_customer(request)
    try: identifier = str(UUID(identifier))
    except ValueError: raise HTTPException(401, "شناسه حساب معتبر نیست.")
    # Account data comes from the shared authentication database, never from a form.
    account = db.scalar(select(WebsiteUser).where(WebsiteUser.id==identifier).with_for_update())
    if not account or not account.phone: fail("برای ثبت درخواست، حساب دارای شماره موبایل تأییدشده لازم است.")
    customer = db.scalar(select(Customer).where(Customer.external_user_id==identifier).with_for_update())
    if not customer: customer=db.scalar(select(Customer).where(Customer.phone==account.phone).with_for_update())
    if customer and customer.external_user_id not in {None, identifier}: raise HTTPException(409, "این شماره قبلاً به حساب دیگری متصل شده است.")
    if not customer:
        customer = Customer(name=account.name[:160], phone=account.phone, external_user_id=identifier)
        db.add(customer); db.flush()
    elif not customer.external_user_id:
        customer.external_user_id=identifier
        audit(db,"customer:"+identifier,"customer.self_linked",customer.id)
    return customer

def request_access(request, db):
    user=require(request,db)
    if not PERMISSIONS.get(user.role,set()) & {"sales","support","reports"}: raise HTTPException(403)
    return user

def owned_request(db, customer, request_id):
    item=db.scalar(select(TravelRequest).where(TravelRequest.id==request_id,TravelRequest.customer_id==customer.id).with_for_update())
    if not item: raise HTTPException(404,"درخواست پیدا نشد.")
    return item

def latest_passengers(db, case):
    return db.scalar(select(PassengerSubmission).where(PassengerSubmission.case_id==case.id).order_by(PassengerSubmission.revision.desc()))

def request_passengers(lead):
    if not lead: return []
    source = lead.train_details or lead.flight_details or lead.bus_details or lead.tour_details or {}
    return source.get("passengers", [])


def passenger_payload(db, case):
    item=latest_passengers(db,case)
    initial=[]
    if not item:
        lead=db.scalar(select(TravelRequest).where(TravelRequest.case_id==case.id,TravelRequest.customer_id==case.customer_id))
        snapshot = case.travel_snapshot or {}
        source = snapshot.get("flight_intake") or snapshot.get("train") or snapshot.get("bus") or {}
        initial = source.get("passengers", []) or request_passengers(lead)
        if not initial: initial = [{"fare_group": group, "fare_label": label} for group, label in tour_passenger_groups(case)]
    return {"count":case.traveler_count,"passport_required":case.passport_required,"revision":item.revision if item else 0,"status":item.status if item else "missing","note":item.note if item else "","passengers":item.passengers if item else initial,"can_edit_before_payment": bool((case.checkout_snapshot or {}).get("booking_flow") and case.state != "cancelled" and case.booking_state == "pending"),"issuance":issuance_payload(db, case)}

def tour_passenger_groups(case):
    from .occupancy_pricing import GROUPS
    tour = (case.travel_snapshot or {}).get("tour", {})
    if tour.get("mode") != "dated": return []
    return [(key, label) for key, label in GROUPS.items() for _ in range(tour["party"].get(key, 0))]

async def submit_passengers(db, case, data, actor):
    from .booking_review import booking_flow
    early = booking_flow(case) and case.state != "cancelled" and case.checkout_snapshot.get("accepted_at")
    if (not early and (not case.financial_approved_by or case.state not in {"approved","contracted","settled"})) or case.booking_state!="pending":
        fail("ثبت اطلاعات مسافران پس از تأیید نهایی مالی و پیش از صدور مجاز است.")
    previous=latest_passengers(db,case)
    if integer(data.get("revision")) != (previous.revision if previous else 0): raise HTTPException(409,"نسخه اطلاعات تغییر کرده؛ صفحه را تازه کنید.")
    if previous and previous.status!="correction": fail("اطلاعات ارسال شده است؛ برای تغییر، درخواست اصلاح را با عملیات مطرح کنید.")
    try: rows=json.loads(str(data.get("passengers","[]")))
    except ValueError: fail("اطلاعات مسافران معتبر نیست.")
    if not isinstance(rows,list) or len(rows)!=case.traveler_count: fail("تعداد مسافران باید با تعداد پرونده برابر باشد.")
    output=[]; documents=set()
    previous_files={p["file_id"] for p in previous.passengers} if previous else set()
    prior_rows = previous.passengers if previous else passenger_payload(db, case)["passengers"]
    prior_by_identity = {(p.get("document_type"), p.get("document_number")): p for p in prior_rows}
    for index,row in enumerate(rows):
        if not isinstance(row,dict): fail("اطلاعات مسافر معتبر نیست.")
        entry={key:text(row,key,100,True) for key in ["first_name","last_name","nationality"]}
        if not re.fullmatch(r"[A-Za-z]{2}",entry["nationality"]): fail("ملیت را با کد دوحرفی کشور مانند IR وارد کنید.")
        entry["nationality"]=entry["nationality"].upper()
        born=iso_date(row.get("birth_date"),True)
        if born>date.today() or born.year<1900: fail("تاریخ تولد مسافر معتبر نیست.")
        entry["birth_date"]=born.isoformat()
        groups = tour_passenger_groups(case)
        if groups:
            group, label = groups[index]
            travel_day = iso_date(case.travel_date)
            age = travel_day.year-born.year-((travel_day.month, travel_day.day)<(born.month,born.day))
            if age < 0 or (group == "infant" and age >= 2) or (group.startswith("child_") and not 2 <= age < 12) or (group in {"double","single","extra"} and age < 12):
                fail("سن مسافر با گروه خریداری‌شده «"+label+"» در تاریخ حرکت یکسان نیست.")
            entry.update(fare_group=group, fare_label=label, passenger_type="infant" if group=="infant" else "child" if group.startswith("child_") else "adult")
        gender = str(row.get("gender", "")).strip()
        if not gender and (case.checkout_snapshot or {}).get("journey_version") == 2:
            fail("جنسیت هر مسافر را مشخص کنید.")
        if gender:
            if gender not in {"male", "female"}: fail("جنسیت مسافر معتبر نیست.")
            entry["gender"] = gender
        entry["document_type"]=text(row,"document_type",20,True)
        if entry["document_type"] not in {"national_id","passport"}: fail("نوع مدرک معتبر نیست.")
        if case.passport_required and entry["document_type"]!="passport": fail("برای این پرونده، گذرنامه همه مسافران لازم است.")
        if entry["nationality"] != "IR" and entry["document_type"] != "passport": fail("برای مسافر غیرایرانی، مشخصات گذرنامه لازم است.")
        number=digits(row.get("document_number","")).upper()
        if entry["document_type"]=="national_id":
            if not re.fullmatch(r"[0-9]{10}",number): fail("شماره مدرک ملی باید ده رقم باشد.")
            if (case.checkout_snapshot or {}).get("journey_version") == 2:
                remainder = sum(int(number[i]) * (10-i) for i in range(9)) % 11
                if len(set(number)) == 1 or int(number[-1]) != (remainder if remainder < 2 else 11-remainder):
                    fail("رقم کنترل کد ملی معتبر نیست.")
        else:
            if not re.fullmatch(r"[A-Z0-9]{5,20}",number): fail("شماره گذرنامه معتبر نیست.")
            expiry=iso_date(row.get("expiry"),True)
            travel = case.travel_snapshot or {}
            return_day = (travel.get("tour") or {}).get("departure", {}).get("return_date") or (travel.get("hotel") or {}).get("stay", {}).get("checkout") or case.travel_date
            if expiry<max(date.today(),iso_date(return_day) or date.today()): fail("گذرنامه باید تا پایان سفر معتبر باشد.")
            entry["expiry"]=expiry.isoformat()
            for key in ["latin_first_name","latin_last_name"]:
                entry[key]=text(row,key,100,True)
                if not re.fullmatch(r"[A-Za-z .'-]+",entry[key]): fail("نام لاتین باید مطابق گذرنامه باشد.")
        identity=(entry["document_type"],number)
        if identity in documents: fail("یک مدرک برای دو مسافر تکرار شده است.")
        documents.add(identity); entry["document_number"]=number
        prior = prior_by_identity.get(identity, {})
        for key in ("gender", "passenger_type", "seat", "needs_seat"):
            if key not in entry and key in prior: entry[key] = prior[key]
        file_id=await save_upload(db,data.get(f"document_{index}"),True,case.id)
        if not file_id:
            file_id=text(row,"file_id",32)
            if file_id not in previous_files: fail("تصویر مدرک هر مسافر را بارگذاری کنید.")
            if prior.get("file_id") != file_id: fail("مدرک قبلی باید متعلق به همین مسافر باشد؛ برای مشخصات جدید تصویر تازه بارگذاری کنید.")
            old=db.get(ManagedFile,file_id)
            if not old or old.case_id!=case.id or not old.private: fail("مدرک متعلق به این پرونده نیست.")
        entry["file_id"]=file_id; output.append(entry)
    status = "saved" if booking_flow(case) else "pending"
    item = PassengerSubmission(case_id=case.id, revision=(previous.revision + 1 if previous else 1), passengers=output, status=status)
    db.add(item)
    audit(db, actor, "passengers.saved" if status == "saved" else "passengers.submitted", case.id, f"revision={item.revision}; count={len(output)}")

def travel_selection(db, data, product):
    count=integer(data.get("traveler_count",1))
    if not 1<=count<=20: fail("تعداد مسافران باید بین ۱ و ۲۰ باشد.")
    snapshot={"room":text(data,"room",100),"board":text(data,"board",100)}
    if product and product.kind in SCOPED_KINDS:
        if product.details.get("scope") not in SCOPES: fail("ابتدا محدوده داخلی / خارجی خدمت را در کاتالوگ تعیین کنید.")
        snapshot["scope"]=product.details["scope"]
        snapshot["transport"]=product.details.get("transport","")
    travel=iso_date(data.get("travel_date"))
    departure_id=data.get("departure_id")
    if departure_id:
        departure=db.get(Departure,departure_id)
        if not departure or not product or departure.tour_id!=product.id: fail("نوبت باید متعلق به تور انتخابی باشد.")
        state=departure.details.get("availability","available")
        if state in {"closed","sold_out"} or (departure.capacity and count>departure.capacity): fail("نوبت انتخابی ظرفیت قابل پیشنهاد ندارد.")
        deadline=iso_date(departure.details.get("booking_deadline"))
        if deadline and deadline<date.today(): fail("مهلت درخواست این نوبت گذشته است.")
        travel=iso_date(departure.departure,True)
        snapshot["departure"]={**departure.details,"external_id":departure.external_id,"departure":departure.departure,"return_date":departure.return_date}
    if travel and travel<date.today(): fail("تاریخ سفر پیشنهادی گذشته است.")
    hotel_id=data.get("hotel_id")
    if hotel_id:
        hotel=db.get(Catalog,hotel_id)
        if not hotel or hotel.kind!="hotels" or hotel.status!="published": fail("هتل قابل پیشنهاد نیست.")
        if hotel.details.get("scope") not in SCOPES: fail("ابتدا محدوده داخلی / خارجی هتل را مشخص کنید.")
        if snapshot.get("scope") and snapshot["scope"]!=hotel.details["scope"]: fail("محدوده هتل و خدمت پرونده یکسان نیست.")
        snapshot["scope"]=hotel.details["scope"]
        if product and product.kind=="tours" and hotel.id not in product.details.get("hotels",[]): fail("هتل باید از هتل‌های همان تور باشد.")
        if product and product.kind=="hotels" and hotel.id!=product.id: fail("هتل انتخابی با خدمت پرونده یکسان نیست.")
        snapshot["hotel"]={"id":hotel.id,"title":hotel.title,"version":hotel.version,"scope":hotel.details["scope"]}
    if data.get("rate_id"):
        rate=db.get(Rate,data["rate_id"])
        if not rate or not hotel_id or rate.record_id!=hotel_id: fail("بازه قیمت باید متعلق به هتل انتخابی باشد.")
        if not travel or not rate.starts<=travel.isoformat()<=rate.ends: fail("تاریخ سفر در بازه قیمت هتل نیست.")
        if rate.details.get("availability") in {"sold_out","closed"}: fail("اتاق در این بازه قابل پیشنهاد نیست.")
        snapshot["rate"]={**rate.details,"amount":rate.amount,"currency":rate.currency,"starts":rate.starts,"ends":rate.ends}
        snapshot["room"]=rate.details.get("room",""); snapshot["board"]=rate.details.get("board","")
    if product: snapshot["product"]={"id":product.id,"title":product.title,"version":product.version}
    return count, bool(data.get("passport_required")=="on" or snapshot.get("scope")=="international"), travel.isoformat() if travel else "", snapshot

def register_journey(app, render, redirect):
    @app.post("/internal/customer/flight-requests")
    async def create_flight_request(request:Request,db=Depends(session,scope="function")):
        from .flight_intake import validate_flight_intake
        customer=portal_customer(request,db)
        raw=bytearray()
        async for chunk in request.stream():
            raw.extend(chunk)
            if len(raw)>32768: raise HTTPException(413,"حجم اطلاعات بیشتر از حد مجاز است.")
        try: data=json.loads(raw)
        except (ValueError,UnicodeDecodeError): fail("اطلاعات ارسالی معتبر نیست.")
        if not isinstance(data,dict): fail("اطلاعات ارسالی معتبر نیست.")
        key=data.get("submission_key")
        if not isinstance(key,str) or not re.fullmatch(r"[a-zA-Z0-9-]{16,64}",key): fail("شناسه ارسال معتبر نیست.")
        fingerprint=hashlib.sha256(json.dumps(data,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
        existing=db.scalar(select(TravelRequest).where(TravelRequest.customer_id==customer.id,TravelRequest.submission_key==key))
        if existing:
            if not existing.flight_details or existing.flight_details.get("submission_hash")!=fingerprint: raise HTTPException(409,"این درخواست قبلاً با اطلاعات دیگری ثبت شده است. وضعیت آن را در حساب خود بررسی کنید.")
            return {"ok":True,"id":existing.id}
        if db.scalar(select(func.count()).select_from(TravelRequest).where(TravelRequest.customer_id==customer.id,TravelRequest.created_at>now()-timedelta(hours=1)))>=10: raise HTTPException(429,"درخواست‌های شما ثبت شده‌اند؛ برای ادامه در همان گفتگو پاسخ دهید.")
        intake=validate_flight_intake(db,data); offer=intake["offer"]
        intake["submission_hash"]=fingerprint
        item=TravelRequest(customer_id=customer.id,submission_key=key,kind="travel",service="flight",title=("پرواز "+offer["origin"]+" به "+offer["destination_text"])[:240],destination=offer["destination_text"][:160],travel_date=offer["departure"],travelers=data["travelers"],flight_details=intake)
        db.add(item); db.flush()
        db.add(RequestMessage(request_id=item.id,author_kind="customer",author_name=customer.name,body=f"درخواست پرواز {offer['title']}، تاریخ {offer['departure']} ساعت {offer['time']} برای {item.travelers} مسافر ثبت شد. مشخصات اولیه مسافران برای بررسی ارسال شده است."))
        audit(db,"customer:"+customer.external_user_id,"flight_request.created",item.id,f"flight={offer['id']}; travelers={item.travelers}")
        return {"ok":True,"id":item.id}

    @app.get("/admin/requests")
    def inbox(request:Request,db=Depends(session,scope="function")):
        request_access(request,db)
        state=request.query_params.get("state",""); q=request.query_params.get("q","")[:100]
        query=select(TravelRequest,Customer).join(Customer,Customer.id==TravelRequest.customer_id)
        if state in REQUEST_STATES: query=query.where(TravelRequest.status==state)
        if request.query_params.get("due")=="1": query=query.where(TravelRequest.follow_up<=date.today(),TravelRequest.status!="closed")
        if q: query=query.where(or_(Customer.name.ilike("%"+q+"%"),Customer.phone.ilike("%"+q+"%"),TravelRequest.title.ilike("%"+q+"%")))
        return render(request,db,"requests.html",title="درخواست‌های سفر و پشتیبانی",active="requests",rows=db.execute(query.order_by(TravelRequest.updated_at.desc()).limit(100)).all(),states=REQUEST_STATES,services=SERVICES,state=state,q=q,today=date.today(),staff={s.id:s.name for s in db.scalars(select(Staff))})

    @app.get("/admin/requests/{request_id}")
    def detail(request:Request,request_id:str,db=Depends(session,scope="function")):
        request_access(request,db); item=db.get(TravelRequest,request_id)
        if not item: raise HTTPException(404)
        return render(request,db,"request.html",title=item.title,active="requests",item=item,capacity_review=capacity_review(db,item),customer=db.get(Customer,item.customer_id),states=REQUEST_STATES,services=SERVICES,messages=list(db.scalars(select(RequestMessage).where(RequestMessage.request_id==item.id).order_by(RequestMessage.created_at,RequestMessage.id))),staff=list(db.scalars(select(Staff).where(Staff.active==True,Staff.role.in_([role for role,permissions in PERMISSIONS.items() if permissions & {"sales","support"}])))),events=list(db.scalars(select(Activity).where(Activity.target==item.id).order_by(Activity.created_at.desc()).limit(30))))

    @app.post("/admin/requests/{request_id}")
    async def update(request:Request,request_id:str,db=Depends(session,scope="function")):
        user,data=await form_data(request,db); request_access(request,db)
        if not PERMISSIONS[user.role] & {"sales","support"}: raise HTTPException(403)
        item=db.scalar(select(TravelRequest).where(TravelRequest.id==request_id).with_for_update())
        if not item: raise HTTPException(404)
        if integer(data.get("version"))!=item.version: raise HTTPException(409,"درخواست تغییر کرده؛ صفحه را تازه کنید.")
        status=data.get("status"); assigned=data.get("assigned_to") or None
        if status not in REQUEST_STATES or (status=="quoted" and not item.case_id): fail("وضعیت درخواست معتبر نیست؛ پیشنهاد باید به پرونده متصل باشد.")
        if assigned:
            member=db.get(Staff,assigned)
            if not member or not member.active or not PERMISSIONS[member.role] & {"sales","support"}: fail("کارشناس معتبر انتخاب کنید.")
        body=text(data,"body",5000)
        if body: db.add(RequestMessage(request_id=item.id,author_kind="staff",author_name=user.name,body=body,internal=data.get("internal")=="on"))
        item.status=status; item.assigned_to=assigned; item.follow_up=iso_date(data.get("follow_up")); item.updated_at=now()
        audit(db,user.username,"request.updated",item.id,f"status={status}; assigned={assigned or '-'}; follow_up={item.follow_up}")
        return redirect("/admin/requests/"+item.id,"پیگیری و پیام ثبت شد.")

    @app.get("/admin/passengers")
    def passenger_queue(request:Request,db=Depends(session,scope="function")):
        require(request,db,"operations")
        newest=select(PassengerSubmission.case_id,func.max(PassengerSubmission.revision).label("revision")).group_by(PassengerSubmission.case_id).subquery()
        rows=db.execute(select(PassengerSubmission,Case,Customer).join(Case,Case.id==PassengerSubmission.case_id).join(Customer,Customer.id==Case.customer_id).join(newest,(newest.c.case_id==Case.id)&(newest.c.revision==PassengerSubmission.revision)).where(PassengerSubmission.status=="pending",Case.state!="cancelled",Case.booking_state=="pending",Case.financial_approved_by.is_not(None)).order_by(PassengerSubmission.created_at)).all()
        return render(request,db,"passengers.html",title="بررسی اطلاعات مسافران",active="passengers",rows=rows)

    @app.post("/admin/cases/{case_id}/passengers/review")
    async def review_passengers(request:Request,case_id:str,db=Depends(session,scope="function")):
        user,data=await form_data(request,db,"operations"); case=lock_case(db,case_id); item=latest_passengers(db,case)
        from .booking_review import booking_flow
        if (not case.financial_approved_by and not booking_flow(case)) or case.state=="cancelled" or case.booking_state!="pending": fail("پرونده در مرحله بررسی اطلاعات نیست.")
        if not item or integer(data.get("revision"))!=item.revision: raise HTTPException(409,"نسخه جدیدتر اطلاعات مسافران را بررسی کنید.")
        decision=data.get("decision"); note=text(data,"note",2000,True)
        if decision not in {"approved","correction"} or (item.status!="pending" and not (item.status in {"approved","saved"} and decision=="correction")): fail("این نسخه قبلاً بررسی شده است.")
        if decision=="approved" and len(item.passengers)!=case.traveler_count: fail("اطلاعات همه مسافران لازم است.")
        item.status=decision; item.note=note; item.reviewed_by=user.id; item.reviewed_at=now()
        audit(db,user.username,"passengers."+decision,case.id,f"revision={item.revision}")
        notify(db,case,"نتیجه بررسی اطلاعات مسافران: "+note)
        return redirect("/admin/cases/"+case.id,"نتیجه بررسی مسافران ثبت شد.")

    @app.get("/internal/customer/requests")
    def my_requests(request:Request,db=Depends(session,scope="function")):
        identifier=bridge_customer(request)
        customer=db.scalar(select(Customer).where(Customer.external_user_id==identifier))
        if not customer: return {"requests":[]}
        items=list(db.scalars(select(TravelRequest).where(TravelRequest.customer_id==customer.id).order_by(TravelRequest.updated_at.desc()).limit(100)))
        return {"requests":[{"id":i.id,"title":i.title,"kind":i.kind,"status":i.status,"status_label":REQUEST_STATES[i.status],"case_id":i.case_id,"destination":i.destination,"travel_date":i.travel_date,"travelers":i.travelers,"passengers":request_passengers(i),"messages":[{"id":m.id,"author":m.author_name,"author_kind":m.author_kind,"body":m.body,"created_at":m.created_at.isoformat()} for m in db.scalars(select(RequestMessage).where(RequestMessage.request_id==i.id,RequestMessage.internal==False).order_by(RequestMessage.created_at,RequestMessage.id))]} for i in items]}

    @app.post("/internal/customer/requests")
    async def create_request(request:Request,db=Depends(session,scope="function")):
        customer=portal_customer(request,db); data=await request.form(max_files=0,max_fields=15)
        key=text(data,"submission_key",64,True)
        if not re.fullmatch(r"[a-zA-Z0-9-]{16,64}",key): fail("شناسه ارسال معتبر نیست.")
        existing=db.scalar(select(TravelRequest).where(TravelRequest.customer_id==customer.id,TravelRequest.submission_key==key))
        if existing: return {"ok":True,"id":existing.id}
        if db.scalar(select(func.count()).select_from(TravelRequest).where(TravelRequest.customer_id==customer.id,TravelRequest.created_at>now()-timedelta(hours=1)))>=10: raise HTTPException(429,"درخواست‌های شما ثبت شده‌اند؛ برای ادامه در همان گفتگو پاسخ دهید.")
        kind=data.get("kind","travel"); service=data.get("service","tour")
        if kind not in {"travel","support"} or service not in SERVICES: fail("نوع درخواست معتبر نیست.")
        title=text(data,"title",240,True); body=text(data,"body",5000,True); travelers=integer(data.get("travelers",1))
        if not 1<=travelers<=20: fail("تعداد مسافران باید بین ۱ و ۲۰ باشد.")
        travel=iso_date(data.get("travel_date")); case_id=data.get("case_id") or None
        if travel and travel<date.today(): fail("تاریخ سفر گذشته است.")
        if case_id:
            case=db.get(Case,case_id)
            if not case or case.customer_id!=customer.id: raise HTTPException(404,"پرونده پیدا نشد.")
        product_id=text(data,"catalog_id",32); product_kind=text(data,"catalog_kind",40)
        product=None
        if product_id or product_kind:
            expected={"visa":"visas","tour":"tours","hotel":"hotels","flight":"tickets","train":"tickets","bus":"tickets"}.get(service)
            if kind!="travel" or product_kind!=expected or not re.fullmatch(r"[a-f0-9]{32}",product_id): fail("خدمت انتخاب‌شده معتبر نیست.")
            product=db.get(Catalog,product_id)
            if not product or product.kind!=product_kind or product.status!="published": raise HTTPException(410,"خدمت انتخاب‌شده دیگر قابل درخواست نیست.")
            if product_kind=="tickets" and product.details.get("transport")!=service: fail("نوع بلیط با خدمت انتخاب‌شده یکسان نیست.")
            if product_kind == "tickets":
                from .flight_rules import flight_is_publishable
                if not flight_is_publishable(product):
                    raise HTTPException(410, "بلیط انتخاب‌شده دیگر قابل درخواست نیست.")
            if product_kind == "tours" and product.details.get("departures"):
                from .tour_expiry import current_tour_details
                if not current_tour_details(product.details, now())["departures"]:
                    raise HTTPException(410, "زمان حرکت نوبت‌های این تور گذشته است.")
            body += f"\nخدمت انتخاب‌شده: {product.title} | شناسه: {product.id} | نسخه: {product.version}"
        item=TravelRequest(customer_id=customer.id,submission_key=key,kind=kind,title=title,service=service,destination=text(data,"destination",160),travel_date=travel.isoformat() if travel else "",travelers=travelers,budget=integer(data.get("budget","")),case_id=case_id)
        db.add(item); db.flush(); db.add(RequestMessage(request_id=item.id,author_kind="customer",author_name=customer.name,body=body))
        audit(db,"customer:"+customer.external_user_id,"request.created",item.id,kind)
        if product:
            product_details={key:product.details[key] for key in ("visa_type","processing","duration","documents") if key in product.details and isinstance(product.details[key],(str,int))}
            audit(db,"customer:"+customer.external_user_id,"catalog.requested",item.id,json.dumps(dict(product_id=product.id,kind=product.kind,title=product.title,version=product.version,currency=product.currency,details=product_details),ensure_ascii=False))
        return {"ok":True,"id":item.id}

    @app.post("/internal/customer/requests/{request_id}/message")
    async def customer_message(request:Request,request_id:str,db=Depends(session,scope="function")):
        customer=portal_customer(request,db); item=owned_request(db,customer,request_id); data=await request.form(max_files=0,max_fields=3)
        body=text(data,"body",5000,True)
        recent=db.scalar(select(func.count()).select_from(RequestMessage).where(RequestMessage.request_id==item.id,RequestMessage.author_kind=="customer",RequestMessage.created_at>now()-timedelta(hours=1)))
        if recent>=30: raise HTTPException(429,"تعداد پیام‌ها زیاد است؛ کمی بعد دوباره تلاش کنید.")
        db.add(RequestMessage(request_id=item.id,author_kind="customer",author_name=customer.name,body=body))
        item.status="new"; item.updated_at=now()
        audit(db,"customer:"+customer.external_user_id,"request.customer_reply",item.id)
        return {"ok":True}

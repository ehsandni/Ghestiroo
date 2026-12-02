import asyncio
from copy import deepcopy
import hashlib
import io
import json
import os
import secrets
from contextlib import asynccontextmanager, suppress
from datetime import date, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from urllib.parse import quote
from fastapi import FastAPI, Request, Depends, HTTPException
from fastapi.responses import HTMLResponse, RedirectResponse, FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from sqlalchemy import select, func, or_, delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm.exc import StaleDataError
from openpyxl import Workbook, load_workbook
from .db import ROOT, Base, engine, SessionLocal, session
from .models import *
from .catalog import CATALOG, ROLES, PERMISSIONS, STATES, SCOPED_KINDS, SCOPES, TRANSPORTS, defaults, field_active, field_required, scope_label
from .catalog_service import save_record, integer, digits, safe_link
from .security import require, current_staff, form_data, authenticate, passwords, hash_token, COOKIE, SESSION_SECONDS, bridge_customer
from .storage import save_upload, UPLOADS
from .public_media import published_image, image_response
from .spreadsheets import read_sheets
from . import hotel_import
from .finance import audit, fail, lock_case, deposited, latest_guarantee, deposit_gate, review_payment, review_guarantee, approve_case, accept_contract, notify, is_checkout_case, is_demo_case
from .demo_payments import enabled as demo_payments_enabled, simulate_deposit
from .travel_documents import record_issuance
from .customer_overview import customer_overview
from .case_presentation import finance_facts, service_details
from .website_users import register_website_users
from .journey import register_journey, latest_passengers, passenger_payload, submit_passengers, travel_selection, PASSENGER_STATES
from .pricing import change_prices, PRICE_FIELDS
from .exchange import currency_cards, save_currency
from .catalog_fields import catalog_config, definitions, public_details, save_field, toggle_builtin, protected, FIELD_TYPES
from .catalog_editor import editor_sections, editor_relations, tour_rate_label
from .transport_companies import company_page, company_choices, register_companies
from .avina_catalog import router as avina_catalog_router
from .seo_magazine import router as seo_magazine_router
from .avina_profiles import router as avina_profiles_router
from .avina_orders import router as avina_orders_router
from .avina_tour_applications import router as avina_tour_applications_router
from .website_agencies import router as website_agencies_router

HERE=Path(__file__).parent
templates=Jinja2Templates(directory=HERE/"templates")
templates.env.globals.update(CATALOG=CATALOG,ROLES=ROLES,STATES=STATES,PASSENGER_STATES=PASSENGER_STATES,can=lambda user,p: user and p in PERMISSIONS.get(user.role,set()))
templates.env.globals.update(SCOPES=SCOPES,TRANSPORTS=TRANSPORTS,field_active=field_active,field_required=field_required,scope_label=scope_label)
templates.env.globals["is_checkout_case"] = is_checkout_case
templates.env.globals.update(is_demo_case=is_demo_case, demo_payments_enabled=demo_payments_enabled)
templates.env.globals.update(finance_facts=finance_facts, service_details=service_details)
templates.env.globals["asset_versions"]={name:hashlib.sha256((HERE/"static"/name).read_bytes()).hexdigest()[:12] for name in ["admin.js","admin.css","catalog-editor.js","catalog-editor.css","companies.js","companies.css","catalog-forms.js","catalog-forms.css","flights.js","geo-catalog.js","geo-catalog.css"]}
templates.env.filters["money"]=lambda n: f"{int(n or 0):,}".translate(str.maketrans("0123456789,","۰۱۲۳۴۵۶۷۸۹٬"))
templates.env.filters["grouped_price"]=lambda n: format(Decimal(str(n or 0)),",f").translate(str.maketrans("0123456789,","۰۱۲۳۴۵۶۷۸۹٬"))
templates.env.filters["tour_rate_label"]=tour_rate_label

templates.env.filters["fa"]=lambda n: str(n).translate(str.maketrans("0123456789","۰۱۲۳۴۵۶۷۸۹"))
for name in ("imports.css", "tour-import.js", "admin-shell.css", "exchange-rates.css", "exchange-rates.js"):
    templates.env.globals["asset_versions"][name] = hashlib.sha256((HERE/"static"/name).read_bytes()).hexdigest()[:12]
for name in ("search-boxes.js", "search-boxes.css", "home-flight-picks.js", "home-flight-picks.css", "contact-settings.css", "home-social.css"):
    templates.env.globals["asset_versions"][name] = hashlib.sha256((HERE/"static"/name).read_bytes()).hexdigest()[:12]

@asynccontextmanager
async def lifespan(app):
    from anyio import to_thread
    to_thread.current_default_thread_limiter().total_tokens = int(os.getenv("ADMIN_THREAD_TOKENS", "8"))
    from .initialize import initialize, verify_schema
    if os.getenv("ADMIN_AUTO_MIGRATE", "true") == "true": initialize()
    else: verify_schema()
    from .login_history import retention_loop
    from .ticket_lifecycle import expiry_loop
    retention = asyncio.create_task(retention_loop())
    expiry = asyncio.create_task(expiry_loop())
    try:
        yield
    finally:
        retention.cancel()
        expiry.cancel()
        with suppress(asyncio.CancelledError):
            await retention
        with suppress(asyncio.CancelledError):
            await expiry

app=FastAPI(title="Ghestiroo administration",version="1.0.0",lifespan=lifespan,docs_url=None,redoc_url=None,openapi_url=None)
app.include_router(avina_catalog_router)
app.include_router(seo_magazine_router)
app.include_router(avina_profiles_router)
app.include_router(avina_orders_router)
app.include_router(avina_tour_applications_router)
app.include_router(website_agencies_router)
from .home_search import register_home_search
register_home_search(app)
app.mount("/admin/static",StaticFiles(directory=HERE/"static"),name="static")

from .security_headers import SecurityHeaders
app.add_middleware(SecurityHeaders)

def render(request,db,name,**ctx):
    user=ctx.pop("user",None) or current_staff(request,db)
    login=getattr(request.state,"login",None)
    remaining=None
    if user and login:
        def aware(value): return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value
        deadline=min(aware(login.expires_at),aware(login.created_at)+timedelta(seconds=SESSION_SECONDS))
        remaining=max(0,int((deadline-now()).total_seconds()*1000))
    return templates.TemplateResponse(request=request,name=name,context=dict(user=user,session_remaining_ms=remaining,csrf=getattr(login,"csrf",""),active=ctx.pop("active",""),notice=request.query_params.get("notice",""),**ctx))

def redirect(path,notice=""):
    return RedirectResponse(path+("&" if "?" in path else "?")+"notice="+quote(notice) if notice else path,status_code=303)

from .nora_connector import register_nora
register_nora(app, render)

@app.exception_handler(HTTPException)
async def http_error(request,exc):
    if exc.status_code==401 and request.url.path.startswith("/admin") and not request.url.path.startswith("/admin/integration/nora/v1/"):
        response=redirect("/admin/login")
        response.delete_cookie(COOKIE,path="/admin")
        return response
    if request.url.path.startswith("/internal") or "application/json" in request.headers.get("accept",""):
        return JSONResponse({"detail":str(exc.detail), "errors":getattr(exc,"catalog_errors",[])},exc.status_code)
    with SessionLocal() as db:
        response=render(request,db,"error.html",message=str(exc.detail),status=exc.status_code,title="بررسی درخواست")
        response.status_code=exc.status_code; return response

@app.exception_handler(IntegrityError)
async def integrity_error(request,exc): return await http_error(request,HTTPException(409,"این شناسه یا تراکنش قبلاً ثبت شده، یا رکورد به پرونده دیگری متصل است."))

@app.exception_handler(StaleDataError)
async def stale_error(request,exc): return await http_error(request,HTTPException(409,"رکورد هم‌زمان تغییر کرده است؛ صفحه را تازه کنید."))

@app.get("/admin/health")
def health(db=Depends(session,scope="function")):
    db.execute(select(1)); return {"status":"ok","service":"ghestiroo-admin","database":engine.dialect.name}

@app.get("/admin/assets/{name}")
def brand(name):
    paths={"font.woff2":HERE/"static/font.woff2","logo.webp":ROOT/"brand-logo-wordmark.webp"}
    if name not in paths or not paths[name].is_file(): raise HTTPException(404)
    return FileResponse(paths[name])

@app.get("/admin/login",response_class=HTMLResponse)
def login_page(request:Request,db=Depends(session,scope="function")):
    if current_staff(request,db): return redirect("/admin")
    nonce=secrets.token_urlsafe(32)
    response=render(request,db,"login.html",title="ورود به پنل مدیریت",login_csrf=nonce,error="")
    response.set_cookie("admin_login_csrf",nonce,httponly=True,samesite="strict",secure=os.getenv("ADMIN_SECURE_COOKIES")=="true",path="/admin",max_age=900)
    return response

@app.post("/admin/login")
async def login(request:Request,db=Depends(session,scope="function")):
    data=await request.form()
    if not secrets.compare_digest(str(data.get("csrf","")),request.cookies.get("admin_login_csrf","missing")): raise HTTPException(403,"فرم ورود منقضی شده است.")
    user=authenticate(db,str(data.get("username",""))[:100].strip(),str(data.get("password",""))[:512],request.client.host)
    if not user:
        response=render(request,db,"login.html",title="ورود به پنل مدیریت",login_csrf=data.get("csrf"),error="نام کاربری یا رمز عبور صحیح نیست.")
        response.status_code=400; return response
    token=secrets.token_urlsafe(48)
    stamp=now()
    db.add(LoginSession(token_hash=hash_token(token),staff_id=user.id,csrf=secrets.token_urlsafe(32),created_at=stamp,expires_at=stamp+timedelta(seconds=SESSION_SECONDS)))
    audit(db,user.username,"session.login",user.id)
    response=redirect("/admin")
    response.set_cookie(COOKIE,token,httponly=True,samesite="strict",secure=os.getenv("ADMIN_SECURE_COOKIES")=="true",max_age=SESSION_SECONDS,path="/admin")
    return response

@app.post("/admin/logout")
async def logout(request:Request,db=Depends(session,scope="function")):
    user,data=await form_data(request,db); db.delete(request.state.login)
    audit(db,user.username,"session.logout",user.id)
    response=redirect("/admin/login"); response.delete_cookie(COOKIE,path="/admin"); return response

@app.get("/admin",response_class=HTMLResponse)
def dashboard(request:Request,db=Depends(session,scope="function")):
    user=require(request,db)
    counts=dict(db.execute(select(Catalog.kind,func.count()).where(Catalog.status!="archived").group_by(Catalog.kind)).all())
    cases=dict(db.execute(select(Case.state,func.count()).group_by(Case.state)).all())
    recent=list(db.scalars(select(Case).order_by(Case.created_at.desc()).limit(5))) if user.role!="content" else []
    return render(request,db,"dashboard.html",title="داشبورد مدیریت",active="dashboard",counts=counts,case_counts=cases,recent=recent,staff_count=db.scalar(select(func.count()).select_from(Staff)))

@app.get("/admin/catalog/{kind}",response_class=HTMLResponse)
def catalog_page(request:Request,kind:str,db=Depends(session,scope="function")):
    require(request,db,"catalog")
    if kind not in CATALOG: raise HTTPException(404)
    if kind == "airlines": return company_page(request, db, render)
    if kind in {"countries", "destinations"}:
        from .geo_catalog import page as geo_page
        return geo_page(request, db, kind, render)
    if kind in {"tickets", "trains"}:
        from .ticket_lifecycle import archive_expired_tickets
        archive_expired_tickets(db)
    item=db.get(Catalog,getattr(request.state,"catalog_edit",request.query_params.get("edit","")))
    if item and item.kind!=kind: raise HTTPException(404)
    copy_id=getattr(request.state,"catalog_copy",request.query_params.get("copy",""))
    copy_source=None
    if copy_id:
        if kind!="tours" or item: raise HTTPException(400,"برای کپی، یک تور را در حالت ساخت تور جدید انتخاب کنید.")
        from .tour_copy import source_tour
        copy_source=source_tour(db,copy_id)
    q=request.query_params.get("q","")[:100]
    page=max(1,min(10000,integer(request.query_params.get("page","1"))))
    archived=request.query_params.get("view")=="deleted"
    query=select(Catalog).where(Catalog.kind==kind,Catalog.status=="archived" if archived else Catalog.status!="archived")
    if q: query=query.where(Catalog.title.ilike("%"+q+"%"))
    scope_filter=request.query_params.get("scope","")
    transport_filter=request.query_params.get("transport","")
    if scope_filter not in {*SCOPES,"unset"}: scope_filter=""
    if transport_filter not in dict(TRANSPORTS): transport_filter=""
    if kind in SCOPED_KINDS:
        if scope_filter in SCOPES: query=query.where(Catalog.details["scope"].as_string()==scope_filter)
        elif scope_filter=="unset": query=query.where(func.coalesce(Catalog.details["scope"].as_string(),"").notin_(list(SCOPES)))
    if kind=="tickets" and transport_filter: query=query.where(Catalog.details["transport"].as_string()==transport_filter)
    total=db.scalar(select(func.count()).select_from(query.subquery()))
    items=list(db.scalars(query.order_by(Catalog.sort_order,Catalog.created_at.desc()).offset((page-1)*30).limit(30)))
    config=catalog_config(db,kind)
    relations={field["target"]:list(db.scalars(select(Catalog).where(Catalog.kind==field["target"],Catalog.status!="archived").order_by(Catalog.title))) for field in config["fields"] if field.get("target")}
    for field in config["fields"]:
        if field.get("row_relations"):
            field["row_options"] = {key: [["", "انتخاب کنید…"], *[[row.id, row.title] for row in db.scalars(select(Catalog).where(Catalog.kind == target, Catalog.status != "archived").order_by(Catalog.title))]] for key, target in field["row_relations"].items()}
    values={**item.details,"title":item.title,"external_id":item.external_id or "","price":item.price,"currency":item.currency,"status":item.status,"sort_order":item.sort_order} if item else {"status":"draft","currency":"IRT"}
    if kind=="airports" and not item:
        values.update({key:request.query_params.get(key,"") for key in ("country","city","code")})
    if copy_source:
        from .tour_copy import tour_form_values
        values=tour_form_values(copy_source)
    if kind == "tours":
        if not item and not copy_source: values["price_mode"] = "dated"
        values.setdefault("flight_currency", (item or copy_source).currency if (item or copy_source) and (item or copy_source).currency in {"IRT", "EUR", "USD"} else "IRT")
    if kind == "tickets" and not item:
        if scope_filter in SCOPES: values["scope"] = scope_filter
        if transport_filter: values["transport"] = transport_filter
    if kind == "flight-content" and item and not values.get("placement"):
        values["placement"] = "guide"
    cities=list(db.scalars(select(Catalog).where(Catalog.kind=="destinations",Catalog.status!="archived").order_by(Catalog.title)))
    city_countries={c.id:c for c in db.scalars(select(Catalog).where(Catalog.kind=="countries"))}
    city_choices=[dict(id=c.id,title=c.title,airport=c.details.get("airport",""),country=c.details.get("country",""),country_name=city_countries[c.details["country"]].title if c.details.get("country") in city_countries else "",province=c.details.get("province",""),timezone=c.details.get("timezone","")) for c in cities]
    city_index={c.id:c for c in cities}
    for airport in db.scalars(select(Catalog).where(Catalog.kind=="airports",Catalog.status!="archived")):
        city=city_index.get(airport.details.get("city"))
        if city:
            city_choices.append(dict(id=city.id,title=city.title,airport=airport.details.get("code",""),airport_name=airport.title,country=airport.details.get("country",""),airport_only=True))
    for field in config["fields"]:
        if field["type"]=="repeat" and any(col[0]=="city" for col in field["options"]):
            field.setdefault("row_options",{})["city"]=[["","انتخاب شهر…"],*[[c["title"],c["title"]] for c in city_choices]]
    if hasattr(request.state,"catalog_values"): values.update(request.state.catalog_values)
    editor = editor_sections(kind, config["fields"])
    preview_rows = [row for rows in relations.values() for row in rows] if editor else []
    if kind == "trains":
        preview_rows += list(db.scalars(select(Catalog).where(Catalog.kind == "airlines", Catalog.status != "archived")))
    vehicle = db.get(Catalog, values.get("vehicle")) if kind == "trains" and values.get("vehicle") else None
    from .dated_tours import hotel_tours
    return render(request,db,"catalog.html",copy_source=copy_source,copy_version=getattr(request.state,"catalog_copy_version",copy_source.version if copy_source else ""),archived=archived,city_choices=city_choices,form_errors=getattr(request.state,"catalog_errors",[]),linked_tour_rates=hotel_tours(db,item.id) if kind=="hotels" and item else [],title=config["title"],active=kind,kind=kind,config=config,items=items,item=item,values=defaults(kind,values),relations=relations,q=q,page=page,total=total,scoped=kind in SCOPED_KINDS,scope_filter=scope_filter,transport_filter=transport_filter,editor=editor,preview_relations=editor_relations(preview_rows),company_choices=company_choices(db, [v for v in [values.get("airline"),values.get("return_airline"),values.get("carrier"),vehicle.details.get("carrier") if vehicle else None] if v]) if kind in {"tickets","tours","train-vehicles","trains"} else [],train_carrier=vehicle.details.get("carrier", "") if vehicle else "")

@app.get("/admin/catalog-fields/{kind}",response_class=HTMLResponse)
def catalog_fields_page(request:Request,kind:str,db=Depends(session,scope="function")):
    require(request,db,"settings")
    if kind not in CATALOG: raise HTTPException(404)
    rows=definitions(db,kind)
    item=db.get(CatalogField,request.query_params.get("edit",""))
    if item and (item.kind!=kind or item.field_type=="builtin"): raise HTTPException(404)
    return render(request,db,"catalog-fields.html",title="ساختار "+CATALOG[kind]["title"],active="catalog-fields",kind=kind,config=CATALOG[kind],fields=rows,item=item,types=FIELD_TYPES,protected=protected,overrides={row.key:row for row in rows if row.field_type=="builtin"})

@app.post("/admin/catalog-fields/{kind}/save")
async def catalog_field_save(request:Request,kind:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"settings")
    if kind not in CATALOG: raise HTTPException(404)
    save_field(db,user,kind,data)
    return redirect("/admin/catalog-fields/"+kind,"تعریف فیلد ذخیره شد؛ فرم و قالب اکسل به‌روز شدند.")

@app.post("/admin/catalog-fields/{kind}/builtin/{key}/toggle")
async def catalog_builtin_toggle(request:Request,kind:str,key:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"settings")
    if kind not in CATALOG: raise HTTPException(404)
    toggle_builtin(db,user,kind,key)
    return redirect("/admin/catalog-fields/"+kind,"وضعیت فیلد تغییر کرد؛ اطلاعات قبلی حفظ شدند.")

@app.post("/admin/catalog/{kind}/save")
async def catalog_save(request:Request,kind:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"catalog")
    if kind not in CATALOG: raise HTTPException(404)
    item=db.get(Catalog,data.get("id")) if data.get("id") else None
    if data.get("id") and (not item or item.kind!=kind): raise HTTPException(404)
    uploads_before=len(db.info.get("new_uploads",[]))
    try:
        saved=await save_record(db,user,kind,data,item)
        db.flush()
    except (HTTPException,IntegrityError,StaleDataError) as exc:
        db.rollback()
        for path in db.info.get("new_uploads",[])[uploads_before:]: path.unlink(missing_ok=True)
        del db.info.get("new_uploads",[])[uploads_before:]
        if not isinstance(exc,HTTPException):
            stale=isinstance(exc,StaleDataError)
            priority=kind in {"countries","destinations"} and any(marker in str(exc) for marker in ["uq_country_priority","uq_destination_priority","travel_records.sort_order"])
            exc=HTTPException(409,"رکورد هم‌زمان تغییر کرده است؛ اطلاعات شما حفظ شد." if stale else "اولویت هم‌زمان تغییر کرده است؛ فهرست را تازه کنید و دوباره اولویت را انتخاب کنید." if priority else "شناسه تکراری است؛ شناسه دیگری وارد کنید.")
            if not stale: exc.catalog_errors=[dict(field="sort_order" if priority else "external_id",message=str(exc.detail))]
        if "application/json" in request.headers.get("accept",""):
            return JSONResponse({"detail":str(exc.detail),"errors":getattr(exc,"catalog_errors",[])},exc.status_code)
        values={}
        for field in catalog_config(db,kind)["fields"]:
            key=field["key"]
            if field["type"] in {"file","files"}: continue
            raw=data.getlist(key) if field["type"]=="multirelation" else data.get(key,"")
            if field["type"]=="repeat":
                try: raw=json.loads(raw or "[]")
                except (ValueError,TypeError): raw=[]
            if field["type"]=="checkbox": raw=raw=="on"
            values[key]=raw
        if "title_mode" in data: values["title_mode"]=str(data["title_mode"])
        request.state.catalog_values=values
        request.state.catalog_edit=str(data.get("id",""))
        request.state.catalog_copy=str(data.get("copy_from",""))
        request.state.catalog_copy_version=str(data.get("copy_version",""))
        request.state.catalog_errors=getattr(exc,"catalog_errors",[]) or [dict(message=str(exc.detail))]
        response=catalog_page(request,kind,db)
        response.status_code=exc.status_code
        return response
    if "application/json" in request.headers.get("accept",""):
        identifier=saved.id
        return JSONResponse({"ok":True,"redirect":"/admin/catalog/"+kind+"?edit="+str(identifier)+"&notice="+quote("محتوا با موفقیت ذخیره شد.")})
    return redirect("/admin/catalog/"+kind,"محتوا با موفقیت ذخیره شد.")

@app.post("/admin/catalog/{kind}/{item_id}/archive")
async def catalog_archive(request:Request,kind:str,item_id:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"catalog"); item=db.get(Catalog,item_id)
    if not item or item.kind!=kind: raise HTTPException(404)
    if data.get("version") and str(item.version)!=data["version"]: raise HTTPException(409,"این رکورد تغییر کرده است؛ فهرست را تازه کنید.")
    item.status="archived"; audit(db,user.username,"catalog.archived",item.id,item.title)
    return redirect("/admin/catalog/"+kind,"محتوا از سایت و فهرست فعال حذف شد؛ امکان بازیابی و سوابق خرید حفظ شدند.")

@app.post("/admin/catalog/{kind}/{item_id}/restore")
async def catalog_restore(request:Request,kind:str,item_id:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"catalog")
    item=db.get(Catalog,item_id)
    if kind not in CATALOG or not item or item.kind!=kind: raise HTTPException(404)
    if data.get("version") and str(item.version)!=data["version"]: raise HTTPException(409,"این رکورد تغییر کرده است؛ فهرست را تازه کنید.")
    if item.status!="archived": raise HTTPException(409,"این محتوا حذف نشده است.")
    item.status="draft"
    audit(db,user.username,"catalog.restored",item.id,item.title)
    return redirect("/admin/catalog/"+kind+"?edit="+item.id,"محتوا به‌صورت پیش‌نویس بازیابی شد؛ برای انتشار آن را بررسی کنید.")

@app.post("/admin/catalog/{kind}/{item_id}/delete")
async def catalog_delete(request:Request,kind:str,item_id:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"catalog")
    if kind not in CATALOG: raise HTTPException(404)
    from .catalog_delete import permanently_delete
    permanently_delete(db,user,kind,item_id,data.get("version"))
    return redirect("/admin/catalog/"+kind+"?view=deleted","رکورد برای همیشه حذف شد؛ سوابق حسابرسی حفظ شدند.")


def cases_access(request,db):
    user=require(request,db)
    if user.role=="content": raise HTTPException(403,"دسترسی به پرونده‌های مشتریان مجاز نیست.")
    return user

@app.get("/admin/cases",response_class=HTMLResponse)
def case_list(request:Request,db=Depends(session,scope="function")):
    cases_access(request,db)
    state=request.query_params.get("state",""); q=request.query_params.get("q","")[:100]
    query=select(Case,Customer).join(Customer,Customer.id==Case.customer_id)
    if state: query=query.where(Case.state==state)
    if q: query=query.where(or_(Case.code.ilike("%"+q+"%"),Customer.name.ilike("%"+q+"%"),Customer.phone.ilike("%"+q+"%")))
    rows=db.execute(query.order_by(Case.created_at.desc()).limit(100)).all()
    lead=db.get(TravelRequest,request.query_params.get("request",""))
    products=list(db.scalars(select(Catalog).where(Catalog.kind.in_(["tours","hotels","tickets","visas"]),Catalog.status=="published")))
    return render(request,db,"cases.html",title="پرونده‌های خرید",active="cases",rows=rows,state=state,q=q,lead=lead,customers=list(db.scalars(select(Customer).order_by(Customer.name))),products=products,departures=list(db.scalars(select(Departure).where(Departure.tour_id.in_([p.id for p in products])))),product_names={p.id:p.title for p in products},hotel_rates=list(db.scalars(select(Rate).where(Rate.record_id.in_([p.id for p in products if p.kind=="hotels"])))),hotels=[p for p in products if p.kind=="hotels"],policies=list(db.scalars(select(Policy).where(Policy.active==True))))

@app.post("/admin/cases")
async def create_case(request:Request,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"sales")
    customer=db.get(Customer,data.get("customer_id")); policy=db.get(Policy,data.get("policy_id"))
    if not customer or not policy or not policy.active: fail("مشتری و طرح اقساط معتبر انتخاب کنید.")
    title=str(data.get("title","")).strip(); terms=str(data.get("terms","")).strip()
    total=integer(data.get("total")); down=integer(data.get("down_payment")); guarantee=integer(data.get("guarantee_amount")); fee=integer(data.get("fee"))
    if not title or not terms or not 0<down<total or guarantee<=0 or total-down+fee<policy.months: fail("عنوان، شرایط، مبلغ ضمانت و مبلغ معتبر پیش‌پرداخت الزامی‌اند.")
    try: first_due=date.fromisoformat(str(data.get("first_due")))
    except ValueError: fail("تاریخ اولین سررسید معتبر نیست.")
    product_id=data.get("product_id") or None; product=None
    if product_id:
        product=db.get(Catalog,product_id)
        if not product or product.status!="published" or product.kind not in {"tours","hotels","tickets","visas"}: fail("خدمت قابل فروش نیست.")
    traveler_count,passport_required,travel_date,snapshot=travel_selection(db,data,product)
    lead=None
    if data.get("request_id"):
        lead=db.scalar(select(TravelRequest).where(TravelRequest.id==data["request_id"]).with_for_update())
        if not lead or lead.kind!="travel" or lead.customer_id!=customer.id or lead.case_id or lead.status=="closed": fail("درخواست برای ایجاد پرونده قابل استفاده نیست.")
    if lead and lead.train_details:
        rail=lead.train_details
        quoted=rail.get("quote")
        if product_id: fail("برای درخواست قطار، پیشنهاد اختصاصی کارشناس را انتخاب کنید.")
        rail_months=quoted["months"] if quoted else rail.get("months",12)
        if policy.months!=rail_months: fail("مدت طرح پرونده باید با دوره اقساط انتخاب‌شده در درخواست قطار برابر باشد.")
        if quoted and (total!=quoted["total"] or down!=quoted["down_payment"] or fee!=0):
            fail("مبالغ پرونده قطار باید با نسخه تأییدشده درخواست برابر باشند؛ سود در جمع کل محاسبه شده و کارمزد اضافه صفر است.")
        if traveler_count!=lead.travelers: fail("تعداد مسافران باید با درخواست قطار برابر باشد.")
        travel_date=lead.travel_date
        snapshot={"scope":"domestic","transport":"train","train":rail}
    if lead and lead.flight_details:
        flight=lead.flight_details["offer"]
        if policy.months != flight.get("installment_months",12):
            fail("دوره طرح پرونده باید با دوره اقساط انتخاب‌شده در درخواست پرواز برابر باشد.")
        if traveler_count != lead.travelers: fail("تعداد مسافران باید با درخواست پرواز برابر باشد.")
        snapshot={**snapshot,"scope":flight["scope"],"transport":"flight","flight":flight}
        travel_date=lead.travel_date
        passport_required=passport_required or flight["scope"]=="international"
    if lead and lead.tour_details:
        selected_tour = lead.tour_details
        if policy.months != selected_tour["installment_months"]:
            fail("دوره طرح پرونده باید با دوره اقساط انتخاب‌شده در درخواست تور برابر باشد.")
        if traveler_count != lead.travelers:
            fail("تعداد مسافران باید با درخواست تور برابر باشد.")
        if product_id and product_id != selected_tour["tour_id"]:
            fail("خدمت پرونده باید همان تور درخواست‌شده باشد.")
        snapshot = {**snapshot, "scope": selected_tour["scope"], "transport": selected_tour["transport"]["transport"], "tour": selected_tour}
        travel_date = lead.travel_date
        passport_required = passport_required or selected_tour["scope"] == "international"
    item=Case(code="QR-"+now().strftime("%y%m%d")+"-"+secrets.token_hex(3).upper(),customer_id=customer.id,product_id=product_id,title=title[:240],total=total,down_payment=down,fee=fee,months=policy.months,guarantee_amount=guarantee,original_required=policy.original_required,first_due=first_due,terms=terms,travel_date=travel_date,traveler_count=traveler_count,passport_required=passport_required,travel_snapshot=snapshot)
    db.add(item); db.flush(); audit(db,user.username,"case.created",item.id,item.code)
    if lead:
        item.checkout_snapshot = {"version": 1, "source_request_id": lead.id, "awaiting_consent": True}
        lead.case_id=item.id; lead.status="quoted"; lead.updated_at=now()
        db.add(RequestMessage(request_id=lead.id,author_kind="staff",author_name=user.name,body="پیشنهاد اقساطی با شماره "+item.code+" آماده شد؛ شرایط را در پرونده بررسی کنید."))
        audit(db,user.username,"request.converted",lead.id,item.code)
    notify(db,item,"پیشنهاد خرید اقساطی شما آماده است. پیش از پرداخت، شرایط پرونده را بررسی کنید.")
    return redirect("/admin/cases/"+item.id,"پرونده ایجاد شد.")

@app.get("/admin/cases/{case_id}",response_class=HTMLResponse)
def case_detail(request:Request,case_id:str,db=Depends(session,scope="function")):
    cases_access(request,db); item=db.get(Case,case_id)
    if not item: raise HTTPException(404)
    return render(request,db,"case.html",title=item.code,active="cases",case=item,customer=db.get(Customer,item.customer_id),passenger_submission=latest_passengers(db,item),passenger_data=passenger_payload(db,item),payments=list(db.scalars(select(Payment).where(Payment.case_id==case_id).order_by(Payment.created_at.desc()))),guarantees=list(db.scalars(select(Guarantee).where(Guarantee.case_id==case_id).order_by(Guarantee.revision.desc()))),installments=list(db.scalars(select(Installment).where(Installment.case_id==case_id).order_by(Installment.number))),events=list(db.scalars(select(Activity).where(Activity.target==case_id).order_by(Activity.created_at.desc()).limit(60))),notes=list(db.scalars(select(Note).where(Note.case_id==case_id).order_by(Note.created_at.desc()))),received=deposited(db,item),refunds=list(db.scalars(select(Refund).where(Refund.case_id==case_id))),gateway_attempts=list(db.scalars(select(GatewayAttempt).where(GatewayAttempt.case_id==case_id).order_by(GatewayAttempt.created_at.desc()))))

async def submit_payment(db,case,data,actor):
    if case.payment_mode == "cash": fail("خرید نقدی فقط با پرداخت کامل درگاه تأیید می‌شود و پرداخت قسط ندارد.")
    if is_demo_case(case): fail("پرونده آزمایشی است؛ رسید واقعی برای آن ثبت نکنید.")
    kind=str(data.get("kind","deposit")); amount=integer(data.get("amount")); reference=str(data.get("reference","")).strip()
    if kind == "deposit" and is_checkout_case(case):
        fail("پیش‌پرداخت این خرید فقط از درگاه و پس از تأیید مستقیم بانک پذیرفته می‌شود؛ رسید دستی جایگزین آن نیست.")
    if case.state=="cancelled" or kind not in {"deposit","installment"} or not amount or len(reference)<4 or len(reference)>160: fail("نوع، مبلغ و شماره پیگیری معتبر لازم است.")
    if kind=="deposit" and case.state not in {"awaiting_deposit","deposit_review"}: fail("مرحله پیش‌پرداخت این پرونده بسته است.")
    if kind=="installment" and not case.contract_accepted_at: fail("قرارداد و برنامه اقساط هنوز فعال نشده‌اند.")
    file_id=await save_upload(db,data.get("file"),True,case.id)
    if not file_id: fail("رسید پرداخت را بارگذاری کنید.")
    db.add(Payment(case_id=case.id,kind=kind,amount=amount,reference=reference,file_id=file_id))
    if kind=="deposit": case.state="deposit_review"
    audit(db,actor,"payment.submitted",case.id,"رسید برای تطبیق بانکی ثبت شد.")

@app.post("/admin/cases/{case_id}/payment")
async def payment_submit(request:Request,case_id:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"finance"); case=lock_case(db,case_id)
    await submit_payment(db,case,data,user.username)
    return redirect("/admin/cases/"+case_id,"رسید ثبت شد و منتظر تأیید وصول است.")

@app.post("/admin/payments/{payment_id}/review")
async def payment_review(request:Request,payment_id:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"finance")
    review_payment(db,user,payment_id,str(data.get("decision")),str(data.get("note","")))
    return redirect("/admin/cases/"+db.get(Payment,payment_id).case_id,"نتیجه بررسی پرداخت ثبت شد.")

async def submit_guarantee(db,case,data,actor):
    if case.payment_mode == "cash": fail("خرید نقدی چک ضمانت ندارد.")
    deposit_gate(db,case)
    if case.state not in {"awaiting_guarantee","correction","guarantee_rejected"}: fail("ارسال چک در این مرحله مجاز نیست.")
    sayad=digits(data.get("sayad","")); national_id=digits(data.get("national_id","")); amount=integer(data.get("amount"))
    required={key:str(data.get(key,"")).strip() for key in ["holder","bank","due","beneficiary"]}
    if any(not v for v in required.values()) or not sayad.isdigit() or len(sayad)!=16 or not national_id.isdigit() or len(national_id)!=10 or not amount: fail("مشخصات کامل چک، کد ملی ۱۰ رقمی و شناسه صیادی ۱۶ رقمی لازم است.")
    if is_checkout_case(case) and amount != case.guarantee_amount: fail("مبلغ چک باید با مبلغ ضمانت خرید برابر باشد.")
    try: date.fromisoformat(required["due"])
    except ValueError: fail("تاریخ سررسید چک معتبر نیست.")
    if len(required["holder"])>160 or len(required["bank"])>100 or len(required["beneficiary"])>160: fail("مشخصات چک بیش از حد طولانی است.")
    existing=db.scalar(select(Guarantee).where(Guarantee.active_sayad==sayad,Guarantee.case_id!=case.id))
    if existing: fail("این چک در پرونده دیگری استفاده شده است.")
    file_id=await save_upload(db,data.get("file"),True,case.id)
    if not file_id: fail("تصویر چک را بارگذاری کنید.")
    previous=latest_guarantee(db,case)
    if previous:
        previous.active_sayad=None
        db.flush()
    db.add(Guarantee(case_id=case.id,revision=previous.revision+1 if previous else 1,sayad=sayad,active_sayad=sayad,national_id=national_id,amount=amount,file_id=file_id,**required))
    case.state="guarantee_review"; case.financial_approved_by=None
    audit(db,actor,"guarantee.submitted",case.id,"نسخه جدید ضمانت برای بررسی مالی ارسال شد.")

@app.post("/admin/cases/{case_id}/guarantee")
async def guarantee_submit(request:Request,case_id:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"finance"); case=lock_case(db,case_id)
    await submit_guarantee(db,case,data,user.username)
    return redirect("/admin/cases/"+case_id,"چک برای بررسی ثبت شد.")

@app.post("/admin/guarantees/{item_id}/review")
async def guarantee_review(request:Request,item_id:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"finance")
    review_guarantee(db,user,item_id,str(data.get("decision")),str(data.get("note","")),data.get("original")=="on",data.get("registry")=="on")
    return redirect("/admin/cases/"+db.get(Guarantee,item_id).case_id,"نتیجه بررسی ضمانت ثبت شد.")

@app.post("/admin/cases/{case_id}/approve")
async def final_approval(request:Request,case_id:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"approve"); approve_case(db,user,case_id)
    return redirect("/admin/cases/"+case_id,"تأیید نهایی مالی ثبت شد؛ ادامه برای مشتری باز است.")

@app.post("/admin/cases/{case_id}/issue")
async def issue(request:Request,case_id:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"operations"); case=lock_case(db,case_id)
    if is_demo_case(case): fail("پرونده آزمایشی است؛ صدور واقعی بلیط یا واچر مجاز نیست.")
    if not case.financial_approved_by or not case.contract_accepted_at or case.booking_state!="pending" or case.state not in {"contracted","settled"}: fail("صدور به تأیید مالی و پذیرش قرارداد توسط خود مشتری نیاز دارد.")
    from .booking_review import final_review_required
    final_review_required(case)
    passengers=latest_passengers(db,case)
    if not passengers or passengers.status not in {"saved", "approved"} or len(passengers.passengers)!=case.traveler_count: fail("مشخصات و مدارک مسافران باید پیش از صدور تکمیل شود.")
    reference=await record_issuance(db,case,passengers,data)
    case.booking_state="issued"; case.supplier_reference=reference
    if case.state!="settled": case.state="active"
    audit(db,user.username,"booking.issued",case.id,reference)
    notify(db,case,"اسناد سفر شما صادر شد.")
    return redirect("/admin/cases/"+case_id,"صدور ثبت شد.")

@app.post("/admin/cases/{case_id}/note")
async def add_note(request:Request,case_id:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db); cases_access(request,db); case=lock_case(db,case_id)
    if user.role=="auditor": raise HTTPException(403)
    body=str(data.get("body","")).strip()
    if not body or len(body)>5000: fail("متن یادداشت معتبر نیست.")
    internal=data.get("internal")=="on"
    db.add(Note(case_id=case_id,actor=user.name,body=body,internal=internal))
    if not internal: notify(db,case,body)
    audit(db,user.username,"case.note",case_id,"یادداشت داخلی" if internal else "پیام به مشتری")
    return redirect("/admin/cases/"+case_id,"یادداشت ثبت شد.")

@app.post("/admin/cases/{case_id}/refund")
async def request_refund(request:Request,case_id:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"finance"); case=lock_case(db,case_id)
    if is_demo_case(case): fail("پرداخت آزمایشی وجه واقعی ندارد و قابل استرداد نیست.")
    amount=integer(data.get("amount")); reason=str(data.get("reason","")).strip()
    received=db.scalar(select(func.coalesce(func.sum(Payment.amount),0)).where(Payment.case_id==case_id,Payment.status=="approved"))
    allocated=db.scalar(select(func.coalesce(func.sum(Refund.amount),0)).where(Refund.case_id==case_id,Refund.status!="rejected"))
    if not reason or amount<=0 or amount>received-allocated: fail("علت و مبلغ استرداد تا سقف وجوه وصول‌شده الزامی است.")
    if case.contract_accepted_at: fail("استرداد قرارداد فعال نیازمند تعیین تکلیف تعهدات و الحاقیه است؛ از لغو مستقیم جلوگیری شد.")
    db.add(Refund(case_id=case_id,amount=amount,reason=reason)); case.state="cancelled"
    audit(db,user.username,"refund.requested",case_id,reason)
    notify(db,case,"پرونده متوقف و درخواست استرداد برای رسیدگی مالی ثبت شد.")
    return redirect("/admin/cases/"+case_id,"درخواست استرداد ثبت شد.")

@app.post("/admin/refunds/{item_id}/review")
async def refund_review(request:Request,item_id:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"approve"); item=db.get(Refund,item_id)
    if not item: raise HTTPException(404)
    case=lock_case(db,item.case_id); db.refresh(item)
    decision=data.get("decision")
    if decision=="approved" and item.status=="pending": item.status="approved"
    elif decision=="paid" and item.status=="approved":
        reference=str(data.get("reference","")).strip()
        if len(reference)<4: fail("شناسه انتقال واقعی وجه لازم است.")
        item.status="paid"; item.reference=reference
        notify(db,case,"بازپرداخت وجه انجام شد؛ شناسه انتقال: "+reference)
    else: fail("گذار وضعیت استرداد مجاز نیست.")
    item.reviewed_by=user.id; audit(db,user.username,"refund."+item.status,case.id,str(item.amount))
    return redirect("/admin/cases/"+case.id,"وضعیت استرداد ثبت شد.")

@app.post("/admin/guarantees/{item_id}/release")
async def release(request:Request,item_id:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"approve"); item=db.get(Guarantee,item_id)
    if not item: raise HTTPException(404)
    case=lock_case(db,item.case_id)
    cancellation_complete=case.state=="cancelled" and db.scalar(select(func.count()).select_from(Refund).where(Refund.case_id==case.id,Refund.status!="paid"))==0
    if (case.state!="settled" and not cancellation_complete) or item.released_at: fail("آزادسازی پس از تسویه کامل یا تکمیل استرداد پرونده لغوشده و فقط یک بار مجاز است.")
    note=str(data.get("note","")).strip()
    if not note: fail("مشخصات تحویل و رسید را ثبت کنید.")
    item.released_at=now(); item.active_sayad=None; audit(db,user.username,"guarantee.released",case.id,note)
    return redirect("/admin/cases/"+case.id,"تحویل ضمانت ثبت شد.")

@app.get("/admin/customers",response_class=HTMLResponse)
def customers(request:Request,db=Depends(session,scope="function")):
    cases_access(request,db); q=request.query_params.get("q","")[:100]
    query=select(Customer)
    if q: query=query.where(or_(Customer.name.ilike("%"+q+"%"),Customer.phone.ilike("%"+q+"%")))
    return render(request,db,"customers.html",title="مشتریان و فروش",active="customers",items=list(db.scalars(query.order_by(Customer.created_at.desc()).limit(100))),q=q)

@app.post("/admin/customers")
async def customer_create(request:Request,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"sales")
    name=str(data.get("name","")).strip(); phone=digits(data.get("phone",""))
    if not name or not phone.startswith("09") or not phone.isdigit() or len(phone)!=11: fail("نام و شماره موبایل معتبر وارد کنید.")
    customer=Customer(name=name[:160],phone=phone,national_id=digits(data.get("national_id","")),address=str(data.get("address","")),external_user_id=str(data.get("external_user_id","")).strip() or None)
    if customer.external_user_id: customer.external_user_id=verify_website_account(db,customer,customer.external_user_id)
    if customer.national_id and (len(customer.national_id)!=10 or not customer.national_id.isdigit()): fail("کد ملی باید ۱۰ رقم باشد.")
    db.add(customer); db.flush(); audit(db,user.username,"customer.created",customer.id)
    return redirect("/admin/customers","مشتری ثبت شد.")

def verify_website_account(db,customer,identifier):
    from uuid import UUID
    try: identifier=str(UUID(identifier))
    except (ValueError,TypeError): fail("شناسه حساب سایت معتبر نیست.")
    account=db.get(WebsiteUser,identifier)
    if not account or not account.phone or account.phone!=customer.phone: fail("حساب سایت باید وجود داشته باشد و شماره موبایل آن با مشتری یکسان باشد.")
    return identifier

@app.post("/admin/customers/{customer_id}/link")
async def customer_link(request:Request,customer_id:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"sales")
    customer=db.scalar(select(Customer).where(Customer.id==customer_id).with_for_update())
    if not customer: raise HTTPException(404)
    if customer.external_user_id: fail("این مشتری قبلاً متصل شده است؛ اتصال حساب مالی قابل جایگزینی نیست.")
    customer.external_user_id=verify_website_account(db,customer,str(data.get("external_user_id","")))
    audit(db,user.username,"customer.linked",customer.id)
    return redirect("/admin/customers","حساب مشتری متصل شد.")

@app.get("/admin/queue/{kind}",response_class=HTMLResponse)
def queue(request:Request,kind:str,db=Depends(session,scope="function")):
    require(request,db,"finance")
    if kind=="deposits": rows=db.execute(select(Payment,Case,Customer).join(Case,Case.id==Payment.case_id).join(Customer,Customer.id==Case.customer_id).where(Payment.status=="pending").order_by(Payment.created_at)).all(); title="بررسی واریزها"
    elif kind=="guarantees": rows=db.execute(select(Guarantee,Case,Customer).join(Case,Case.id==Guarantee.case_id).join(Customer,Customer.id==Case.customer_id).where(Guarantee.status=="pending").order_by(Guarantee.created_at)).all(); title="چک‌های ضمانت"
    else: raise HTTPException(404)
    return render(request,db,"queue.html",title=title,active=kind,rows=rows,kind=kind)

@app.get("/admin/installments",response_class=HTMLResponse)
def installments_page(request:Request,db=Depends(session,scope="function")):
    require(request,db,"finance")
    rows=db.execute(select(Installment,Case,Customer).join(Case,Case.id==Installment.case_id).join(Customer,Customer.id==Case.customer_id).order_by(Installment.due).limit(200)).all()
    return render(request,db,"installments.html",title="اقساط و وصول مطالبات",active="installments",rows=rows,today=date.today())

@app.get("/admin/files/{file_id}")
def download_file(request:Request,file_id:str,w:int|None=None,db=Depends(session,scope="function")):
    user=require(request,db); item=db.get(ManagedFile,file_id)
    if not item: raise HTTPException(404)
    if item.private and not (PERMISSIONS.get(user.role,set()) & {"finance","approve","operations","reports"}): raise HTTPException(403,"دسترسی به مدارک خصوصی مجاز نیست.")
    if not item.private:
        return image_response(request,item,w,public=False)
    audit(db,user.username,"file.downloaded",item.case_id or item.id,item.id)
    return FileResponse(UPLOADS/item.path,media_type=item.mime,filename=item.name,content_disposition_type="attachment",headers={"Cache-Control":"no-store"})

@app.get("/admin/media",response_class=HTMLResponse)
def media(request:Request,db=Depends(session,scope="function")):
    require(request,db,"catalog")
    return render(request,db,"media.html",title="کتابخانه تصاویر",active="media",items=list(db.scalars(select(ManagedFile).where(ManagedFile.private==False).order_by(ManagedFile.created_at.desc()).limit(100))))

@app.get("/admin/reports",response_class=HTMLResponse)
def reports(request:Request,db=Depends(session,scope="function")):
    require(request,db,"reports")
    real_case = Case.checkout_snapshot["demo_payment"].as_boolean().is_not(True)
    received=db.scalar(select(func.coalesce(func.sum(Payment.amount),0)).join(Case,Payment.case_id==Case.id).where(Payment.status=="approved",real_case))
    balance=db.scalar(select(func.coalesce(func.sum(Installment.amount-Installment.paid),0)).join(Case,Installment.case_id==Case.id).where(real_case))
    overdue=db.scalar(select(func.coalesce(func.sum(Installment.amount-Installment.paid),0)).join(Case,Installment.case_id==Case.id).where(Installment.due<date.today(),real_case))
    refunds=db.scalar(select(func.coalesce(func.sum(Refund.amount),0)).join(Case,Refund.case_id==Case.id).where(Refund.status=="paid",real_case))
    return render(request,db,"reports.html",title="گزارش مدیریتی و مالی",active="reports",received=received,balance=balance,overdue=overdue,refunds=refunds,states=dict(db.execute(select(Case.state,func.count()).where(real_case).group_by(Case.state)).all()))

@app.get("/admin/audit",response_class=HTMLResponse)
def audit_page(request:Request,db=Depends(session,scope="function")):
    require(request,db,"reports")
    return render(request,db,"audit.html",title="تاریخچه اقدامات",active="audit",items=list(db.scalars(select(Activity).order_by(Activity.created_at.desc()).limit(200))))

@app.get("/admin/staff",response_class=HTMLResponse)
def staff_page(request:Request,db=Depends(session,scope="function")):
    require(request,db,"staff")
    return render(request,db,"staff.html",title="کاربران و دسترسی‌ها",active="staff",items=list(db.scalars(select(Staff).order_by(Staff.created_at))))

@app.get("/admin/password",response_class=HTMLResponse)
def password_page(request:Request,db=Depends(session,scope="function")):
    require(request,db)
    return render(request,db,"password.html",title="تغییر رمز عبور",active="password")

@app.post("/admin/password")
async def password_change(request:Request,db=Depends(session,scope="function")):
    from argon2.exceptions import VerificationError
    user,data=await form_data(request,db)
    try: valid=passwords.verify(user.password_hash,str(data.get("current","")))
    except VerificationError: valid=False
    new=str(data.get("password",""))
    if not valid: fail("رمز فعلی صحیح نیست.")
    if not 14<=len(new)<=512 or new!=data.get("confirmation"): fail("رمز جدید و تکرار آن یکسان و حداقل ۱۴ کاراکتر باشند.")
    user.password_hash=passwords.hash(new)
    db.execute(delete(LoginSession).where(LoginSession.staff_id==user.id))
    audit(db,user.username,"staff.password_changed",user.id)
    response=redirect("/admin/login"); response.delete_cookie(COOKIE,path="/admin"); return response

@app.post("/admin/staff")
async def staff_create(request:Request,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"staff"); role=data.get("role"); username=str(data.get("username","")).lower().strip(); password=str(data.get("password","")); name=str(data.get("name","")).strip()
    if role not in ROLES or not username or not name or len(password)<14: fail("نام، نقش و رمز عبور حداقل ۱۴ کاراکتری لازم است.")
    item=Staff(username=username[:100],name=name[:160],role=role,password_hash=passwords.hash(password)); db.add(item); db.flush()
    audit(db,user.username,"staff.created",item.id,role)
    return redirect("/admin/staff","حساب کارمند ایجاد شد.")

@app.post("/admin/staff/{staff_id}/toggle")
async def staff_toggle(request:Request,staff_id:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"staff"); item=db.get(Staff,staff_id)
    if not item or item.id==user.id: fail("حساب فعلی را نمی‌توانید غیرفعال کنید.")
    item.active=not item.active
    db.execute(delete(LoginSession).where(LoginSession.staff_id==item.id))
    audit(db,user.username,"staff.toggled",item.id,str(item.active))
    return redirect("/admin/staff","وضعیت دسترسی تغییر کرد.")

@app.get("/admin/settings",response_class=HTMLResponse)
def settings(request:Request,db=Depends(session,scope="function")):
    require(request,db,"settings")
    from .flight_pricing import default_flight_months
    from .train_rules import default_installment_months
    checkout_setting=db.get(Setting,"purchase_checkout")
    return render(request,db,"settings.html",title="شرایط اقساط و تنظیمات",active="settings",policies=list(db.scalars(select(Policy).order_by(Policy.months))),bank=db.get(Setting,"bank"),flight_default_months=default_flight_months(db),train_default_months=default_installment_months(db),checkout_guarantee_bps=checkout_setting.value.get("guarantee_bps",10000) if checkout_setting else 10000)

@app.post("/admin/settings")
async def settings_save(request:Request,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"settings")
    if data.get("section")=="purchase_checkout":
        bps=integer(data.get("guarantee_bps"))
        if not 10000<=bps<=50000: fail("ضریب ضمانت باید از ۱۰۰۰۰ تا ۵۰۰۰۰ واحد پایه باشد (۱۰۰ تا ۵۰۰ درصد مانده تعهد).")
        item=db.get(Setting,"purchase_checkout")
        if item: item.value={**item.value,"guarantee_bps":bps}
        else: db.add(Setting(key="purchase_checkout",value={"guarantee_bps":bps}))
    elif data.get("section")=="train_finance":
        months=integer(data.get("default_months"))
        if months not in {3,4,6,9,12}: fail("دوره انتخابی معتبر نیست.")
        item=db.get(Setting,"train_finance")
        if item: item.value={**item.value,"default_months":months}
        else: db.add(Setting(key="train_finance",value={"default_months":months}))
    elif data.get("section")=="flight_installments":
        from .flight_pricing import FLIGHT_PERIODS
        months=integer(data.get("default_months"))
        if months not in FLIGHT_PERIODS: fail("دوره پیش‌فرض پرواز باید ۳، ۴، ۶، ۹ یا ۱۲ ماه باشد.")
        item=db.get(Setting,"flight_installments")
        value={"default_months":months}
        if item: item.value=value
        else: db.add(Setting(key="flight_installments",value=value))
    elif data.get("section")=="bank":
        value={key:str(data.get(key,""))[:200] for key in ["bank","holder","iban","account"]}
        item=db.get(Setting,"bank")
        if item: item.value=value
        else: db.add(Setting(key="bank",value=value))
    else:
        months=integer(data.get("months"))
        if months not in {3,4,6,9,12}: fail("دوره انتخابی معتبر نیست.")
        db.add(Policy(name=str(data.get("name",""))[:160] or f"طرح {months} ماهه",months=months,original_required=data.get("original")=="on",terms=str(data.get("terms",""))))
    audit(db,user.username,"settings.saved","settings",str(data.get("section")))
    return redirect("/admin/settings","تنظیمات برای پرونده‌های بعدی ذخیره شد.")

@app.get("/admin/pricing",response_class=HTMLResponse)
def pricing(request:Request,db=Depends(session,scope="function")):
    require(request,db,"finance")
    return render(request,db,"pricing.html",title="نرخ ارز و مدیریت قیمت‌ها",active="pricing",price_fields=PRICE_FIELDS,exchange_cards=currency_cards(db),products=list(db.scalars(select(Catalog).where(Catalog.kind.in_(["tours","hotels","tickets","visas"]),Catalog.status!="archived").order_by(Catalog.title))))

@app.post("/admin/pricing")
async def pricing_save(request:Request,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"finance")
    if data.get("section")=="currency":
        state=save_currency(db,user,data)
        message={"save":"نرخ ذخیره شد.","enable":"نرخ در محاسبات اعمال شد.","disable":"نرخ ذخیره می‌ماند و در خریدهای جدید اعمال نمی‌شود."}[data["action"]]
        if "application/json" in request.headers.get("accept",""):
            return JSONResponse({"ok":True,"detail":message,"currency":state})
        return redirect("/admin/pricing",message)
    else:
        change_prices(db,user,data)
    return redirect("/admin/pricing","قیمت‌های کاتالوگ به‌روز شدند؛ قراردادهای قبلی ثابت می‌مانند.")

@app.get("/admin/imports",response_class=HTMLResponse)
def imports(request:Request,db=Depends(session,scope="function")):
    user=require(request,db,"catalog")
    batch=db.get(ImportBatch,request.query_params.get("batch",""))
    if batch and batch.actor!=user.id: raise HTTPException(404)
    tour=db.get(Catalog,request.query_params.get("tour",""))
    selected=tour.id if tour and tour.kind=="tours" and tour.status!="archived" else ""
    return import_page(request,db,batch,selected_tour=selected)

def import_page(request,db,batch=None,error="",tour_error="",selected_tour="",combined=False):
    from . import tour_price_import
    cities=sorted({city for city in db.scalars(select(Catalog.details["city"].as_string()).where(Catalog.kind=="hotels",Catalog.status!="archived")) if city})
    hotel_batch=hotel_import.is_hotel_batch(batch)
    return render(request,db,"imports.html",title="ورود و خروج Excel",active="imports",batch=batch,sources=list(db.scalars(select(Integration).order_by(Integration.created_at.desc()))),cities=cities,
                  hotel_batch=hotel_batch,hotel_report=hotel_import.report(batch.rows) if hotel_batch else None,hotel_guide=hotel_import.guide_rows(),import_error=error,
                  tour_batch=tour_price_import.is_batch(batch),tour_report=tour_price_import.report(db,batch),tour_revision=tour_price_import.revision(batch) if tour_price_import.is_batch(batch) else "",tour_price_guide=tour_price_import.guide_rows(),tour_import_error=tour_error,selected_tour=selected_tour or (batch.rows[0].get("tour_id","") if tour_price_import.is_batch(batch) else ""),
                  combined_import=combined or bool(batch and batch.rows and batch.rows[0].get("__combined")),
                  tours=list(db.scalars(select(Catalog).where(Catalog.kind=="tours",Catalog.status!="archived").order_by(Catalog.title))))

@app.get("/admin/imports/tour-prices/combined-template")
def combined_tour_template(request:Request,db=Depends(session,scope="function")):
    from .combined_tour_import import TEMPLATE
    require(request,db,"catalog")
    return FileResponse(TEMPLATE,filename="tour-combined-hotels-template.xlsx",media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

@app.get("/admin/imports/tour-prices/template")
def tour_price_template(request:Request,db=Depends(session,scope="function")):
    from .tour_price_import import TEMPLATE
    require(request,db,"catalog")
    return FileResponse(TEMPLATE,filename="tour-price-by-date-template.xlsx",media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

@app.post("/admin/imports/tour-prices/preview")
async def tour_price_preview(request:Request,db=Depends(session,scope="function")):
    from . import tour_price_import
    user,data=await form_data(request,db,"catalog")
    try:
        if data.get("pricing_mode") == "combined":
            from .combined_tour_import import read_packages
            raw=await read_packages(data.get("file"))
        else:
            sheets=await read_sheets(data.get("file"),locations=True,money_columns={column for column,key in tour_price_import.COLUMNS.items() if key in tour_price_import.MONEY_KEYS},table_columns=tour_price_import.COLUMNS)
            if set(sheets)!={"قیمت تور"}: fail("فقط شیت «قیمت تور» و «راهنما» را در قالب نگه دارید.")
            raw=sheets["قیمت تور"]
            if raw: tour_price_import.check_columns(set(raw[0]) - {"__excel_row","__excel_errors","__excel_warnings"})
        rows=tour_price_import.prepare(db,str(data.get("tour_id","")),raw)
        batch=ImportBatch(kind="tours",actor=user.id,rows=rows,status="invalid" if any(r["errors"] for r in rows) else "preview")
        db.add(batch); db.flush()
        audit(db,user.username,"tour_prices.preview",batch.id,str(len(rows)))
        return redirect("/admin/imports?batch="+batch.id)
    except HTTPException as exc:
        response=import_page(request,db,tour_error=str(exc.detail),selected_tour=str(data.get("tour_id","")),combined=data.get("pricing_mode")=="combined"); response.status_code=exc.status_code
        return response

def workbook_response(book,name):
    stream=io.BytesIO(); book.save(stream); stream.seek(0)
    return StreamingResponse(stream,media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",headers={"Content-Disposition":f'attachment; filename="{name}.xlsx"'})

@app.get("/admin/imports/template/{kind}")
def import_template(request:Request,kind:str,db=Depends(session,scope="function")):
    require(request,db,"catalog")
    if kind not in CATALOG: raise HTTPException(404)
    if kind=="hotels" and request.query_params.get("format")!="advanced":
        return FileResponse(hotel_import.TEMPLATE,filename="hotel-import-template.xlsx",media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    wb=Workbook(); ws=wb.active; ws.title="Data"
    fields=[field["key"] for field in catalog_config(db,kind)["fields"] if field["type"] not in {"file","files","repeat"}]
    if "external_id" not in fields: fields.insert(0,"external_id")
    ws.append(fields)
    help_sheet=wb.create_sheet("Guide"); help_sheet.append(["شناسه external_id اجباری و یکتا است. ورود دوباره، رکورد همان شناسه را به‌روز می‌کند."])
    help_sheet.append(["برای ستون‌های ارتباطی از شناسه همگام‌سازی رکورد مرتبط استفاده کنید. چند شناسه را با | جدا کنید."])
    if kind in SCOPED_KINDS:
        help_sheet.append(["scope: domestic = داخل ایران، international = خارج از ایران؛ برای انتشار اجباری است. فیلدهای نامرتبط با محدوده یا نوع سفر نادیده گرفته و پاک می‌شوند. مبلغ و ارز خودکار تبدیل نمی‌شوند."])
    for field in catalog_config(db,kind)["fields"]:
        if field["key"] in fields: help_sheet.append([field["key"],field["label"],str(field.get("options") or ""),"الزامی برای انتشار" if field.get("publish_required") else ("الزامی" if field["required"] else "اختیاری"),json.dumps(field.get("when",{}),ensure_ascii=False)])
        if field["type"]=="repeat":
            child=wb.create_sheet(field["key"])
            child.append(["parent_id",*[c[0] for c in field["options"]]])
            if field.get("column_rules"): help_sheet.append([field["key"],"شرط ستون‌های جزئیات",json.dumps(field["column_rules"],ensure_ascii=False)])
    help_sheet.append(["در شیت جزئیات، parent_id همان external_id ردیف اصلی است. وجود شیت جزئیات به معنی جایگزینی کامل همان جزئیات برای ردیف‌های فایل است؛ حذف شیت از فایل یعنی حفظ جزئیات قبلی."])
    return workbook_response(wb,"ghestiroo-"+kind)

@app.get("/admin/imports/export/{kind}")
def export_catalog(request:Request,kind:str,db=Depends(session,scope="function")):
    require(request,db,"catalog")
    if kind not in CATALOG: raise HTTPException(404)
    if kind=="hotels" and request.query_params.get("format")!="advanced":
        query=select(Catalog).where(Catalog.kind==kind,Catalog.status!="archived").order_by(Catalog.created_at)
        city=request.query_params.get("city","").strip()
        if city: query=query.where(Catalog.details["city"].as_string()==city)
        items=list(db.scalars(query.limit(1001)))
        if len(items)>1000: fail("حداکثر ۱۰۰۰ هتل را در یک خروجی دریافت کنید؛ شهر را انتخاب کنید.")
        return workbook_response(hotel_import.export_workbook(db,items),"ghestiroo-hotels")
    fields=[f for f in catalog_config(db,kind)["fields"] if f["type"] not in {"file","files","repeat"}]
    keys=[f["key"] for f in fields]
    if "external_id" not in keys: keys.insert(0,"external_id")
    wb=Workbook(); ws=wb.active; ws.title="Data"; ws.append(keys)
    repeats={}
    for field in catalog_config(db,kind)["fields"]:
        if field["type"]=="repeat":
            sheet=wb.create_sheet(field["key"]); sheet.append(["parent_id",*[c[0] for c in field["options"]]])
            repeats[field["key"]]=(sheet,field)
    query=select(Catalog).where(Catalog.kind==kind,Catalog.status!="archived").order_by(Catalog.created_at)
    items=list(db.scalars(query.limit(1001)))
    if len(items)>1000: fail("حداکثر ۱۰۰۰ رکورد را در یک خروجی دریافت کنید.")
    city=request.query_params.get("city","").strip()
    for item in items:
        if city and item.details.get("city")!=city: continue
        values={**item.details,"external_id":item.external_id or item.id,"title":item.title,"price":item.price,"currency":item.currency,"status":item.status,"sort_order":item.sort_order}
        for field in fields:
            if field["type"] not in {"relation","multirelation"}: continue
            identifiers=values.get(field["key"]) or []
            if isinstance(identifiers,str): identifiers=[identifiers]
            values[field["key"]]="|".join((r.external_id or r.id) for identifier in identifiers if (r:=db.get(Catalog,identifier)))
        ws.append([values.get(key,"") for key in keys])
        for key,(sheet,field) in repeats.items():
            for row in item.details.get(key,[]): sheet.append([values["external_id"],*[row.get(c[0],"") for c in field["options"]]])
    # Treat all exported text as literal cells, including strings beginning with '='.
    for sheet in wb:
        for row in sheet:
            for cell in row:
                if isinstance(cell.value,str): cell.data_type="s"
    return workbook_response(wb,"ghestiroo-export-"+kind)

@app.post("/admin/imports/preview")
async def import_preview(request:Request,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"catalog"); kind=str(data.get("kind")); upload=data.get("file")
    if kind not in CATALOG or not getattr(upload,"filename","").lower().endswith(".xlsx"): fail("فایل XLSX و نوع اطلاعات معتبر انتخاب کنید.")
    try:
        sheets=await read_sheets(upload,locations=kind=="hotels",ignored_columns=hotel_import.IGNORED_COLUMNS if kind=="hotels" else ())
        if kind=="hotels" and "Hotels" in sheets:
            if set(sheets)-{"Hotels"}: fail("برای قالب فارسی هتل فقط شیت Hotels و شیت راهنما مجاز است؛ نرخ و اتاق را با قالب پیشرفته وارد کنید.")
            rows=await hotel_import.preview_rows(db,user,sheets["Hotels"])
            batch=ImportBatch(kind=kind,actor=user.id,rows=rows,status="invalid" if any(row["errors"] for row in rows) else "preview")
            db.add(batch); db.flush()
            audit(db,user.username,"import.preview",batch.id,json.dumps(hotel_import.report(rows)))
            return redirect("/admin/imports?batch="+batch.id)
    except HTTPException as exc:
        response=import_page(request,db,error=str(exc.detail)); response.status_code=exc.status_code
        return response
    if kind=="hotels":
        for sheet_rows in sheets.values():
            for row in sheet_rows:
                errors=row.pop("__excel_errors",[]); index=row.pop("__excel_row",0)
                if errors: fail(f"ردیف {index}: "+" ".join(errors))
    rows=sheets.get("Data",next(iter(sheets.values()),[])); seen=set()
    for index,row in enumerate(rows,2):
        if not row.get("external_id") or not row.get("title") or row["external_id"] in seen: fail(f"ردیف {index}: عنوان یا شناسه خالی / تکراری است.")
        seen.add(row["external_id"])
    if not rows: fail("فایل فاقد ردیف اطلاعات است.")
    by_id={row["external_id"]:row for row in rows}
    for field in catalog_config(db,kind)["fields"]:
        if field["type"]!="repeat" or field["key"] not in sheets: continue
        key=field["key"]; allowed={c[0] for c in field["options"]}
        for row in rows: row[key]=[]
        for child in sheets[key]:
            target=by_id.get(child.get("parent_id"))
            if target is None or set(child)-allowed-{"parent_id"}: fail("شناسه یا ستون شیت جزئیات معتبر نیست: "+key)
            target[key].append({k:v for k,v in child.items() if k!="parent_id"})
    batch=ImportBatch(kind=kind,actor=user.id,rows=rows); db.add(batch); db.flush()
    audit(db,user.username,"import.preview",batch.id,str(len(rows)))
    return redirect("/admin/imports?batch="+batch.id)

@app.post("/admin/imports/{batch_id}/rooms")
async def tour_import_rooms(request:Request,batch_id:str,db=Depends(session,scope="function")):
    from . import tour_price_import
    user,data=await form_data(request,db,"catalog")
    batch=db.scalar(select(ImportBatch).where(ImportBatch.id==batch_id).with_for_update())
    if not batch or batch.status not in {"preview","invalid"} or batch.actor!=user.id or not tour_price_import.is_batch(batch):
        fail("این پیش‌نمایش قابل ویرایش نیست.")
    try:
        tour_price_import.revise_rooms(db,user,batch,data)
    except HTTPException as exc:
        response=import_page(request,db,batch=batch,tour_error=str(exc.detail))
        response.status_code=exc.status_code
        return response
    return redirect("/admin/imports?batch="+batch.id+"#tour-price-preview")


@app.post("/admin/imports/{batch_id}/apply")
async def import_apply(request:Request,batch_id:str,db=Depends(session,scope="function")):
    from starlette.datastructures import FormData
    user,data=await form_data(request,db,"catalog")
    batch=db.scalar(select(ImportBatch).where(ImportBatch.id==batch_id).with_for_update())
    if not batch or batch.status!="preview" or batch.actor!=user.id: fail("این پیش‌نمایش قابل ثبت نیست.")
    from . import tour_price_import
    if tour_price_import.is_batch(batch):
        try:
            with db.begin_nested():
                success=tour_price_import.apply(db,user,batch)
                db.flush()
        except HTTPException as exc:
            rows=deepcopy(batch.rows)
            rows[0]["errors"].append(str(exc.detail))
            batch.rows,batch.status=rows,"invalid"
            success=False
        return redirect("/admin/imports?batch="+batch.id,"قیمت‌ها ثبت شدند؛ ظرفیت، وضعیت نوبت‌ها و نرخ شبانه هتل‌ها حفظ شدند." if success else "اطلاعات تغییر کرده است؛ فایل را دوباره بررسی کنید. هیچ قیمتی ثبت نشد.")
    if hotel_import.is_hotel_batch(batch):
        success=await hotel_import.apply_batch(db,user,batch)
        result=hotel_import.report(batch.rows)
        message=f"{result['created']} هتل اضافه شد و {result['updated']} هتل به‌روزرسانی شد." if success else "هیچ هتلی ثبت نشد؛ خطاهای پیش‌نمایش را بررسی و فایل اصلاح‌شده را دوباره بارگذاری کنید."
        return redirect("/admin/imports?batch="+batch.id,message)
    for row in batch.rows:
        item=db.scalar(select(Catalog).where(Catalog.kind==batch.kind,or_(Catalog.external_id==row["external_id"],Catalog.id==row["external_id"])).with_for_update())
        values={}
        context=defaults(batch.kind,{**(item.details if item else {}),**row})
        for field in catalog_config(db,batch.kind)["fields"]:
            key=field["key"]
            if field["type"] in {"file","files"}: continue
            if not field_active(field,context): continue
            existing=getattr(item,key,None) if key in {"title","status","currency","price","sort_order","external_id"} and item else (item.details.get(key) if item else None)
            value=row.get(key,existing)
            if field["type"]=="repeat": value=json.dumps(value or [])
            elif field["type"] in {"relation","multirelation"}:
                candidates=value if isinstance(value,list) else ([part.strip() for part in str(value or "").split("|") if part.strip()])
                resolved=[]
                for candidate in candidates:
                    related=db.get(Catalog,candidate)
                    if not related: related=db.scalar(select(Catalog).where(Catalog.kind==field["target"],Catalog.external_id==candidate))
                    if not related or related.kind!=field["target"]: fail("شناسه مرتبط در اکسل یافت نشد: "+str(candidate))
                    resolved.append(related.id)
                value=resolved if field["type"]=="multirelation" else (resolved[0] if resolved else "")
            elif field["type"]=="checkbox": value="on" if str(value).lower() in {"on","true","1"} else ""
            elif field["type"]=="select" and not value: value=field["options"][0][0]
            values[key]=value if value is not None else ""
        values["version"]=str(item.version) if item else "0"
        values["external_id"]=row["external_id"]
        pairs=[]
        for key,value in values.items():
            if isinstance(value,list): pairs.extend((key,v) for v in value)
            else: pairs.append((key,value))
        await save_record(db,user,batch.kind,FormData(pairs),item)
    batch.status="applied"; audit(db,user.username,"import.applied",batch.id,str(len(batch.rows)))
    return redirect("/admin/imports","تمام ردیف‌ها در یک تراکنش ثبت شدند.")

@app.post("/admin/integrations")
async def integration_save(request:Request,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"settings")
    name=str(data.get("name","")).strip(); kind=str(data.get("kind","")); url=safe_link(str(data.get("url","")))
    if not name or kind not in {"sheet","api","link"}: fail("نام و نوع منبع معتبر وارد کنید.")
    db.add(Integration(name=name[:160],kind=kind,url=url,status="configured")); audit(db,user.username,"integration.configured",name,"اتصال ثبت شد؛ دریافت خودکار فعال نشده است.")
    return redirect("/admin/imports","منبع اتصال ثبت شد؛ داده‌های آن از مسیر ورود فایل قابل همگام‌سازی‌اند.")

@app.get("/admin/posters",response_class=HTMLResponse)
def posters(request:Request,db=Depends(session,scope="function")):
    require(request,db,"catalog")
    return render(request,db,"posters.html",title="ساخت پوستر قیمت",active="posters",products=list(db.scalars(select(Catalog).where(Catalog.kind.in_(["tours","hotels"]),Catalog.status!="archived"))))

@app.post("/admin/posters")
async def poster_build(request:Request,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"catalog"); ids=data.getlist("products")
    upload=data.get("file")
    products=list(db.scalars(select(Catalog).where(Catalog.id.in_(ids))))
    if getattr(upload,"filename",""):
        sheets=await read_sheets(upload); products=sheets.get("Data",[])
        if len(products)>100: fail("هر پوستر حداکثر ۱۰۰ ردیف داشته باشد.")
        for row in products:
            if not row.get("title") or row.get("currency") not in {"IRT","USD","EUR","TRY"}: fail("نام هتل / تور و واحد پول معتبر لازم است.")
            row["price"]=integer(row.get("price"))
            if row["price"]<=0: fail("قیمت هر ردیف باید بیشتر از صفر باشد.")
    if not products: fail("حداقل یک تور یا هتل انتخاب کنید.")
    return render(request,db,"poster-print.html",title="پوستر پیشنهادهای سفر",heading=str(data.get("heading","")).strip() or "سفر بعدی، قسطی مال شما",date_label=str(data.get("date_label","")),products=products)

@app.get("/admin/posters/template")
def poster_template(request:Request,db=Depends(session,scope="function")):
    require(request,db,"catalog")
    wb=Workbook(); ws=wb.active; ws.title="Data"; ws.append(["title","price","currency"])
    guide=wb.create_sheet("Guide"); guide.append(["نام هتل یا تور، قیمت پایه و واحد پول IRT / USD / EUR / TRY را وارد کنید. مبالغ و شروط اقساط در پرونده تعیین می‌شود."])
    return workbook_response(wb,"ghestiroo-poster")

@app.get("/admin/contract/{case_id}",response_class=HTMLResponse)
def contract_print(request:Request,case_id:str,db=Depends(session,scope="function")):
    cases_access(request,db); case=db.get(Case,case_id)
    if not case: raise HTTPException(404)
    return render(request,db,"contract-print.html",title="قرارداد خرید اقساطی",case=case,customer=db.get(Customer,case.customer_id),installments=list(db.scalars(select(Installment).where(Installment.case_id==case_id).order_by(Installment.number))))

def customer_case(request,db,case_id):
    identifier=bridge_customer(request)
    customer=db.scalar(select(Customer).where(Customer.external_user_id==identifier))
    case=lock_case(db,case_id)
    if not customer or case.customer_id!=customer.id: raise HTTPException(404,"پرونده پیدا نشد.")
    return identifier,case

@app.get("/internal/customer/cases")
def my_cases(request:Request,db=Depends(session,scope="function")):
    identifier=bridge_customer(request)
    customer=db.scalar(select(Customer).where(Customer.external_user_id==identifier))
    return customer_overview(db, customer)


@app.post("/admin/cases/{case_id}/demo-deposit")
async def admin_demo_deposit(request:Request,case_id:str,db=Depends(session,scope="function")):
    user,data=await form_data(request,db,"approve")
    simulate_deposit(db,lock_case(db,case_id),user.username,data.get("demo_accepted"))
    return redirect("/admin/cases/"+case_id,"پرداخت آزمایشی ثبت شد؛ هیچ وجهی منتقل نشده است.")

@app.post("/internal/customer/cases/{case_id}/{action}")
async def customer_action(request:Request,case_id:str,action:str,db=Depends(session,scope="function")):
    identifier,case=customer_case(request,db,case_id); data=await request.form(max_files=20,max_fields=300,max_part_size=10*1024*1024)
    actor="customer:"+identifier
    if action=="demo-deposit":
        return simulate_deposit(db,case,actor,data.get("demo_accepted"))
    elif action=="gateway":
        from .gateway import start_payment
        return await start_payment(db, case, data.get("submission_key"), actor)
    elif action=="payment":
        if data.get("terms_accepted")!="yes": fail("پذیرش شرایط پرونده پیش از پرداخت لازم است.")
        await submit_payment(db,case,data,actor)
    elif action=="guarantee": await submit_guarantee(db,case,data,actor)
    elif action=="passengers": await submit_passengers(db,case,data,actor)
    elif action=="accept":
        if data.get("accepted")!="yes": fail("پذیرش صریح شرایط قرارداد لازم است.")
        accept_contract(db,case,actor)
    else: raise HTTPException(404)
    return {"ok":True}

@app.get("/internal/customer/files/{file_id}")
def customer_file(request:Request,file_id:str,db=Depends(session,scope="function")):
    bridge_customer(request); item=db.get(ManagedFile,file_id)
    if not item or not item.case_id: raise HTTPException(404)
    identifier,case=customer_case(request,db,item.case_id)
    audit(db,"customer:"+identifier,"file.downloaded",case.id,item.id)
    return FileResponse(UPLOADS/item.path,filename=item.name,media_type=item.mime)

@app.get("/internal/published/{kind}")
def published(kind:str,scope:str="",transport:str="",db=Depends(session,scope="function"),view:str="",record_id:str="",related_to:str=""):
    from .flight_rules import flight_is_publishable
    from .tour_expiry import current_tour_details
    clock = now()
    if kind not in CATALOG or kind=="suppliers": raise HTTPException(404)
    if view not in {"", "listing"}: raise HTTPException(400, "Invalid catalog view")
    query=select(Catalog).where(Catalog.kind==kind,Catalog.status=="published")
    if len(record_id)>100 or len(related_to)>100: raise HTTPException(400,"Invalid catalog identifier")
    if record_id: query=query.where(Catalog.id==record_id)
    if related_to:
        if kind!="hotels": raise HTTPException(400,"Invalid related catalog")
        tour=db.get(Catalog,related_to)
        identifiers=tour.details.get("hotels",[]) if tour and tour.kind=="tours" and tour.status=="published" else []
        query=query.where(Catalog.id.in_([value for value in identifiers if isinstance(value,str)]))
    if scope and scope not in SCOPES: fail("محدوده معتبر انتخاب کنید.")
    if transport and transport not in dict(TRANSPORTS): fail("نوع حمل‌ونقل معتبر انتخاب کنید.")
    if kind in SCOPED_KINDS:
        query=query.where(Catalog.details["scope"].as_string().in_(list(SCOPES)))
        if scope: query=query.where(Catalog.details["scope"].as_string()==scope)
    if kind=="tickets" and transport: query=query.where(Catalog.details["transport"].as_string()==transport)
    if kind=="destinations":
        query=query.where(Catalog.details["country"].as_string().in_(select(Catalog.id).where(Catalog.kind=="countries",Catalog.status=="published")))
    items=list(db.scalars(query.order_by(Catalog.sort_order,Catalog.title)))
    from .catalog_reads import related_records
    _related = related_records(db, [item.details for item in items]) if kind == "tours" else []
    field_rows=definitions(db,kind)
    result=[]
    for i in items:
        if kind=="tickets" and not flight_is_publishable(i, clock): continue
        source_details = i.details
        if kind == "tours":
            source_details = current_tour_details(source_details, clock)
            if i.details.get("departures") and not source_details.get("departures"):
                continue
        if view == "listing":
            omitted = {"dated_rates", "hotel_options", "transport_options"} if kind == "tours" else {"rates", "room_offers"} if kind == "hotels" else set()
            source_details = {key: value for key, value in source_details.items() if key not in omitted}
        details=public_details(db,kind,source_details,field_rows)
        if kind=="tickets" and i.details.get("transport")=="flight":
            from .flight_pricing import flight_plans
            details["installment_plans"]=flight_plans(i.details)
        display_price = i.price
        if kind == "tours" and i.details.get("price_mode") == "configurable":
            from .tour_rules import starting_plan
            try: plan = starting_plan(db, i)
            except HTTPException: plan = None
            details["starting_plan"] = plan
            display_price = plan["price"] if plan else 0
        if kind == "tours" and i.details.get("price_mode") == "dated":
            from .dated_tours import configuration
            try:
                config = configuration(db, i)
                from .tour_listing import dated_starting_price
                details["dated_starting_price"] = dated_starting_price(db, config)
            except HTTPException: details["dated_starting_price"] = []
            display_price = 0
        result.append({"id":i.id,"version":i.version,"title":i.title,"price":display_price,"currency":i.currency,"details":details})
    return result

def public_catalog(kind:str,scope:str="",transport:str="",db=Depends(session,scope="function"),view:str="",record_id:str="",related_to:str=""):
    items=published(kind,scope,transport,db,view=view,record_id=record_id,related_to=related_to)
    config=catalog_config(db,kind)
    rows=definitions(db,kind)
    private={row.key for row in rows if not row.public}
    fields=[{"key":field["key"],"label":field["label"],"type":field["type"],"options":field.get("options") or [],"custom":field.get("custom",False)} for field in config["fields"] if field["key"] not in private|{"internal_note","external_id","status","price_source"} and field["type"] not in {"file","files","repeat","relation","multirelation"}]
    if view == "listing": fields = [field for field in fields if field["custom"]]
    result={"items":items,"fields":fields}
    if kind=="tickets":
        from .flight_pricing import default_flight_months
        result["flight_default_months"]=default_flight_months(db)
    return result

@app.get("/internal/catalog/{kind}")
def public_catalog_response(kind:str,request:Request,scope:str="",transport:str="",view:str="",record_id:str="",related_to:str=""):
    from .public_read_cache import live_json, public_json
    if kind in {"tickets", "tours"}:
        # The departure clock can change these responses without a database write.
        with SessionLocal() as db:
            catalog = public_catalog(kind,scope,transport,db,view,record_id,related_to)
        if kind == "tours":
            return live_json(catalog, request.headers.get("if-none-match"))
        return JSONResponse(catalog, headers={"Cache-Control": "no-store"})
    return public_json(("catalog",kind,scope,transport,view,record_id,related_to),
        lambda db: public_catalog(kind,scope,transport,db,view,record_id,related_to), request.headers.get("if-none-match"))

@app.get("/internal/public-files/{file_id}")
@app.head("/internal/public-files/{file_id}")
def public_file_response(file_id:str,request:Request,w:str|None=None):
    # Keep the direct gateway route equivalent to the Next fallback: no
    # ambiguous/duplicate widths and no unbounded rendition generation.
    values = request.query_params.getlist("w")
    if len(values) > 1 or (values and values[0] not in {"96", "320", "640", "960", "1600", "2400"}):
        raise HTTPException(400, "Unsupported image width")
    with SessionLocal() as db:
        item=db.get(ManagedFile,file_id)
        if not item or item.private: raise HTTPException(404)
        if not published_image(db,file_id): raise HTTPException(404)
    # Authorization is fresh, but image decoding/rendition locks and file I/O
    # must not keep a database connection checked out. Loaded scalar fields
    # remain available on the detached file object (no commit/expiration).
    return image_response(request,item,int(w) if w is not None else None)

register_journey(app,render,redirect)
from .tour_routes import register_tours
register_tours(app)

register_website_users(app, render)

from .browsing_history import register_browsing_history
register_browsing_history(app)

from .train_routes import register_trains
register_trains(app)
from .buses import register_buses
register_buses(app, render, redirect)
from .hotel_routes import register_hotels
register_hotels(app)
from .catalog_editor import register_editor
register_editor(app)
from .checkout import register_checkout_routes
register_checkout_routes(app)
register_companies(app, redirect)
from .search_boxes import register as register_search_boxes
register_search_boxes(app,render,redirect)
from .home_flight_picks import register as register_home_flight_picks
register_home_flight_picks(app)
from .booking_review import register_booking_review, review as capacity_review
register_booking_review(app, redirect, render)
from .avina_exchange_rates import router as avina_exchange_rates_router
from .avina_support import router as avina_support_router
from .exchange import rates as exchange_rates

app.include_router(avina_exchange_rates_router)
app.include_router(avina_support_router)

@app.get("/api/public/exchange-rates")
def public_exchange(db=Depends(session,scope="function")):
    return JSONResponse(exchange_rates(db), headers={"Cache-Control":"no-store"})

from .contact_settings import register as register_contact_settings
register_contact_settings(app, render, redirect)

from .home_social import register as register_home_social
register_home_social(app, render, redirect)

from .recruitment import router as recruitment_router
app.include_router(recruitment_router)

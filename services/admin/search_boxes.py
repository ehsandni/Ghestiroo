"""Search-box presentation settings; only allowlisted controls are configurable."""
import json
import secrets
from pathlib import Path
from fastapi import Depends, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse
from sqlalchemy import select, text
from .db import session
from .models import Setting, now
from .security import require, form_data
from .finance import audit
from .home_flight_picks import editor_context as flight_picks_context

SCHEMA=json.loads((Path(__file__).with_name("search_boxes_schema.json")).read_text(encoding="utf-8"))
PAGES=SCHEMA["pages"]


def controls(surface):
    if surface not in PAGES: raise HTTPException(404)
    result=[]
    if surface=="home":
        result.extend(dict(id="tab."+service,label=SCHEMA["names"][service],group="خدمات صفحه خانه",kind="tab") for service in PAGES[surface]["services"])
        result.extend(dict(id="scope."+scope,label=label,group="محدوده سفر",kind="scope") for scope,label in [("international","خارجی"),("domestic","داخلی")])
    for service in PAGES[surface]["services"]:
        for key,label,kind in SCHEMA["services"][service]:
            if surface=="home" and (kind=="scope" or key=="heading"): continue
            result.append(dict(id=(service+"." if surface=="home" else "")+key,label=label,group=SCHEMA["names"][service],kind=kind))
    return result


def settings(db,surface):
    allowed={control["id"] for control in controls(surface)}
    row=db.get(Setting,"search-box:"+surface)
    value=row.value if row and isinstance(row.value,dict) else {}
    hidden=value.get("hidden",[])
    version=value.get("version",0)
    return dict(enabled=value.get("enabled",True) is not False,hidden=sorted({key for key in hidden if isinstance(key,str) and key in allowed}) if isinstance(hidden,list) else [],version=version if type(version) is int and version>=0 else 0)


def save(db,user,surface,payload,version):
    allowed={control["id"] for control in controls(surface)}
    if not isinstance(payload,dict) or set(payload)-{"enabled","hidden"}:
        raise HTTPException(400,"تنظیمات فرم معتبر نیست.")
    if not isinstance(payload.get("enabled"),bool) or not isinstance(payload.get("hidden"),list) or len(payload["hidden"])>200:
        raise HTTPException(400,"وضعیت نمایش اجزای فرم معتبر نیست.")
    if any(not isinstance(key,str) or key not in allowed for key in payload["hidden"]):
        raise HTTPException(400,"یک جزء ناشناخته در تنظیمات جست‌وجو وجود دارد.")
    if payload["enabled"]:
        for kind,label in [("tab","خدمت"),("scope","محدوده سفر")]:
            choices={control["id"] for control in controls(surface) if control["kind"]==kind}
            if choices and not choices-set(payload["hidden"]):
                raise HTTPException(400,f"حداقل یک {label} باید نمایش داده شود؛ برای پنهان‌کردن کل سرچ‌باکس، گزینهٔ نمایش سرچ‌باکس را خاموش کنید.")
        if surface=="home" and "scope.domestic" not in payload["hidden"]:
            domestic={"tab."+service for service in PAGES[surface]["services"] if service!="visa"}
            if not domestic-set(payload["hidden"]):
                raise HTTPException(400,"برای محدودهٔ داخلی، دست‌کم یک خدمت به‌جز ویزا باید نمایش داده شود.")
    if db.bind.dialect.name=="postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(:key)"),dict(key=21472100+list(PAGES).index(surface)))
    row=db.scalar(select(Setting).where(Setting.key=="search-box:"+surface).with_for_update().execution_options(populate_existing=True))
    current=settings(db,surface)["version"]
    if type(version) is not int or version!=current:
        raise HTTPException(409,"این تنظیمات هم‌زمان تغییر کرده است؛ تغییرات فعلی شما حفظ شد. نسخهٔ جدید را در برگهٔ دیگری بررسی کنید.")
    value=dict(enabled=payload["enabled"],hidden=sorted(set(payload["hidden"])),version=current+1,updated_at=now().isoformat())
    if row: row.value=value
    else: db.add(Setting(key="search-box:"+surface,value=value))
    audit(db,user.username,"search_box.saved",surface,json.dumps(dict(enabled=value["enabled"],hidden=value["hidden"]),ensure_ascii=False))
    db.flush()
    return settings(db,surface)


def register(app,render,redirect):
    @app.get("/admin/search-boxes")
    def index(request:Request,db=Depends(session,scope="function")):
        require(request,db,"catalog")
        return redirect("/admin/search-boxes/home")

    @app.get("/admin/search-boxes/{surface}",response_class=HTMLResponse)
    def editor(request:Request,surface:str,db=Depends(session,scope="function")):
        require(request,db,"catalog")
        if surface not in PAGES: raise HTTPException(404)
        return render(request,db,"search-boxes.html",title="مدیریت سرچ باکس · "+PAGES[surface]["title"],active="search-boxes-"+surface,surface=surface,search_page=PAGES[surface],search_pages=PAGES,search_names=SCHEMA["names"],search_controls=controls(surface),search_settings=settings(db,surface),preview_channel=secrets.token_urlsafe(18),**(flight_picks_context(db) if surface=="home" else {}))

    @app.post("/admin/search-boxes/{surface}/save")
    async def update(request:Request,surface:str,db=Depends(session,scope="function")):
        user,data=await form_data(request,db,"catalog")
        try:
            payload=json.loads(data.get("settings",""))
            version=int(data.get("version","-1"))
            result=save(db,user,surface,payload,version)
        except (ValueError,TypeError): return JSONResponse(dict(detail="تنظیمات فرم معتبر نیست؛ تغییرات شما حفظ شده است."),400)
        except HTTPException as error: return JSONResponse(dict(detail=error.detail),error.status_code)
        return JSONResponse(dict(ok=True,settings=result,detail="تنظیمات ذخیره شد و در سایت اعمال می‌شود."))

    @app.get("/internal/search-boxes/{surface}")
    def public(surface:str,db=Depends(session,scope="function")):
        return JSONResponse(settings(db,surface),headers={"Cache-Control":"no-store"})

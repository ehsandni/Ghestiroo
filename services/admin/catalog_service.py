import json
from datetime import date
from urllib.parse import urlsplit
from sqlalchemy import select, delete
from fastapi import HTTPException
from .catalog import CATALOG, CURRENCIES
from .models import Catalog, CatalogLink, Departure, Rate
from .storage import save_upload
from .finance import audit, fail

def digits(value): return str(value).translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩","01234567890123456789")).replace(",","").replace("٬","").strip()
def integer(value,default=0):
    try:
        value=digits(value)
        n=int(value) if value else default
        if n<0 or n>9_000_000_000_000: raise ValueError()
        return n
    except (ValueError,TypeError): fail("مبلغ یا تعداد باید عدد صحیح و نامنفی باشد.")

def safe_link(value):
    if not value: return ""
    if value.startswith("/") and not value.startswith("//") and "\\" not in value: return value
    parts=urlsplit(value)
    if parts.scheme not in {"https","http"} or not parts.hostname or parts.username or parts.password: fail("لینک باید داخلی یا یک نشانی معتبر https باشد.")
    return value

async def save_record(db,user,kind,data,item=None):
    config=CATALOG[kind]; details=dict(item.details) if item else {}; links=[]
    if item and integer(data.get("version")) != item.version: raise HTTPException(409,"این محتوا هم‌زمان تغییر کرده؛ صفحه را تازه کنید.")
    values={}
    for field in config["fields"]:
        key=field["key"]; typ=field["type"]; raw=data.get(key,"")
        if typ in {"file","files"}:
            if typ=="file":
                uploaded=await save_upload(db,raw,False)
                if uploaded: details[key]=uploaded
            else:
                uploaded=[]
                for file in data.getlist(key):
                    value=await save_upload(db,file,False)
                    if value: uploaded.append(value)
                if uploaded: details[key]=uploaded
            continue
        if typ in {"relation","multirelation"}:
            selected=data.getlist(key) if typ=="multirelation" else ([raw] if raw else [])
            for target_id in set(selected):
                target=db.get(Catalog,target_id)
                if not target or target.kind!=field["target"]: fail("رکورد مرتبط معتبر نیست.")
                links.append((key,target_id))
            value=selected if typ=="multirelation" else (selected[0] if selected else "")
        elif typ=="repeat":
            try: value=json.loads(raw or "[]")
            except (ValueError,TypeError): fail("اطلاعات ردیف‌ها معتبر نیست.")
            if not isinstance(value,list) or len(value)>200 or any(not isinstance(r,dict) for r in value): fail("حداکثر ۲۰۰ ردیف مجاز است.")
            allowed={r[0]:r[2] for r in field["options"]}
            for row in value:
                if set(row)-set(allowed): fail("ستون ناشناخته در ردیف‌ها وجود دارد.")
                for column,field_type in allowed.items():
                    if field_type=="number": row[column]=integer(row.get(column,0))
                    if field_type=="date" and row.get(column):
                        try: date.fromisoformat(row[column])
                        except (ValueError,TypeError): fail("تاریخ ردیف باید معتبر و با قالب YYYY-MM-DD باشد.")
                if key=="rates" and (not row.get("starts") or not row.get("ends") or row["starts"]>row["ends"]): fail("بازه زمانی قیمت معتبر نیست.")
            if key=="departures" and (any(not r.get("external_id") or not r.get("departure") for r in value) or len({r["external_id"] for r in value})!=len(value)):
                fail("هر نوبت باید شناسه یکتا و تاریخ رفت داشته باشد.")
        elif typ=="checkbox": value=raw=="on"
        elif typ=="number": value=integer(raw)
        else:
            value=str(raw).strip()
            if len(value)>30000: fail("متن بیش از اندازه طولانی است.")
            if field["required"] and not value: fail(field["label"]+" الزامی است.")
            if typ=="select" and value not in {o[0] for o in field["options"]}: fail("گزینه انتخاب‌شده معتبر نیست.")
            if key=="link": value=safe_link(value)
            if typ=="date" and value:
                try: date.fromisoformat(value)
                except ValueError: fail("تاریخ معتبر انتخاب کنید.")
        if key=="stars" and value>5: fail("تعداد ستاره هتل بین صفر و پنج است.")
        if key in {"title","external_id","status","price","currency","sort_order"}: values[key]=value
        else: details[key]=value
    if not values.get("title") or len(values["title"])>240: fail("عنوان باید بین ۱ تا ۲۴۰ نویسه باشد.")
    values["external_id"]=str(data.get("external_id",values.get("external_id") or "")).strip() or None
    if values["external_id"] and len(values["external_id"])>120: fail("شناسه خارجی بیش از ۱۲۰ نویسه است.")
    if item is None:
        item=Catalog(kind=kind); db.add(item)
    for key,value in values.items(): setattr(item,key,value)
    item.details=details
    db.flush()
    db.execute(delete(CatalogLink).where(CatalogLink.source_id==item.id))
    for key,target in links: db.add(CatalogLink(source_id=item.id,field=key,target_id=target))
    if kind=="tours":
        db.execute(delete(Departure).where(Departure.tour_id==item.id))
        for row in details.get("departures",[]):
            db.add(Departure(tour_id=item.id,external_id=row["external_id"],departure=row["departure"],return_date=row.get("return_date",""),capacity=integer(row.get("capacity",0)),details=row))
    if kind=="hotels":
        db.execute(delete(Rate).where(Rate.record_id==item.id))
        for row in details.get("rates",[]):
            if row.get("currency","IRT") not in {c[0] for c in CURRENCIES}: fail("واحد پول بازه معتبر نیست.")
            db.add(Rate(record_id=item.id,starts=row["starts"],ends=row["ends"],amount=integer(row.get("amount")),currency=row.get("currency","IRT"),details=row))
    audit(db,user.username,"catalog.saved",item.id,kind+": "+item.title)
    return item

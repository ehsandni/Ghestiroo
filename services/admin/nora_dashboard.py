"""Readonly, source-owned facts; a request/receipt is never called a sale."""
import json
import re
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select, func, or_
from .db import session
from .models import WebsiteUser, Catalog, Case, TravelRequest, Payment, Activity, Setting, now
from .nora_models import NoraPageView
from .nora_identity import personal_staff
from .nora_connector import scopes_for, utc_iso

ZONE = ZoneInfo('Asia/Tehran')
CONTRACT = 'ghestiroo.nora.v1'
DEFINITIONS = {
    'users': 'حساب‌های جدید سایت در بازه؛ مشتریان مالی یا مرورگرهای ناشناس نیستند.',
    'orders': 'پرونده‌های خرید ایجادشده در بازه، شامل مراحل پرداخت و لغوشده؛ درخواست سفر جداست.',
    'sales': 'جمع مبلغ ثبت‌شده پرونده‌های فعال‌شده در بازه به تومان، با حذف پرونده‌های لغوشده؛ مبلغ وصول‌شده یا خالص پس از استرداد نیست.',
    'pending': 'پرونده‌های ایجادشده در بازه که هنوز فعال نشده‌اند یا صدورشان منتظر است؛ لغوشده‌ها حذف می‌شوند.',
}

def period(data):
    try:
        if not all(re.fullmatch(r'\d{4}-\d{2}-\d{2}', data[k]) for k in ['from', 'to']): raise ValueError()
        first, last = date.fromisoformat(data['from']), date.fromisoformat(data['to'])
        if not 0 <= (last-first).days <= 365: raise ValueError()
        return (datetime.combine(first, time.min, ZONE).astimezone(timezone.utc),
                datetime.combine(last+timedelta(days=1), time.min, ZONE).astimezone(timezone.utc))
    except (ValueError, TypeError, KeyError, OverflowError): raise HTTPException(422, 'بازه گزارش معتبر نیست؛ حداکثر ۳۶۶ روز انتخاب کنید.')

def between(column, start, end): return (column >= start, column < end)
def count(db, model, *where): return db.scalar(select(func.count()).select_from(model).where(*where)) or 0
def pending(): return (Case.state != 'cancelled', or_(Case.state.not_in(['contracted','settled']), Case.booking_state == 'pending'))
def open_requests(): return (TravelRequest.status != 'closed', TravelRequest.case_id.is_(None))

def source(metric, start, end):
    if metric == 'users': return WebsiteUser, 'customers', between(WebsiteUser.created_at, start, end)
    filters = between(Case.activated_at if metric == 'sales' else Case.created_at, start, end)
    if metric == 'sales': filters += (Case.state != 'cancelled',)
    if metric == 'pending': filters += pending()
    return Case, 'cases', filters

def queue_source(queue):
    if queue == 'requests': return TravelRequest, 'requests', open_requests()
    if queue == 'payments': return Payment, 'cases', (Payment.status == 'pending', Payment.case_id.in_(select(Case.id).where(Case.state != 'cancelled')))
    if queue == 'activation': return Case, 'cases', (Case.state.not_in(['cancelled','contracted','settled']), Case.activated_at.is_(None))
    if queue == 'issuance': return Case, 'cases', (Case.state != 'cancelled', Case.activated_at.is_not(None), Case.booking_state == 'pending')
    raise HTTPException(422)

def day_counts(db, model, column, filters):
    # Aggregate in SQL in the source reporting zone, including DST historical dates.
    expr = func.date(func.timezone('Asia/Tehran', column)) if db.bind.dialect.name == 'postgresql' else func.date(column, '+03:30')
    return [{'date': str(day), 'value': int(n)} for day,n in db.execute(select(expr, func.count()).where(*filters).group_by(expr).order_by(expr))]

def details(db, data, scopes, start, end):
    metric = data.get('metric')
    queue = data.get('queue')
    if not isinstance(metric,str) or metric not in DEFINITIONS or (queue and metric != 'pending'): raise HTTPException(422)
    model, scope, filters = queue_source(queue) if queue else source(metric, start, end)
    if scope not in scopes: raise HTTPException(403)
    after = data.get('after','')
    if not isinstance(after, str) or (after and not re.fullmatch(r'(?:[a-f0-9]{32}|[a-f0-9-]{36})', after)): raise HTTPException(422)
    rows = list(db.scalars(select(model).where(*filters, *([model.id > after] if after else [])).order_by(model.id).limit(26)))
    items=[]
    for row in rows[:25]:
        value={'نام': row.name, 'ایجاد': utc_iso(row.created_at)} if model == WebsiteUser else {'عنوان': row.title, 'ایجاد': utc_iso(row.created_at)} if model in [Case, TravelRequest] else {'پرونده': row.case_id, 'مبلغ': str(row.amount), 'واحد پول': 'IRT', 'وضعیت': row.status, 'ایجاد': utc_iso(row.created_at)}
        if model == Case: value.update({'شماره پرونده':row.code, 'مبلغ ثبت‌شده پرونده':str(row.total), 'واحد پول':'IRT', 'وضعیت':row.state, 'صدور':row.booking_state, 'فعال‌سازی':utc_iso(row.activated_at) if row.activated_at else None})
        if model == TravelRequest: value.update({'وضعیت':row.status, 'نوع':row.kind, 'خدمت':row.service})
        items.append({'externalId':str(row.id), 'data':value})
    return {'contract':CONTRACT, 'schemaVersion':1, 'metric':metric, 'queue':queue, 'from':data['from'], 'to':data['to'], 'items':items, 'nextId':str(rows[24].id) if len(rows)>25 else '', 'hasMore':len(rows)>25}

def report(db, data, scopes, start, end):
    metrics={}; trends={}; totals={}
    for metric in DEFINITIONS:
        model, scope, filters = source(metric, start, end)
        allowed=scope in scopes
        metrics[metric]={'value':count(db,model,*filters) if allowed else None, 'state':'AVAILABLE' if allowed else 'FORBIDDEN'}
        if allowed:
            column=Case.activated_at if metric=='sales' else model.created_at
            trends[metric]=day_counts(db,model,column,filters)
    for name,model,scope,filters in [('customer-accounts',WebsiteUser,'customers',()), ('customer-orders',Case,'cases',()), ('tours',Catalog,'catalog',(Catalog.kind=='tours',Catalog.status!='archived')), ('hotels',Catalog,'catalog',(Catalog.kind=='hotels',Catalog.status!='archived'))]:
        totals[name]=count(db,model,*filters) if scope in scopes else None
    sales=None
    warnings=[]
    if 'cases' in scopes:
        _,_,filters=source('sales',start,end)
        # Finance stores Case.total in IRT; catalogue display currency is unrelated.
        total=db.scalar(select(func.sum(Case.total)).where(*filters))
        sales=[{'currency':'IRT','amount':str(total),'complete':True}] if total is not None else []
        legacy=count(db,Case,Case.state.in_(['contracted','settled']),Case.activated_at.is_(None))
        if legacy: warnings.append(f'{legacy} پرونده تأییدشده قدیمی تاریخ فعال‌سازی ندارد؛ فروش بازه‌ای آن‌ها قابل انتساب نیست و تاریخ فرضی ساخته نشده است.')
    queues=[]
    for key,title in [('requests','درخواست‌های سفر و پشتیبانی باز'), ('payments','رسیدهای منتظر بررسی'), ('activation','پرونده‌های منتظر فعال‌سازی'), ('issuance','پرونده‌های منتظر صدور')]:
        model,scope,filters=queue_source(key)
        if scope in scopes: queues.append({'id':key,'title':title,'count':count(db,model,*filters)})
    # Do not export audit detail, actor credentials, contacts, passenger or payment references.
    targets=[]
    if 'catalog' in scopes: targets.append(Activity.target.in_(select(Catalog.id)))
    if 'cases' in scopes:
        targets.append(Activity.target.in_(select(Case.id)))
        targets.append(Activity.target.in_(select(Payment.id)))
    if 'requests' in scopes: targets.append(Activity.target.in_(select(TravelRequest.id)))
    activity=[]
    if targets:
        events=list(db.scalars(select(Activity).where(*between(Activity.created_at,start,end),or_(*targets)).order_by(Activity.created_at.desc(),Activity.id.desc()).limit(50)))
        ids=[row.target for row in events]
        case_ids=set(db.scalars(select(Case.id).where(Case.id.in_(ids)))) if 'cases' in scopes else set()
        payment_ids=set(db.scalars(select(Payment.id).where(Payment.id.in_(ids)))) if 'cases' in scopes else set()
        request_ids=set(db.scalars(select(TravelRequest.id).where(TravelRequest.id.in_(ids)))) if 'requests' in scopes else set()
        for row in events:
            resource='customer-orders' if row.target in case_ids else 'customer-payments' if row.target in payment_ids else 'travel-requests' if row.target in request_ids else 'catalogue'
            activity.append({'id':row.id,'resource':resource,'externalId':row.target,'operation':row.action,'occurredAt':utc_iso(row.created_at),'origin':'ghestiroo','version':0})
    setting=db.get(Setting,'nora_analytics_started_at')
    coverage=(setting.value or {}).get('startedAt') if setting else None
    visits={'pageViews':0,'uniqueBrowsers':0,'daily':[],'definition':'رویداد صفحه قابل مشاهده؛ تپش دوره‌ای بازدید تازه نیست.','available':bool(coverage),'coverageFrom':coverage}
    if coverage and 'catalog' in scopes:
        expr=func.date(func.timezone('Asia/Tehran',NoraPageView.occurred_at)) if db.bind.dialect.name=='postgresql' else func.date(NoraPageView.occurred_at,'+03:30')
        filters=between(NoraPageView.occurred_at,start,end)
        visits.update(pageViews=count(db,NoraPageView,*filters), uniqueBrowsers=db.scalar(select(func.count(func.distinct(NoraPageView.browser_hash))).where(*filters)) or 0,
            daily=[{'date':str(day),'views':int(views),'visitors':int(visitors)} for day,views,visitors in db.execute(select(expr,func.count(),func.count(func.distinct(NoraPageView.browser_hash))).where(*filters).group_by(expr).order_by(expr))])
    elif 'catalog' not in scopes: visits['available']=False
    return {'contract':CONTRACT,'schemaVersion':1,'environment':'PRODUCTION','checkedAt':now().isoformat(),'from':data['from'],'to':data['to'],'metrics':metrics,'totals':totals,'salesByCurrency':sales,'trends':trends,'visits':visits,'activity':activity,'activityAvailable':bool(targets),'definitions':DEFINITIONS,'queues':queues,'warnings':warnings,'queueDefinition':'وضعیت فعلی همه رکوردهای باز، مستقل از بازه گزارش؛ رسید، درخواست و پرونده با هم جمع نمی‌شوند.'}

def register_dashboard(app, authenticate):
    async def payload(request:Request):
        raw=bytearray()
        async for part in request.stream():
            if len(raw)+len(part)>1024: raise HTTPException(413)
            raw.extend(part)
        try:
            value=json.loads(raw)
            if not isinstance(value,dict) or set(value)-{'from','to','metric','after','queue'}: raise ValueError()
        except (ValueError,TypeError): raise HTTPException(422)
        return value

    @app.post('/admin/integration/nora/v1/dashboard')
    def dashboard(request:Request,data=Depends(payload),db=Depends(session,scope='function')):
        connection,owner=authenticate(request,db)
        person=personal_staff(request,db,connection)
        # Intersect connection grants, service owner permissions and personal permissions.
        scopes=set(scopes_for(connection,owner)) & set(scopes_for(connection,person))
        if not scopes: raise HTTPException(403)
        if ('after' in data or 'queue' in data) and 'metric' not in data: raise HTTPException(422)
        start,end=period(data)
        return details(db,data,scopes,start,end) if 'metric' in data else report(db,data,scopes,start,end)

from datetime import datetime, timezone, timedelta
from uuid import uuid4
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from .test_nora_connector import setup, headers
from .models import WebsiteUser, Customer, Case, Catalog, Activity, Setting, TravelRequest
from .nora_models import NoraConnection, NoraPageView
from .nora_connector import PREFIX

def actor(): return {**headers(),'x-nora-subject':str(uuid4()),'x-nora-branch':'2'*36}
def read(client, **extra): return client.post(PREFIX+'/dashboard',headers=actor(),json={'from':'2026-11-02','to':'2026-11-02',**extra})
def instant(text): return datetime.fromisoformat(text).replace(tzinfo=timezone.utc)

def case(customer, **values):
    return Case(customer_id=customer,title='Synthetic purchase',code=uuid4().hex,total=1000,down_payment=1000,
        payment_mode='cash',months=0,fee=0,guarantee_amount=0,original_required=False,terms='fixture',**values)

def test_actual_accounts_cases_sales_and_tehran_boundaries_without_currency_inference(setup):
    client,engine=setup
    with Session(engine) as db:
        customer=db.scalar(select(Customer))
        for index,at in enumerate(['2026-11-01T20:29:59','2026-11-01T20:30:00','2026-11-02T20:29:59','2026-11-02T20:30:00']):
            db.add(WebsiteUser(id=str(uuid4()),email=f'fixture{index}@example.test',name='Synthetic',password_hash='unused',created_at=instant(at)))
        for status,at in [('settled','2026-11-01T20:30:00'),('cancelled','2026-11-02T12:00:00'),('settled','2026-11-02T20:30:00')]:
            db.add(case(customer.id,state=status,created_at=instant(at),activated_at=instant(at),booking_state='issued'))
        db.add(case(customer.id,state='awaiting_payment',created_at=instant('2026-11-02T12:00:00')))
        db.add(Catalog(kind='tours',title='Foreign catalogue',currency='USD',price=200,status='published'))
        db.commit()
    result=read(client); assert result.status_code==200,result.text
    data=result.json()
    assert {k:v['value'] for k,v in data['metrics'].items()}=={'users':2,'orders':3,'sales':1,'pending':1}
    assert data['salesByCurrency']==[{'currency':'IRT','amount':'1000','complete':True}]
    assert data['trends']['users']==[{'date':'2026-11-02','value':2}]
    assert data['totals']['customer-accounts']==4 and data['totals']['tours']==1
    detail=read(client,metric='sales').json()
    assert len(detail['items'])==1 and detail['items'][0]['data']['وضعیت']=='settled'

def test_money_stays_decimal_string_and_pending_queues_do_not_invent_erp_work(setup):
    client,engine=setup
    with Session(engine) as db:
        customer=db.scalar(select(Customer));row=case(customer.id,state='settled',created_at=instant('2026-11-02T12:00:00'),activated_at=instant('2026-11-02T12:00:00'))
        row.total=row.down_payment=9007199254740993;db.add(row)
        db.add(TravelRequest(customer_id=customer.id,submission_key='fixture',title='Synthetic request',status='new',created_at=instant('2026-10-01T12:00:00')))
        db.commit()
    data=read(client).json()
    assert data['salesByCurrency'][0]['amount']=='9007199254740993'
    assert {q['id']:q['count'] for q in data['queues']}=={'requests':1,'payments':0,'activation':0,'issuance':1}
    result=read(client,metric='pending',queue='requests').json()
    assert len(result['items'])==1 # current queues explicitly ignore period
    assert 'externalId' in result['items'][0] and 'شماره ملی' not in str(result)

def test_partial_grants_redact_metrics_audit_and_detail_and_require_person(setup):
    client,engine=setup
    with Session(engine) as db:
        db.get(NoraConnection,'b'*32).scopes=['catalog'];db.commit()
    data=read(client).json()
    assert data['metrics']['users']=={'value':None,'state':'FORBIDDEN'}
    assert data['salesByCurrency'] is None and data['totals']['customer-accounts'] is None
    assert 'orders' not in data['trends'] and data['queues']==[]
    assert read(client,metric='users').status_code==403
    assert client.post(PREFIX+'/dashboard',headers=headers(),json={'from':'2026-11-02','to':'2026-11-02'}).status_code==403
    assert client.post(PREFIX+'/dashboard',json={}).status_code==401

def test_report_input_and_keyset_pagination(setup):
    client,engine=setup
    for extra in [{'from':'2026-02-30'}, {'to':'2026-11-01'}, {'from':'2020-01-01'}, {'from':'9999-12-31','to':'9999-12-31'}, {'metric':[]}, {'queue':'payments'}, {'metric':'arbitrary'}, {'metric':'sales','after':'../'}, {'metric':'users','queue':'payments'}, {'unexpected':True}]:
        assert read(client,**extra).status_code==422
    with Session(engine) as db:
        customer=db.scalar(select(Customer))
        for _ in range(27): db.add(case(customer.id,created_at=instant('2026-11-02T12:00:00')))
        db.commit()
    first=read(client,metric='orders').json();second=read(client,metric='orders',after=first['nextId']).json()
    assert len(first['items'])==25 and first['hasMore'] and len(second['items'])==2 and not second['hasMore']
    assert not {i['externalId'] for i in first['items']} & {i['externalId'] for i in second['items']}

def test_activities_use_actual_audit_events_but_never_export_private_details(setup):
    client,engine=setup
    with Session(engine) as db:
        target=db.scalar(select(Catalog))
        db.add(Activity(actor='fixture',action='catalog.updated',target=target.id,detail='private-token-and-passport',created_at=instant('2026-11-02T12:00:00')))
        db.add(Activity(actor='fixture',action='nora.connection.created',target='b'*32,detail='private-key',created_at=instant('2026-11-02T12:00:00')))
        db.commit()
    data=read(client).json()
    assert len(data['activity'])==1 and data['activity'][0]['operation']=='catalog.updated'
    assert 'private-' not in str(data) and 'actor' not in str(data['activity'])

def test_page_views_deduplicate_heartbeats_keep_unknown_history_explicit_and_reconcile_visitors(setup,monkeypatch):
    client,engine=setup
    monkeypatch.setenv('NORA_PRESENCE_ENABLED','true')
    monkeypatch.setenv('ADMIN_ALLOWED_ORIGINS','http://localhost:3030')
    assert read(client).json()['visits']['available'] is False
    viewid=uuid4().hex
    for _ in range(3):
        result=client.post('/admin/integration/presence/heartbeat',headers={'origin':'http://localhost:3030'},json={'browser':'a'*64,'section':'tours','mapVersion':2,'pageViewId':viewid})
        assert result.status_code==200,result.text
    with Session(engine) as db:
        assert db.scalar(select(func.count()).select_from(NoraPageView))==1
        for row in db.scalars(select(NoraPageView)): row.occurred_at=instant('2026-11-02T12:00:00')
        db.add(NoraPageView(id=uuid4().hex,browser_hash='b'*64,section='buses',occurred_at=instant('2026-11-02T12:01:00')))
        db.add(Setting(key='nora_analytics_started_at',value={'startedAt':'2026-11-02T11:00:00+00:00'}));db.commit()
    visits=read(client).json()['visits']
    assert visits['pageViews']==2 and visits['uniqueBrowsers']==2 and visits['available']
    assert visits['daily']==[{'date':'2026-11-02','views':2,'visitors':2}]
    assert visits['coverageFrom']=='2026-11-02T11:00:00+00:00'

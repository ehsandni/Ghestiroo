import base64
import io
from uuid import uuid4
from datetime import timedelta
import pytest
from openpyxl import Workbook
from sqlalchemy import select,func
from sqlalchemy.orm import Session
from .test_nora_connector import setup,headers
from .nora_models import NoraGrant,NoraIdentity,NoraConnection,NoraPresence
from .models import Staff,LoginSession,Catalog,now
from .security import COOKIE,hash_token
from .nora_connector import PREFIX

def actor(subject='1'*36):return {**headers(),'x-nora-subject':subject,'x-nora-branch':'2'*36,'x-nora-name':'Nora%20person'}
def work(client,**data):return client.post(PREFIX+'/workspace',headers=actor(),json=data)

def test_personal_identities_are_distinct_and_unusable_for_password_login(setup):
    client,engine=setup
    for subject in ['1'*36,'3'*36]:
        grant=client.post(PREFIX+'/admin-grants',headers=actor(subject)).json()
        assert client.post('/admin/nora-sso',data={'token':grant['token']},headers={'origin':'http://localhost:3100'},follow_redirects=False).status_code==200
    with Session(engine) as db:
        identities=list(db.scalars(select(NoraIdentity)));assert len(identities)==2
        assert len({i.staff_id for i in identities})==2
        for identity in identities:
            staff=db.get(Staff,identity.staff_id);assert staff.role=='owner' and staff.password_hash=='!nora-managed'
        assert db.scalar(select(func.count()).select_from(LoginSession).where(LoginSession.staff_id.in_([i.staff_id for i in identities])))==2

def test_delete_disconnects_grants_and_preserves_normal_sessions_and_catalogue(setup):
    client,engine=setup
    client.post(PREFIX+'/admin-grants',headers=actor())
    client.cookies.set(COOKIE,'fixture-admin',path='/admin')
    assert client.post('/admin/nora/'+'b'*32+'/delete',data={'csrf':'wrong'}).status_code==403
    response=client.post('/admin/nora/'+'b'*32+'/delete',data={'csrf':'fixture-csrf'},follow_redirects=False);assert response.status_code==303
    with Session(engine) as db:
        assert db.get(NoraConnection,'b'*32) is None
        assert db.scalar(select(func.count()).select_from(NoraGrant))==0
        assert db.scalar(select(func.count()).select_from(Catalog))==1
        assert db.scalar(select(LoginSession.id).where(LoginSession.token_hash==hash_token('fixture-admin')))

def test_catalogue_schema_create_replay_and_version_conflict_use_native_validation(setup):
    client,engine=setup
    assert client.post(PREFIX+'/workspace',headers=headers(),json={'action':'schema','kind':'countries'}).status_code==403
    schema=work(client,action='schema',kind='countries');assert schema.status_code==200 and schema.json()['fields']
    command=str(uuid4());payload={'action':'save','kind':'countries','command':command,'value':{'title':'Synthetic country','flag':'ZZ','status':'draft','external_id':'nora-country'},'version':0}
    result=work(client,**payload);assert result.status_code==200,result.text
    assert work(client,**payload).json()==result.json()
    wrong={**payload,'command':str(uuid4()),'id':result.json()['id'],'version':0}
    assert work(client,**wrong).status_code==409
    assert work(client,**{**payload,'value':{'title':'Changed'}}).status_code==409

def test_native_excel_preview_is_non_writing_and_apply_is_idempotent(setup):
    client,engine=setup
    book=Workbook();sheet=book.active;sheet.title='Data';sheet.append(['external_id','title','flag','status']);sheet.append(['nora-file-country','Synthetic file country','ZZ','draft']);raw=io.BytesIO();book.save(raw)
    preview=work(client,action='preview',kind='countries',command=str(uuid4()),filename='countries.xlsx',content=base64.b64encode(raw.getvalue()).decode())
    assert preview.status_code==200,preview.text
    assert preview.json()['valid'] is True
    with Session(engine) as db:assert db.scalar(select(Catalog.id).where(Catalog.external_id=='nora-file-country')) is None
    payload={'action':'apply','kind':'countries','command':str(uuid4()),'previewId':preview.json()['previewId']}
    applied=work(client,**payload);assert applied.status_code==200,applied.text
    assert work(client,**payload).json()==applied.json()
    with Session(engine) as db:assert db.scalar(select(func.count()).select_from(Catalog).where(Catalog.external_id=='nora-file-country'))==1

def test_presence_counts_latest_section_expires_and_contains_no_identity(setup,monkeypatch):
    client,engine=setup
    monkeypatch.setenv('NORA_PRESENCE_ENABLED','true')
    monkeypatch.setenv('ADMIN_ALLOWED_ORIGINS','http://localhost:3030')
    for section in ['home','hotels']:
        response=client.post('/admin/integration/presence/heartbeat',headers={'origin':'http://localhost:3030'},json={'browser':'a'*64,'section':section});assert response.status_code==200
    snapshot=client.get(PREFIX+'/presence',headers=headers()).json()
    assert snapshot['total']==1 and next(n for n in snapshot['nodes'] if n['id']=='hotels')['count']==1
    assert 'a'*64 not in str(snapshot) and 'browser_hash' not in str(snapshot)
    with Session(engine) as db:
        for row in db.scalars(select(NoraPresence)):row.seen_at=now()-timedelta(seconds=91)
        db.commit()
    assert client.get(PREFIX+'/presence',headers=headers()).json()['total']==0
    monkeypatch.delenv('NORA_PRESENCE_ENABLED')
    assert client.get(PREFIX+'/presence',headers=headers()).json()['total'] is None


def workbook(headers, rows, title='Data'):
    book=Workbook();sheet=book.active;sheet.title=title;sheet.append(headers)
    for row in rows: sheet.append(row)
    raw=io.BytesIO();book.save(raw)
    return base64.b64encode(raw.getvalue()).decode()


def test_source_owned_map_separates_services_and_preserves_legacy_totals(setup,monkeypatch):
    client,engine=setup
    monkeypatch.setenv('NORA_PRESENCE_ENABLED','true')
    monkeypatch.setenv('ADMIN_ALLOWED_ORIGINS','http://localhost:3030')
    for browser,section in [('a','trains'),('b','buses'),('c','visas'),('d','destinations'),('e','cart')]:
        assert client.post('/admin/integration/presence/heartbeat',headers={'origin':'http://localhost:3030'},json={'browser':browser*64,'section':section,**({'mapVersion':2} if section!='cart' else {})}).status_code==200
    with Session(engine) as db:
        db.add(NoraPresence(browser_hash='f'*64,section='old-unknown-bucket',seen_at=now()));db.commit()
    snapshot=client.get(PREFIX+'/presence',headers=headers()).json()
    nodes={n['id']:n for n in snapshot['nodes']}
    assert snapshot['mapKind']=='SITE_NAVIGATION' and len(snapshot['groups'])==4
    assert 'cart' not in nodes and nodes['trains']['title']!=nodes['buses']['title']
    for key in ['trains','buses','visas','destinations']:assert nodes[key]['count']==1
    assert nodes['other']['count']==2 and snapshot['total']==sum(n['count'] for n in nodes.values())==6
    for key in ['trains','buses','visas','destinations']:
        assert any(e['from']=='home' and e['to']==key for e in snapshot['edges'])
        assert any(e['from']==key and e['to']=='home' for e in snapshot['edges'])
    assert all('paths' not in n for n in nodes.values())


def test_cached_old_tracker_does_not_mislabel_buses_as_trains(setup,monkeypatch):
    client,_=setup
    monkeypatch.setenv('NORA_PRESENCE_ENABLED','true');monkeypatch.setenv('ADMIN_ALLOWED_ORIGINS','http://localhost:3030')
    endpoint='/admin/integration/presence/heartbeat';origin={'origin':'http://localhost:3030'}
    assert client.post(endpoint,headers=origin,json={'browser':'a'*64,'section':'trains'}).status_code==200
    snapshot=client.get(PREFIX+'/presence',headers=headers()).json();nodes={n['id']:n['count'] for n in snapshot['nodes']}
    assert nodes['trains']==0 and nodes['other']==1 and snapshot['total']==1
    assert client.post(endpoint,headers=origin,json={'browser':'a'*64,'section':'buses','mapVersion':2}).status_code==200
    nodes={n['id']:n['count'] for n in client.get(PREFIX+'/presence',headers=headers()).json()['nodes']}
    assert nodes['buses']==1 and nodes['other']==0
    assert client.post(endpoint,headers=origin,json={'browser':'a'*64,'section':'buses','mapVersion':99}).status_code==422


def test_advanced_hotel_template_and_large_nested_money_are_lossless(setup):
    from openpyxl import load_workbook
    client,engine=setup
    with Session(engine) as db:
        hotel=db.scalar(select(Catalog).where(Catalog.kind=='hotels'));identifier=hotel.id
        hotel.details={'rates':[{'amount':9007199254740993}], 'featured':True};db.commit()
    schema=work(client,action='schema',kind='hotels',id=identifier).json()
    assert schema['value']['rates'][0]['amount']=='9007199254740993'
    assert schema['value']['featured'] is True
    response=work(client,action='template',kind='hotels',format='advanced');assert response.status_code==200
    book=load_workbook(io.BytesIO(base64.b64decode(response.json()['content'])))
    assert {'Data','rates','room_offers'}<=set(book.sheetnames)


def test_preview_cannot_cross_person_or_survive_catalogue_changes(setup):
    client,engine=setup
    preview=work(client,action='preview',kind='countries',command=str(uuid4()),filename='countries.xlsx',content=workbook(['external_id','title','flag','status'],[['new-country','Synthetic','ZZ','draft']])).json()
    payload={'action':'apply','kind':'countries','command':str(uuid4()),'previewId':preview['previewId']}
    assert client.post(PREFIX+'/workspace',headers=actor('3'*36),json=payload).status_code==409
    with Session(engine) as db:
        db.add(Catalog(kind='countries',title='Concurrent record',details={'flag':'ZZ'}));db.commit()
    assert work(client,**payload).status_code==409
    with Session(engine) as db: assert db.scalar(select(Catalog.id).where(Catalog.external_id=='new-country')) is None


def test_native_tour_workbook_rooms_review_and_final_prices(setup):
    client,engine=setup
    with Session(engine) as db:
        hotel=db.scalar(select(Catalog).where(Catalog.kind=='hotels'));hotel.details={'scope':'international'}
        tour=Catalog(kind='tours',title='Synthetic tour',status='draft',details={'scope':'international','price_mode':'inquiry','nights':7,'transport':'flight'})
        db.add(tour);db.flush();tour_id=tour.id;db.commit()
    preview=work(client,action='preview',kind='tours',tourId=tour_id,command=str(uuid4()),filename='prices.xlsx',content=workbook(['departure_date','hotel_name','service','DBL'],[['2030-02-01','Synthetic hotel','BB','850 EUR']],'قیمت تور'))
    assert preview.status_code==200,preview.text
    result=preview.json();assert result['valid'] and result['rooms'][0]['room']=='Standard'
    revised=work(client,action='rooms',kind='tours',command=str(uuid4()),previewId=result['previewId'],revision=result['revision'],rooms={'room_2':'Deluxe'})
    assert revised.status_code==200,revised.text
    assert revised.json()['valid'] and revised.json()['rooms'][0]['room']=='Deluxe'
    stale=work(client,action='rooms',kind='tours',command=str(uuid4()),previewId=result['previewId'],revision=result['revision'],rooms={'room_2':'Wrong'})
    assert stale.status_code==422
    applied=work(client,action='apply',kind='tours',command=str(uuid4()),previewId=revised.json()['previewId'])
    assert applied.status_code==200,applied.text
    with Session(engine) as db:
        tour=db.get(Catalog,tour_id);assert tour.details['dated_rates'][0]['room']=='Deluxe'
        assert tour.details['departures'][0]['capacity']==0

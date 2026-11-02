"""Nora adapter over the site's existing catalogue and workbook application services."""
import base64
import asyncio
import inspect
import io
import json
import re
import secrets
from datetime import timedelta
from pathlib import Path
from urllib.parse import parse_qs, urlsplit, urlencode
from decimal import Decimal
from fastapi import Depends, HTTPException, Request
from starlette.datastructures import FormData, UploadFile
from sqlalchemy import select
from .db import session
from .models import Catalog, ImportBatch, LoginSession, now
from .nora_models import NoraOperation
from .nora_identity import personal_staff
from .security import COOKIE, hash_token
from .catalog import CATALOG, defaults
from .catalog_fields import catalog_config
from .catalog_service import save_record
from .finance import audit

KINDS={k:CATALOG[k]['title'] for k in ['countries','destinations','airlines','hotels','tours','tickets','trains']}

def exact_values(value):
    # Native integer/Decimal money must survive JavaScript's JSON number boundary.
    if isinstance(value,bool): return value
    if isinstance(value,(int,float,Decimal)): return str(value)
    if isinstance(value,dict): return {k:exact_values(v) for k,v in value.items()}
    if isinstance(value,list): return [exact_values(v) for v in value]
    return value

def form_values(fields, value):
    pairs=[]
    for field in fields:
        key,typ=field['key'],field['type'];v=value.get(key,'')
        if typ in {'file','files'}:
            for entry in (v if typ=='files' and isinstance(v,list) else [v]):
                if not isinstance(entry,dict): continue
                raw=base64.b64decode(entry.get('content',''),validate=True)
                if len(raw)>4*1024*1024: raise HTTPException(413)
                pairs.append((key,UploadFile(io.BytesIO(raw),filename=str(entry.get('filename','upload'))[:150])))
        elif typ=='multirelation': pairs.extend((key,str(x)) for x in (v if isinstance(v,list) else []))
        elif typ=='repeat': pairs.append((key,json.dumps(v if isinstance(v,list) else [])))
        elif typ=='checkbox': pairs.append((key,'on' if v is True else ''))
        else: pairs.append((key,str(v) if v is not None else ''))
    pairs.append(('version',str(value.get('version',0))))
    return FormData(pairs)

def fingerprint(db):
    return hash_token(json.dumps([(r.id,r.version) for r in db.scalars(select(Catalog).order_by(Catalog.id))]))

def preview_result(db, batch, command):
    from . import tour_price_import
    rooms=[]
    if tour_price_import.is_batch(batch):
        for row in batch.rows:
            for source in row['raw'].get('stays') or [dict(row['raw'],__excel_row=row['row'])]:
                rooms.append({'row':source['__excel_row'],'hotel':source.get('hotel_name') or source.get('hotel_id',''),'room':str(source.get('room') or 'Standard')})
    return {'contract':'ghestiroo.nora.v1','previewId':command,'batchId':batch.id,'valid':batch.status=='preview','applied':False,'rows':batch.rows[:50],'rowCount':len(batch.rows),'fingerprint':fingerprint(db),'rooms':rooms,'revision':tour_price_import.revision(batch) if rooms else None}

async def invoke(db, staff, handler, values=None, query=None, **args):
    """Call the native handler with a short-lived internal actor session, never a browser token."""
    token=secrets.token_urlsafe(48);csrf=secrets.token_urlsafe(32)
    login=LoginSession(token_hash=hash_token(token),staff_id=staff.id,csrf=csrf,expires_at=now()+timedelta(minutes=1))
    db.add(login);db.flush()
    form=FormData([*(values or []),('csrf',csrf)])
    class InternalRequest(Request):
        async def form(self, **kwargs): return form
    from .app import app as application
    request=InternalRequest({'type':'http','method':'POST','path':'/admin/imports','headers':[(b'cookie',(COOKIE+'='+token).encode()),(b'accept',b'application/json')],'query_string':urlencode(query or {}).encode(),'scheme':'https','server':('internal',443),'app':application})
    try:
        result=handler(request=request,db=db,**args)
        return await result if inspect.isawaitable(result) else result
    finally:
        if db.is_active: db.delete(login);db.flush()

async def download(response, name):
    if response.status_code!=200: raise HTTPException(422,'دریافت قالب انجام نشد.')
    if getattr(response,'path',None): raw=Path(response.path).read_bytes()
    else:
        raw=b''
        async for chunk in response.body_iterator: raw+=chunk if isinstance(chunk,bytes) else chunk.encode()
    if len(raw)>4*1024*1024: raise HTTPException(413)
    return {'filename':name+'.xlsx','content':base64.b64encode(raw).decode()}

def register_workspace(app, authenticate):
    async def payload(request:Request):
        body=bytearray()
        async for chunk in request.stream():
            if len(body)+len(chunk)>8*1024*1024: raise HTTPException(413)
            body.extend(chunk)
        try: data=json.loads(body)
        except (ValueError,TypeError): raise HTTPException(422)
        if not isinstance(data,dict): raise HTTPException(422)
        return data

    @app.post('/admin/integration/nora/v1/workspace')
    def workspace(request:Request,data=Depends(payload),db=Depends(session,scope='function')):
        # Synchronous ORM waits must never block Uvicorn's shared event loop.
        # Native async workbook handlers run on this request's worker loop.
        return asyncio.run(execute(request,db,data))

    async def execute(request,db,data):
        connection,_=authenticate(request,db,'catalog')
        staff=personal_staff(request,db,connection)
        from . import app as native
        action=data.get('action');kind=data.get('kind','hotels')
        if action=='dashboard':
            return {'contract':'ghestiroo.nora.v1','kinds':KINDS,'actor':{'name':staff.name},'counts':{k:len(list(db.scalars(select(Catalog.id).where(Catalog.kind==k,Catalog.status!='archived')))) for k in KINDS}}
        if kind not in KINDS: raise HTTPException(422)
        if action=='list':
            after=data.get('after','')
            if after and not re.fullmatch(r'[a-f0-9]{32}',str(after)): raise HTTPException(422)
            rows=list(db.scalars(select(Catalog).where(Catalog.kind==kind,Catalog.id>after,Catalog.status!='archived').order_by(Catalog.id).limit(51)))
            return {'contract':'ghestiroo.nora.v1','items':[{'id':r.id,'title':r.title,'version':r.version,'status':r.status} for r in rows[:50]],'nextCursor':rows[49].id if len(rows)>50 else None}
        if action=='schema':
            item=db.get(Catalog,str(data.get('id'))) if data.get('id') else None
            if data.get('id') and (not item or item.kind!=kind): raise HTTPException(404)
            fields=catalog_config(db,kind)['fields']
            relations={f['target']:[{'id':r.id,'title':r.title} for r in db.scalars(select(Catalog).where(Catalog.kind==f['target'],Catalog.status!='archived').limit(1000))] for f in fields if f.get('target')}
            value=defaults(kind,{**(item.details if item else {}),**({k:getattr(item,k) for k in ['title','price','currency','status','sort_order','external_id','version']} if item else {})})
            value['price']=str(value.get('price',0))
            return {'contract':'ghestiroo.nora.v1','fields':fields,'relations':relations,'value':exact_values(value),'id':item.id if item else None,'version':item.version if item else 0}
        if action in {'template','export'}:
            if data.get('format') not in {None,'advanced'} or data.get('format') and kind!='hotels': raise HTTPException(422)
            handler=native.import_template if action=='template' else native.export_catalog
            # Exports use the native site workbook format and formula escaping.
            return {'contract':'ghestiroo.nora.v1',**await download(await invoke(db,staff,handler,query={'format':'advanced'} if data.get('format') else None,kind=kind),'ghestiroo-'+kind+('-advanced' if data.get('format') else ''))}
        if action=='tour-template':
            return {'contract':'ghestiroo.nora.v1',**await download(await invoke(db,staff,native.combined_tour_template if data.get('combined') else native.tour_price_template),'ghestiroo-tour-prices')}
        if action not in {'save','preview','rooms','apply'}: raise HTTPException(422)
        command=str(data.get('command',''))
        if not re.fullmatch(r'[0-9a-f-]{36}',command): raise HTTPException(422)
        digest=hash_token(json.dumps(data,sort_keys=True,ensure_ascii=False))
        prior=db.scalar(select(NoraOperation).where(NoraOperation.connection_id==connection.id,NoraOperation.staff_id==staff.id,NoraOperation.command==command))
        if prior:
            if prior.payload_hash!=digest: raise HTTPException(409,'شناسه عملیات با اطلاعات دیگری استفاده شده است.')
            return prior.result
        if action=='save':
            item=db.scalar(select(Catalog).where(Catalog.id==str(data.get('id'))).with_for_update()) if data.get('id') else None
            if data.get('id') and (not item or item.kind!=kind): raise HTTPException(404)
            if item and data.get('version')!=item.version: raise HTTPException(409,'رکورد تغییر کرده است؛ دوباره بارگذاری کنید.')
            value=data.get('value')
            if not isinstance(value,dict): raise HTTPException(422)
            saved=await save_record(db,staff,kind,form_values(catalog_config(db,kind)['fields'],{**value,'version':data.get('version',0)}),item);db.flush()
            result={'contract':'ghestiroo.nora.v1','id':saved.id,'version':saved.version,'saved':True}
        elif action=='preview':
            filename=str(data.get('filename',''))
            if not re.fullmatch(r'[^/\\]{1,150}\.xlsx',filename,re.I): raise HTTPException(422)
            try: raw=base64.b64decode(data.get('content',''),validate=True)
            except (ValueError,TypeError): raise HTTPException(422)
            if len(raw)>4*1024*1024: raise HTTPException(413)
            values=[('kind',kind),('file',UploadFile(io.BytesIO(raw),filename=filename)),('tour_id',str(data.get('tourId',''))),('pricing_mode','combined' if data.get('combined') else '')]
            response=await invoke(db,staff,native.tour_price_preview if data.get('tourId') else native.import_preview,values)
            location=response.headers.get('location','');batch_id=parse_qs(urlsplit(location).query).get('batch',[''])[0]
            if not batch_id:
                context=getattr(response,'context',{})
                raise HTTPException(422,str(context.get('import_error') or context.get('tour_import_error') or context.get('error') or context.get('tour_error') or 'فایل با قالب سایت سازگار نیست؛ قالب اصلی را دریافت و خطاهای فایل را اصلاح کنید.')[:2000])
            batch=db.get(ImportBatch,batch_id)
            if batch.status=='preview':
                nested=db.begin_nested()
                try:
                    await invoke(db,staff,native.import_apply,batch_id=batch_id);db.flush()
                    if batch.status!='applied': raise HTTPException(422,'پیش‌نمایش دارای خطاست؛ فایل را اصلاح کنید.')
                except HTTPException as exc: raise HTTPException(422,exc.detail)
                finally: nested.rollback()
                batch=db.get(ImportBatch,batch_id)
            result=preview_result(db,batch,command)
        else:
            preview=db.scalar(select(NoraOperation).where(NoraOperation.connection_id==connection.id,NoraOperation.staff_id==staff.id,NoraOperation.command==str(data.get('previewId',''))))
            if not preview or (action=='apply' and not preview.result.get('valid')) or not preview.result.get('batchId') or preview.created_at.replace(tzinfo=now().tzinfo)<now()-timedelta(hours=1): raise HTTPException(409,'پیش‌نمایش معتبر لازم است.')
            if preview.result['fingerprint']!=fingerprint(db): raise HTTPException(409,'اطلاعات سایت تغییر کرده است؛ دوباره پیش‌نمایش بگیرید.')
            batch=db.get(ImportBatch,preview.result['batchId'])
            if not batch or batch.actor!=staff.id or batch.status not in ({'preview','invalid'} if action=='rooms' else {'preview'}): raise HTTPException(409)
            if action=='rooms':
                rooms=data.get('rooms')
                if not isinstance(rooms,dict) or any(not re.fullmatch(r'room_\d+',str(k)) or not isinstance(v,str) or len(v)>200 for k,v in rooms.items()): raise HTTPException(422)
                response=await invoke(db,staff,native.tour_import_rooms,[('revision',str(data.get('revision',''))),*rooms.items()],batch_id=batch.id)
                if response.status_code!=303: raise HTTPException(422,str(getattr(response,'context',{}).get('tour_import_error') or 'اصلاح نوع اتاق انجام نشد؛ پیش‌نمایش را دوباره بگیرید.'))
                result=preview_result(db,batch,command)
            else:
                from . import tour_price_import
                if tour_price_import.is_batch(batch) and preview.result.get('revision')!=tour_price_import.revision(batch): raise HTTPException(409,'پیش‌نمایش تغییر کرده است؛ نسخه جدید را بررسی کنید.')
                await invoke(db,staff,native.import_apply,batch_id=batch.id);db.flush()
                if batch.status!='applied': raise HTTPException(409,'ثبت انجام نشد؛ فایل را دوباره بررسی کنید.')
                result={'contract':'ghestiroo.nora.v1','applied':True,'batchId':batch.id}
        db.add(NoraOperation(connection_id=connection.id,staff_id=staff.id,command=command,payload_hash=digest,result=result))
        audit(db,staff.username,'nora.workspace.'+action,connection.id)
        return result

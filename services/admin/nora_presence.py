"""Anonymous latest-visible-section counts with a strict90-second expiry."""
import hashlib
import json
import re
from datetime import timedelta
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select,delete,func
from .db import session
from .models import now
from .nora_models import NoraPresence

NODES=[('home','خانه','home',0,1),('tours','تورها','tour',1,0),('hotels','هتل‌ها','hotel',1,1),('flights','پروازها','plane',1,2),('trains','قطار و اتوبوس','plane',2,0),('cart','سبد خرید','cart',2,1),('account','حساب کاربری','users',2,2),('checkout','درخواست و پرداخت','wallet',3,1),('other','سایر صفحات','orders',3,2)]

def register_presence(app,authenticate):
    async def payload(request:Request):
        raw=bytearray()
        async for part in request.stream():
            if len(raw)+len(part)>256: raise HTTPException(413)
            raw.extend(part)
        try:
            data=json.loads(raw)
            if set(data)!={'browser','section'} or not re.fullmatch(r'[a-f0-9]{64}',data['browser']) or data['section'] not in {n[0] for n in NODES}: raise ValueError()
        except (ValueError,TypeError,KeyError): raise HTTPException(422)
        return data

    @app.post('/admin/integration/presence/heartbeat')
    def heartbeat(request:Request,data=Depends(payload),db=Depends(session,scope='function')):
        origin=request.headers.get('origin','')
        import os
        if origin!=os.getenv('NEXT_PUBLIC_APP_URL','').rstrip('/'): raise HTTPException(403)
        instant=now();key=hashlib.sha256(data['browser'].encode()).hexdigest()
        db.execute(delete(NoraPresence).where(NoraPresence.seen_at<instant-timedelta(minutes=5)))
        if not db.get(NoraPresence,key) and db.scalar(select(func.count()).select_from(NoraPresence))>=10000: raise HTTPException(429)
        from sqlalchemy.dialects.postgresql import insert as pg_insert
        from sqlalchemy.dialects.sqlite import insert as sqlite_insert
        insert=sqlite_insert if db.bind.dialect.name=='sqlite' else pg_insert
        statement=insert(NoraPresence).values(browser_hash=key,section=data['section'],seen_at=instant)
        db.execute(statement.on_conflict_do_update(index_elements=['browser_hash'],set_={'section':data['section'],'seen_at':instant}))
        return {'ok':True}

    @app.get('/admin/integration/nora/v1/presence')
    def presence(request:Request,db=Depends(session,scope='function')):
        authenticate(request,db,'catalog')
        counts=dict(db.execute(select(NoraPresence.section,func.count()).where(NoraPresence.seen_at>now()-timedelta(seconds=90)).group_by(NoraPresence.section)).all())
        import os
        enabled=os.getenv('NORA_PRESENCE_ENABLED')=='true'
        return {'contract':'ghestiroo.nora.v1','schemaVersion':1,'state':'ACTIVE' if enabled else 'NOT_CONFIGURED','environment':'PRODUCTION','checkedAt':now().isoformat(),'activeWindowSeconds':90,'heartbeatSeconds':25,'total':sum(counts.values()) if enabled else None,'nodes':[{'id':key,'title':title,'kind':kind,'column':column,'row':row,'count':counts.get(key,0) if enabled else None} for key,title,kind,column,row in NODES],'edges':[{'from':a,'to':b} for a,b in [('home','tours'),('home','hotels'),('home','flights'),('tours','cart'),('hotels','cart'),('flights','cart'),('cart','checkout'),('account','checkout')]]}

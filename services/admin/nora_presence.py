"""Anonymous latest-visible-section counts with a strict90-second expiry."""
import hashlib
import json
import re
from pathlib import Path
from datetime import timedelta
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select,delete,func
from .db import session
from .models import now
from .nora_models import NoraPresence, NoraPageView

SITE_MAP=json.loads((Path(__file__).parent/'assets/nora-site-map.json').read_text(encoding='utf-8'))
NODES=[{k:v for k,v in node.items() if k!='paths'} for node in SITE_MAP['nodes']]
SECTIONS={node['id'] for node in NODES}
# Cached old trackers cannot distinguish these old combined page families.
LEGACY_SECTIONS={'cart':'other','trains':'other','account':'other','checkout':'other'}

def register_presence(app,authenticate):
    async def payload(request:Request):
        raw=bytearray()
        async for part in request.stream():
            if len(raw)+len(part)>384: raise HTTPException(413)
            raw.extend(part)
        try:
            data=json.loads(raw)
            if set(data) not in [{'browser','section'},{'browser','section','mapVersion'},{'browser','section','mapVersion','pageViewId'}] or not re.fullmatch(r'[a-f0-9]{64}',data['browser']) or data['section'] not in SECTIONS|LEGACY_SECTIONS.keys(): raise ValueError()
            if 'pageViewId' in data and not re.fullmatch(r'[a-f0-9]{32}',data['pageViewId']): raise ValueError()
            if 'mapVersion' in data and data['mapVersion']!=SITE_MAP['heartbeatVersion']: raise ValueError()
            if 'mapVersion' not in data: data['section']=LEGACY_SECTIONS.get(data['section'],data['section'])
            if data['section'] not in SECTIONS: raise ValueError()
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
        if 'pageViewId' in data:
            # Navigation retries and periodic heartbeats share this one event ID.
            # Bound abuse and retain only the supported reporting horizon.
            cutoff=instant-timedelta(days=400)
            db.execute(delete(NoraPageView).where(NoraPageView.occurred_at<cutoff))
            if count_today(db,key,instant)<2000:
                event=insert(NoraPageView).values(id=data['pageViewId'],browser_hash=key,section=data['section'],occurred_at=instant)
                db.execute(event.on_conflict_do_nothing(index_elements=['id']))
        return {'ok':True}

    @app.get('/admin/integration/nora/v1/presence')
    def presence(request:Request,db=Depends(session,scope='function')):
        authenticate(request,db,'catalog')
        counts={key:0 for key in SECTIONS}
        for section,count in db.execute(select(NoraPresence.section,func.count()).where(NoraPresence.seen_at>now()-timedelta(seconds=90)).group_by(NoraPresence.section)).all():
            counts[section if section in SECTIONS else 'other']+=count
        import os
        enabled=os.getenv('NORA_PRESENCE_ENABLED')=='true'
        # The shared site header always exposes Home, including authenticated pages.
        back_home=[{'from':node['id'],'to':'home','kind':'navigation'} for node in NODES if node['id'] not in {'home','other'}]
        return {'contract':'ghestiroo.nora.v1','schemaVersion':1,'mapKind':SITE_MAP['mapKind'],'groups':SITE_MAP['groups'],'state':'ACTIVE' if enabled else 'NOT_CONFIGURED','environment':'PRODUCTION','checkedAt':now().isoformat(),'activeWindowSeconds':90,'heartbeatSeconds':25,'total':sum(counts.values()) if enabled else None,'nodes':[{**node,'count':counts[node['id']] if enabled else None} for node in NODES],'edges':SITE_MAP['edges']+back_home}

def count_today(db,key,instant):
    return db.scalar(select(func.count()).select_from(NoraPageView).where(NoraPageView.browser_hash==key,NoraPageView.occurred_at>=instant-timedelta(days=1))) or 0

"""Nora authenticates the person; the site retains an auditable individual actor."""
import re
from urllib.parse import unquote
from sqlalchemy import select
from fastapi import HTTPException
from .models import Staff
from .nora_models import NoraIdentity, NoraConnection
from .security import hash_token

def personal_staff(request, db, connection, required=True):
    subject=request.headers.get("x-nora-subject","")
    branch=request.headers.get("x-nora-branch","")
    if not subject and not required: return db.get(Staff,connection.staff_id)
    if not all(re.fullmatch(r"[0-9a-f-]{36}",v) for v in [subject,branch]): raise HTTPException(403,"حساب شخصی نورا معتبر نیست.")
    # Serialize provisioning with renewal/revocation and concurrent first visits.
    locked=db.scalar(select(NoraConnection).where(NoraConnection.id==connection.id).with_for_update().execution_options(populate_existing=True))
    if not locked.active: raise HTTPException(401)
    identity=db.scalar(select(NoraIdentity).where(NoraIdentity.connection_id==connection.id,NoraIdentity.subject==subject,NoraIdentity.branch_id==branch))
    name=unquote(request.headers.get("x-nora-name",""))[:160].strip() or "کاربر نورا "+subject[:8]
    if identity:
        staff=db.get(Staff,identity.staff_id)
        if not staff or not staff.active: raise HTTPException(403,"حساب متصل غیرفعال است.")
        staff.name=name
        return staff
    staff=Staff(username="nora-"+hash_token(connection.id+":"+branch+":"+subject)[:60],name=name,role="owner",password_hash="!nora-managed",active=True)
    db.add(staff);db.flush()
    db.add(NoraIdentity(connection_id=connection.id,subject=subject,branch_id=branch,staff_id=staff.id));db.flush()
    return staff

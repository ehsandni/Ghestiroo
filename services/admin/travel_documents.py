"""Case-owned issuance manifest: approved travelers, never the account holder's identity."""
from copy import deepcopy
from fastapi import HTTPException
from sqlalchemy import select
from .models import ManagedFile, now
from .finance import fail
from .storage import save_upload


def issuance_payload(db, case):
    manifest = (case.travel_snapshot or {}).get("issuance") or {}
    rows = manifest.get("documents", []) if manifest.get("version") == 1 else []
    ids = [row.get("file_id") for row in rows]
    files = {f.id for f in db.scalars(select(ManagedFile).where(ManagedFile.id.in_(ids), ManagedFile.case_id == case.id, ManagedFile.private == True))} if ids else set()
    return dict(issued=case.booking_state == "issued", reference=case.supplier_reference,
        issued_at=manifest.get("issued_at"), revision=manifest.get("passenger_revision"),
        documents=[{**row, "file_id": row.get("file_id") if row.get("file_id") in files else None} for row in rows])


async def record_issuance(db, case, submission, data):
    try: revision = int(data.get("passenger_revision", submission.revision))
    except (TypeError, ValueError): fail("نسخه مشخصات مسافران معتبر نیست.")
    if revision != submission.revision:
        raise HTTPException(409, "فهرست مسافران تغییر کرده است؛ صفحه را تازه کنید.")
    mode = str(data.get("document_mode", "group"))
    if mode not in {"group", "individual"}: fail("نوع ثبت سند سفر معتبر نیست.")
    reference = str(data.get("reference", "")).strip()
    if not reference or len(reference) > 120: fail("شماره رزرو تأمین‌کننده را حداکثر در ۱۲۰ نویسه وارد کنید.")
    group_file = await save_upload(db, data.get("file"), True, case.id) if mode == "group" else None
    if mode == "group" and not group_file: fail("سند رزرو یا واچر را بارگذاری کنید.")
    documents, references = [], set()
    for index, person in enumerate(submission.passengers):
        ticket_reference = reference if mode == "group" else str(data.get(f"ticket_reference_{index}", "")).strip()
        if not ticket_reference or len(ticket_reference) > 120: fail("شماره بلیط یا واچر هر مسافر را وارد کنید.")
        if mode == "individual" and ticket_reference in references: fail("شماره بلیط دو مسافر نباید تکراری باشد؛ برای سند مشترک، حالت گروهی را انتخاب کنید.")
        references.add(ticket_reference)
        file_id = group_file or await save_upload(db, data.get(f"ticket_{index}"), True, case.id)
        if not file_id: fail("سند صادرشدهٔ تمام مسافران را بارگذاری کنید.")
        documents.append(dict(passenger_index=index, passenger=deepcopy(person), reference=ticket_reference, file_id=file_id, shared=mode == "group"))
    case.travel_snapshot = {**(case.travel_snapshot or {}), "issuance": dict(version=1, mode=mode,
        passenger_revision=submission.revision, issued_at=now().isoformat(), documents=documents)}
    return reference

import json
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, Response
from starlette.concurrency import run_in_threadpool
from .avina_orders import Avina

router = APIRouter(prefix="/internal/recruitment")


@router.get("/plans")
def plans():
    with Avina() as client:
        response = client.http.get("sales/site-commerce/v1/ghestiroo/recruitment/plans")
        if not response.is_success:
            raise HTTPException(503)
        result = response.json()
        return result.get("data", result)


@router.post("/applications")
async def submit(request: Request):
    files = {}
    if request.headers.get("content-type", "").startswith("multipart/form-data"):
        async with request.form(max_files=2, max_fields=1) as form:
            raw = form.get("application")
            for key, limit in (("resume", 5), ("photo", 2)):
                attachment = form.get(key)
                if attachment is None:
                    continue
                data = await attachment.read(limit * 1048576 + 1)
                if len(data) > limit * 1048576:
                    raise HTTPException(413)
                files[key] = (attachment.filename, data, attachment.content_type)
    else:
        raw = await request.body()
    try:
        payload = json.loads(raw)
        identifier = UUID(payload["id"])
        UUID(payload["planId"])
    except (ValueError, KeyError, TypeError):
        raise HTTPException(422)

    def send():
        with Avina() as client:
            response = client.http.post(
                f"sales/site-commerce/v1/ghestiroo/recruitment/applications/{identifier}",
                files={"application": (None, raw), **files}, timeout=55,
            )
            if not response.is_success:
                raise HTTPException(response.status_code)
            receipt = response.json()
            if receipt.get("data", receipt).get("accepted") is not True:
                raise HTTPException(502)

    await run_in_threadpool(send)
    return Response(status_code=204)

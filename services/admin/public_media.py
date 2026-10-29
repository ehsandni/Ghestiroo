"""Public image authorization and bounded, reusable WebP renditions."""
import hashlib
import os
from collections import OrderedDict
from threading import Lock
from uuid import uuid4

from fastapi import HTTPException
from fastapi.responses import FileResponse, Response
from PIL import Image, ImageOps
from sqlalchemy import cast, exists, func, or_, select
from sqlalchemy.dialects.postgresql import JSONB

from .db import DATA
from .models import Catalog, Setting
from .storage import UPLOADS

WIDTHS = {96, 320, 640, 960, 1600, 2400}
_locks = [Lock() for _ in range(64)]
_owners = OrderedDict()
_owner_lock = Lock()


def published_image(db, file_id):
    """Project one id, never deserialize every published catalog's full tariffs."""
    if db.bind.dialect.name == "postgresql":
        gallery = cast(Catalog.details, JSONB).contains({"gallery": [file_id]})
    else:
        entries = func.json_each(Catalog.details, "$.gallery").table_valued("key", "value")
        gallery = (func.json_type(Catalog.details, "$.gallery") == "array") & exists(select(1).select_from(entries).where(entries.c.value == file_id).correlate(Catalog))
    query = select(Catalog.id).where(Catalog.status == "published", or_(
        Catalog.details["image"].as_string() == file_id,
        (Catalog.kind == "countries") & (Catalog.details["flag_image"].as_string() == file_id),
        gallery,
    )).limit(1)
    # Cache only a candidate owner id. Each request still checks its current
    # publication and exact file reference in SQL, including after withdrawal.
    # Repeated photos use a primary-key lookup instead of scanning catalog JSON.
    with _owner_lock:
        owner = _owners.get(file_id)
        if owner is not None: _owners.move_to_end(file_id)
    if owner is not None and db.scalar(query.where(Catalog.id == owner)) is not None:
        return True
    visible = db.scalar(query)
    if visible is not None:
        with _owner_lock:
            _owners[file_id] = visible
            _owners.move_to_end(file_id)
            while len(_owners) > 2048: _owners.popitem(last=False)
        return True
    with _owner_lock: _owners.pop(file_id, None)
    for key in ("home-flight-picks", "home-train-picks", "home-bus-picks"):
        setting = db.get(Setting, key)
        value = setting.value if setting and isinstance(setting.value, dict) else {}
        if any(isinstance(group, dict) and group.get("enabled") is True and group.get("image") == file_id
               for group in value.get("groups", [])):
            return True
    return False


def image_response(request, item, width=None, *, public=True):
    if width is not None and width not in WIDTHS:
        raise HTTPException(400, "Unsupported image width")
    source = UPLOADS / item.path
    if not source.is_file():
        raise HTTPException(404)
    stat = source.stat()
    key = hashlib.sha256(f"{item.path}:{stat.st_mtime_ns}:{stat.st_size}:{width}:webp82-v1".encode()).hexdigest()
    path, mime = source, item.mime
    if width is not None:
        cache = DATA / "image-cache"
        cache.mkdir(exist_ok=True)
        path, mime = cache / f"{key}.webp", "image/webp"
        with _locks[int(key[:8], 16) % len(_locks)]:
            if not path.is_file():
                temporary = cache / f"{key}.{uuid4().hex}.tmp"
                try:
                    with Image.open(source) as original:
                        image = ImageOps.exif_transpose(original)
                        image.thumbnail((width, width), Image.Resampling.LANCZOS)
                        image.convert("RGBA" if "A" in image.getbands() else "RGB").save(temporary, "WEBP", quality=82)
                    os.replace(temporary, path)
                finally:
                    temporary.unlink(missing_ok=True)
    headers = {"ETag": f'"{key}"', "Cache-Control": ("public" if public else "private") + ", max-age=300, must-revalidate",
               "X-Content-Type-Options": "nosniff"}
    candidates = [value.strip().removeprefix("W/") for value in request.headers.get("if-none-match", "").split(",")]
    if headers["ETag"] in candidates or "*" in candidates:
        return Response(status_code=304, headers=headers)
    return FileResponse(path, media_type=mime, content_disposition_type="inline", headers=headers)

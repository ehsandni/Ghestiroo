"""Public image authorization and bounded, reusable WebP renditions."""
import hashlib
import os
import stat as file_stat
from collections import OrderedDict
from email.utils import formatdate
from threading import Lock
from uuid import uuid4

from fastapi import HTTPException
from fastapi.responses import FileResponse, Response
from PIL import Image, ImageOps
from sqlalchemy import cast, exists, func, or_, select
from sqlalchemy.dialects.postgresql import JSONB

from .db import DATA
from .geo_catalog import AVINA_GALLERY, AVINA_IMAGE
from .models import Catalog, Setting
from .storage import UPLOADS

WIDTHS = {96, 320, 640, 960, 1600, 2400}
_locks = [Lock() for _ in range(64)]
_owners = OrderedDict()
_owner_lock = Lock()
_bodies = OrderedDict()
_body_bytes = 0
_body_guard = Lock()
MAX_BODY_BYTES = 32 * 1024 * 1024
MAX_BODY_ITEM = 4 * 1024 * 1024


def _body(key):
    with _body_guard:
        value = _bodies.get(key)
        if value is not None: _bodies.move_to_end(key)
        return value


def _remember_body(key, content):
    global _body_bytes
    with _body_guard:
        old = _bodies.pop(key, None)
        if old is not None: _body_bytes -= len(old)
        _bodies[key] = content
        _body_bytes += len(content)
        while _body_bytes > MAX_BODY_BYTES:
            _, removed = _bodies.popitem(last=False)
            _body_bytes -= len(removed)


def gallery_contains(db, key, file_id):
    if db.bind.dialect.name == "postgresql":
        return cast(Catalog.details, JSONB).contains({key: [file_id]})
    path = f"$.{key}"
    entries = func.json_each(Catalog.details, path).table_valued("key", "value")
    return (func.json_type(Catalog.details, path) == "array") & exists(select(1).select_from(entries).where(entries.c.value == file_id).correlate(Catalog))


def published_image(db, file_id):
    """Project one id, never deserialize every published catalog's full tariffs."""
    countries = select(Catalog.id).where(Catalog.kind == "countries", Catalog.status == "published")
    public_geography = (Catalog.kind == "countries") | (
        (Catalog.kind == "destinations") & Catalog.details["country"].as_string().in_(countries)
    )
    query = select(Catalog.id).where(Catalog.status == "published", or_(
        Catalog.details["image"].as_string() == file_id,
        (Catalog.kind == "countries") & (Catalog.details["flag_image"].as_string() == file_id),
        gallery_contains(db, "gallery", file_id),
        public_geography & or_(Catalog.details[AVINA_IMAGE].as_string() == file_id, gallery_contains(db, AVINA_GALLERY, file_id)),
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
    try: stat = source.stat()
    except FileNotFoundError: raise HTTPException(404)
    if not file_stat.S_ISREG(stat.st_mode):
        raise HTTPException(404)
    key = hashlib.sha256(f"{item.path}:{stat.st_mtime_ns}:{stat.st_size}:{width}:webp82-v2".encode()).hexdigest()
    headers = {"ETag": f'"{key}"', "Cache-Control": ("public" if public else "private") + ", max-age=300, must-revalidate",
               "X-Content-Type-Options": "nosniff", "Last-Modified": formatdate(stat.st_mtime, usegmt=True)}
    candidates = [value.strip().removeprefix("W/") for value in request.headers.get("if-none-match", "").split(",")]
    if headers["ETag"] in candidates or "*" in candidates:
        return Response(status_code=304, headers=headers)
    cached = _body(key)
    if cached is not None:
        return Response(cached, media_type="image/webp" if width else item.mime, headers=headers)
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
                        mode = "RGBA" if "A" in image.getbands() or "transparency" in image.info else "RGB"
                        image.convert(mode).save(temporary, "WEBP", quality=82)
                    os.replace(temporary, path)
                finally:
                    temporary.unlink(missing_ok=True)
    if (path.stat().st_size if width else stat.st_size) <= MAX_BODY_ITEM:
        with _locks[int(key[:8], 16) % len(_locks)]:
            content = _body(key)
            if content is None:
                content = path.read_bytes()
                _remember_body(key, content)
        return Response(content, media_type=mime, headers=headers)
    return FileResponse(path, media_type=mime, content_disposition_type="inline", headers=headers)

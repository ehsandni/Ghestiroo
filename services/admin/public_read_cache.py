"""Bounded public JSON snapshots, checked against the current database revision.

Only anonymous GET representations use this cache. Booking, capacity review and
payment mutations continue to execute their authoritative, uncached calculations.
"""
import hashlib
import json
import time
from collections import OrderedDict
from pathlib import Path
from threading import Lock

from fastapi.responses import Response
from sqlalchemy import select, text

from .db import SessionLocal
from .models import Catalog, CatalogField, Setting

MAX_BYTES = 32 * 1024 * 1024
MAX_ENTRIES = 256
MAX_AGE = 60
_entries = OrderedDict()
_bytes = 0
_guard = Lock()
_flights = [Lock() for _ in range(64)]
_code = hashlib.sha256()
for _path in sorted(Path(__file__).parent.rglob("*.py")):
    _code.update(_path.relative_to(Path(__file__).parent).as_posix().encode())
    _code.update(_path.read_bytes())
_CODE_REVISION = _code.hexdigest()

# xmin changes even for a SQL update that does not increment the ORM version.
# The scalar subqueries share one PostgreSQL statement snapshot. No catalogue
# JSON or settings (which may be private) leave the database in this query.
_REVISION = text("""
SELECT
 (SELECT md5(coalesce(string_agg(id || ':' || xmin::text, ',' ORDER BY id), '')) FROM travel_records),
 (SELECT md5(coalesce(string_agg(id || ':' || xmin::text, ',' ORDER BY id), '')) FROM catalog_fields),
 (SELECT md5(coalesce(string_agg(key || ':' || xmin::text, ',' ORDER BY key), '')) FROM admin_settings)
""")


def revision(db):
    from .tour_rules import today
    if db.bind.dialect.name == "postgresql":
        stamp = tuple(db.execute(_REVISION).one())
    else:
        # Portable test/local SQLite path; include contents so transaction-less
        # fixture resets and direct SQL updates also invalidate old entries.
        rows = [list(db.execute(select(*model.__table__.columns).order_by(*model.__table__.primary_key.columns)))
                for model in (Catalog, CatalogField, Setting)]
        stamp = hashlib.sha256(json.dumps([[tuple(row) for row in group] for group in rows], default=str, sort_keys=True).encode()).hexdigest()
    return id(db.bind), _CODE_REVISION, today(), stamp


def clear():
    global _bytes
    with _guard:
        _entries.clear()
        _bytes = 0


def _get(key):
    global _bytes
    with _guard:
        item = _entries.get(key)
        if item is None:
            return None
        expires, content = item
        if expires <= time.monotonic():
            _bytes -= len(content)
            del _entries[key]
            return None
        _entries.move_to_end(key)
        return content


def _put(key, content):
    global _bytes
    if len(content) > MAX_BYTES:
        return
    with _guard:
        previous = _entries.pop(key, None)
        if previous is not None:
            _bytes -= len(previous[1])
        _entries[key] = (time.monotonic() + MAX_AGE, content)
        _bytes += len(content)
        while len(_entries) > MAX_ENTRIES or _bytes > MAX_BYTES:
            _, (_, removed) = _entries.popitem(last=False)
            _bytes -= len(removed)


def json_content(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()


def json_response(content, if_none_match, token=None):
    headers = {"Cache-Control": "no-store"}
    if token is not None:
        headers["ETag"] = f'"{token}"'
        if if_none_match == headers["ETag"]:
            return Response(status_code=304, headers=headers)
    return Response(content, media_type="application/json", headers=headers)


def live_json(value, if_none_match=None):
    # Time can change a result without a database revision. Only return 304
    # after calculating the current representation from the live clock.
    content = json_content(value)
    return json_response(content, if_none_match, hashlib.sha256(content).hexdigest())


def public_json(identity, produce, if_none_match=None):
    identity = json.dumps(identity, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    with SessionLocal() as db:
        stamp = revision(db)
    # The revision connection is released BEFORE waiting for another producer.
    # Otherwise a burst of duplicate reads can exhaust the pool while holding
    # every connection needed by the producer they are all waiting for.
    key = stamp, identity
    response_stamp = stamp
    content = _get(key)
    if content is None:
        with _flights[int(hashlib.sha256(identity.encode()).hexdigest()[:8], 16) % len(_flights)]:
            content = _get(key)
            if content is None:
                with SessionLocal() as db:
                    actual = revision(db)
                    response_stamp = actual
                    actual_key = actual, identity
                    content = _get(actual_key)
                    if content is None:
                        content = json_content(produce(db))
                        # Do not retain a representation assembled across a
                        # concurrent edit. The next request will read it again.
                        if actual == revision(db):
                            _put(actual_key, content)
                        else:
                            response_stamp = None
    token = None
    if response_stamp is not None:
        # Exclude the process-local engine id so conditional reads work across
        # workers. Every 304 still follows a fresh database revision check.
        token = hashlib.sha256(json.dumps((response_stamp[1:], identity), sort_keys=True).encode()).hexdigest()
    return json_response(content, if_none_match, token)

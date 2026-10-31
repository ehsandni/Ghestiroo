"""PostgreSQL-only regressions; run separately from SQLite-configured suites."""
import json
import os
import tempfile
import time
from uuid import uuid4
from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import delete, update
from sqlalchemy.engine import make_url

url = os.getenv('ADMIN_PERFORMANCE_TEST_DATABASE_URL', '')
if not url:
    pytest.skip('A dedicated PostgreSQL performance database is required', allow_module_level=True)
parsed = make_url(url)
assert parsed.get_backend_name() == 'postgresql' and parsed.database == 'ghestiroo_admin_test_performance', 'Only the dedicated performance test database may be used'
temporary = tempfile.TemporaryDirectory(prefix='ghestiroo-pg-perf-', ignore_cleanup_errors=True)
os.environ.update(ADMIN_DATABASE_URL=url, ADMIN_DATA_DIR=temporary.name, ADMIN_REQUIRE_POSTGRES='true', ADMIN_AUTO_MIGRATE='false')

from services.admin.db import Base, SessionLocal, engine
from services.admin.models import Catalog, Setting
from services.admin.public_read_cache import clear, public_json
from services.admin.public_media import published_image


@pytest.fixture
def record():
    Base.metadata.create_all(engine)
    identifier, setting = uuid4().hex, 'performance-' + uuid4().hex
    with SessionLocal.begin() as db:
        db.add(Catalog(id=identifier, kind='hotels', title='Original', status='published', details={}))
        db.add(Setting(key=setting, value={'amount': 1}))
    clear()
    try:
        yield identifier, setting
    finally:
        with SessionLocal.begin() as db:
            db.execute(delete(Catalog).where(Catalog.id == identifier))
            db.execute(delete(Setting).where(Setting.key == setting))
        clear()


def test_xmin_refreshes_raw_sql_and_exchange_setting_edits(record):
    identifier, setting = record
    calls = []
    def produce(db):
        calls.append(1)
        return {'title': db.get(Catalog, identifier).title, 'value': db.get(Setting, setting).value}
    first = public_json(('pg-freshness', identifier), produce)
    tag = first.headers['etag']
    assert public_json(('pg-freshness', identifier), produce, tag).status_code == 304
    with SessionLocal.begin() as db:
        version = db.get(Catalog, identifier).version
        db.execute(update(Catalog.__table__).where(Catalog.id == identifier).values(title='Edited'))
        assert db.get(Catalog, identifier).version == version
    changed = public_json(('pg-freshness', identifier), produce, tag)
    assert changed.status_code == 200 and json.loads(changed.body)['title'] == 'Edited'
    assert changed.headers['etag'] != tag
    with SessionLocal.begin() as db:
        db.execute(update(Setting.__table__).where(Setting.key == setting).values(value={'amount': 2}))
    final = public_json(('pg-freshness', identifier), produce, changed.headers['etag'])
    assert final.status_code == 200 and json.loads(final.body)['value'] == {'amount': 2}
    assert len(calls) == 3


def test_duplicate_reads_release_connections_before_waiting(record):
    identifier, _ = record
    calls = []
    def produce(db):
        calls.append(1)
        time.sleep(.05)
        return {'title': db.get(Catalog, identifier).title}
    with ThreadPoolExecutor(max_workers=30) as workers:
        bodies = list(workers.map(lambda _: public_json(('pg-singleflight', identifier), produce).body, range(60)))
    assert calls == [1] and len(set(bodies)) == 1
    assert engine.pool.checkedout() == 0


def test_postgres_image_gallery_checks_current_publication(record):
    identifier, _ = record
    image = uuid4().hex
    with SessionLocal.begin() as db:
        db.execute(update(Catalog.__table__).where(Catalog.id == identifier).values(details={'gallery': [image]}))
    with SessionLocal() as db:
        assert published_image(db, image)
    with SessionLocal.begin() as db:
        db.execute(update(Catalog.__table__).where(Catalog.id == identifier).values(status='draft'))
    with SessionLocal() as db:
        assert not published_image(db, image)
    with SessionLocal.begin() as db:
        db.execute(update(Catalog.__table__).where(Catalog.id == identifier).values(status='published', details={'gallery': []}))
    with SessionLocal() as db:
        assert not published_image(db, image)

"""Standalone synthetic integration tests; never open the operational database."""
import json
import os
from datetime import timedelta
import pytest
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from .db import Base, session
from .models import Staff, LoginSession, Customer, Catalog, now
from .nora_models import NoraConnection, NoraGrant
from .nora_connector import register_nora, PREFIX
from .security import hash_token, COOKIE
from .security_headers import SecurityHeaders

KEY = "s" * 64


@pytest.fixture
def setup(monkeypatch):
    monkeypatch.setenv("NORA_CONNECTOR_ALLOW_LOCAL", "true")
    monkeypatch.setenv("NEXT_PUBLIC_APP_URL", "http://localhost:3030")
    test_url = os.getenv("NORA_CONNECTOR_TEST_DATABASE_URL", "")
    if test_url:
        from urllib.parse import urlsplit
        from uuid import uuid4
        from sqlalchemy import text
        target = urlsplit(test_url)
        assert target.hostname == "127.0.0.1" and target.path == "/ghestiroo_nora_connector_test_1101", "Only the disposable connector fixture database is allowed"
        schema = "nora_connector_qa_"+uuid4().hex
        schema_engine = create_engine(test_url)
        with schema_engine.begin() as connection:
            connection.execute(text(f'CREATE SCHEMA "{schema}"'))
        engine = create_engine(test_url, connect_args={"options": f"-csearch_path={schema}"})
    else:
        engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    app = FastAPI()
    app.add_middleware(SecurityHeaders)
    def render(request, db, template, **context):
        return JSONResponse({"bundle": context.get("bundle"), "template": template})
    register_nora(app, render)
    def isolated():
        with Session(engine) as db:
            try: yield db; db.commit()
            except BaseException: db.rollback(); raise
    app.dependency_overrides[session] = isolated
    with Session(engine) as db:
        staff = Staff(id="a"*32, username="fixture", name="Synthetic", password_hash="unused", role="owner", active=True)
        db.add(staff); db.flush()
        db.add(LoginSession(token_hash=hash_token("fixture-admin"), staff_id=staff.id, csrf="fixture-csrf", expires_at=now()+timedelta(hours=1)))
        db.add(NoraConnection(id="b"*32, token_hash=hash_token(KEY), staff_id=staff.id, nora_origin="http://localhost:3100", scopes=["catalog","customers","requests","cases","admin"], expires_at=now()+timedelta(days=1)))
        db.add(Customer(name="Synthetic", phone="09000000000", national_id="private-national-id", address="private-address"))
        db.add(Catalog(kind="hotels", title="Synthetic hotel", price=12345678901234567, currency="IRT", details={"private": "hidden"}))
        db.commit()
    with TestClient(app) as client:
        yield client, engine
    engine.dispose()
    if test_url:
        with schema_engine.begin() as connection:
            connection.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
        schema_engine.dispose()


def headers():
    return {"authorization": "Bearer "+KEY, "x-nora-connection": "b"*32}


def test_capabilities_and_explicit_private_projections(setup):
    client, _ = setup
    assert client.get(PREFIX+"/capabilities", headers=headers()).json()["contract"] == "ghestiroo.nora.v1"
    customer = client.get(PREFIX+"/resources/customers", headers=headers()).json()["items"][0]
    assert set(customer) == {"id", "name", "phone"}
    catalog = client.get(PREFIX+"/resources/catalog", headers=headers()).json()["items"][0]
    assert catalog["price"] == "12345678901234567" and catalog["currency"] == "IRT"
    assert "details" not in catalog
    assert client.get(PREFIX+"/resources/customers?after=invalid", headers=headers()).status_code == 422


def test_auth_scope_expiry_and_revocation(setup):
    client, engine = setup
    assert client.get(PREFIX+"/capabilities").status_code == 401
    assert client.get(PREFIX+"/capabilities", headers={**headers(), "origin": "https://evil.example"}).status_code == 401
    assert client.get(PREFIX+"/capabilities", headers={**headers(), "authorization": "Bearer wrong"}).status_code == 401
    with Session(engine) as db:
        c = db.get(NoraConnection, "b"*32); c.scopes = ["catalog"]; db.commit()
    assert client.get(PREFIX+"/resources/customers", headers=headers()).status_code == 403
    with Session(engine) as db:
        c = db.get(NoraConnection, "b"*32); c.active = False; db.commit()
    assert client.get(PREFIX+"/capabilities", headers=headers()).status_code == 401


def test_sso_is_bound_to_origin_single_use_and_current_role(setup):
    client, engine = setup
    grant = client.post(PREFIX+"/admin-grants", headers=headers()).json()
    assert grant["expiresIn"] == 60
    assert client.post("/admin/nora-sso", data={"token": grant["token"]}, headers={"origin": "https://evil.example"}, follow_redirects=False).status_code == 403
    good = client.post("/admin/nora-sso", data={"token": grant["token"]}, headers={"origin": "http://localhost:3100"}, follow_redirects=False)
    assert good.status_code == 200 and "location" not in good.headers
    assert '/admin/static/nora-sso.js' in good.text
    assert 'href="/admin"' in good.text
    assert grant["token"] not in good.text
    assert good.headers["cache-control"] == "no-store"
    assert "script-src 'self'" in good.headers["content-security-policy"]
    assert "SameSite=strict" in good.headers["set-cookie"]
    assert "HttpOnly" in good.headers["set-cookie"]
    assert client.post("/admin/nora-sso", data={"token": grant["token"]}, headers={"origin": "http://localhost:3100"}, follow_redirects=False).status_code == 401
    second = client.post(PREFIX+"/admin-grants", headers=headers()).json()
    with Session(engine) as db:
        db.get(Staff, "a"*32).active = False; db.commit()
    assert client.post("/admin/nora-sso", data={"token": second["token"]}, headers={"origin": "http://localhost:3100"}, follow_redirects=False).status_code == 401


def test_key_generation_one_time_hash_storage_and_csrf(setup):
    client, engine = setup
    client.cookies.set(COOKIE, "fixture-admin", path="/admin")
    form = [("csrf", "fixture-csrf"), ("staff_id", "a"*32), ("nora_origin", "http://localhost:3100"), ("scopes", "catalog")]
    result = client.post("/admin/nora/create", content="&".join(k+"="+v for k,v in form), headers={"content-type":"application/x-www-form-urlencoded"})
    assert result.status_code == 200, result.text
    bundle = json.loads(result.json()["bundle"])
    assert len(bundle["apiKey"]) == 64
    with Session(engine) as db:
        stored = db.get(NoraConnection, bundle["connectionId"])
        assert stored.token_hash == hash_token(bundle["apiKey"]) and stored.token_hash != bundle["apiKey"]
    assert client.get("/admin/nora").json()["bundle"] is None
    assert client.post("/admin/nora/"+bundle["connectionId"]+"/revoke", data={"csrf":"wrong"}, follow_redirects=False).status_code == 403
    assert client.post("/admin/nora/"+bundle["connectionId"]+"/revoke", data={"csrf":"fixture-csrf"}, follow_redirects=False).status_code == 303


def test_expired_key_and_role_downgrade_fail_closed(setup):
    client, engine = setup
    with Session(engine) as db:
        db.get(Staff, "a"*32).role = "content"; db.commit()
    assert client.get(PREFIX+"/resources/customers", headers=headers()).status_code == 403
    with Session(engine) as db:
        db.get(NoraConnection, "b"*32).expires_at = now()-timedelta(seconds=1); db.commit()
    assert client.get(PREFIX+"/capabilities", headers=headers()).status_code == 401


def test_database_rate_limit_and_expired_grants(setup):
    client, engine = setup
    grant = client.post(PREFIX+"/admin-grants", headers=headers()).json()
    with Session(engine) as db:
        stored = db.scalar(select(NoraGrant).where(NoraGrant.token_hash == hash_token(grant["token"])))
        stored.expires_at = now()-timedelta(seconds=1)
        db.get(NoraConnection, "b"*32).requests_in_window = 120
        db.commit()
    assert client.get(PREFIX+"/capabilities", headers=headers()).status_code == 429
    assert client.post("/admin/nora-sso", data={"token": grant["token"]}, headers={"origin":"http://localhost:3100"}, follow_redirects=False).status_code == 401


def test_revocation_closes_sso_sessions_but_preserves_normal_sessions(setup):
    client, engine = setup
    grant = client.post(PREFIX+"/admin-grants", headers=headers()).json()
    response = client.post("/admin/nora-sso", data={"token":grant["token"]}, headers={"origin":"http://localhost:3100"}, follow_redirects=False)
    assert response.status_code == 200
    with Session(engine) as db:
        stored = db.scalar(select(NoraGrant).where(NoraGrant.token_hash == hash_token(grant["token"])))
        session_hash = stored.session_token_hash
        assert db.scalar(select(LoginSession.id).where(LoginSession.token_hash == session_hash))
    client.cookies.clear()
    client.cookies.set(COOKIE, "fixture-admin", path="/admin")
    assert client.post("/admin/nora/"+"b"*32+"/revoke", data={"csrf":"fixture-csrf"}, follow_redirects=False).status_code == 303
    with Session(engine) as db:
        assert db.scalar(select(LoginSession.id).where(LoginSession.token_hash == session_hash)) is None
        assert db.scalar(select(LoginSession.id).where(LoginSession.token_hash == hash_token("fixture-admin"))) is not None


def test_additive_migration_preserves_existing_rows(setup):
    import importlib
    from alembic.migration import MigrationContext
    from alembic.operations import Operations
    from sqlalchemy import inspect, func
    _, engine = setup
    from .nora_models import NoraIdentity, NoraOperation, NoraPresence
    for model in [NoraOperation,NoraIdentity,NoraPresence]: model.__table__.drop(engine)
    # Rehearse only the new migration on this fixture's isolated database.
    NoraGrant.__table__.drop(engine)
    NoraConnection.__table__.drop(engine)
    migration = importlib.import_module("services.admin.migrations.versions.20261101_nora_connector")
    with engine.begin() as connection:
        with Operations.context(MigrationContext.configure(connection)):
            migration.upgrade()
        connection.execute(NoraConnection.__table__.insert().values(id='b'*32,token_hash=hash_token(KEY),staff_id='a'*32,nora_origin='http://localhost:3100',scopes=['catalog','admin'],expires_at=now()+timedelta(days=1)))
        connection.exec_driver_sql("INSERT INTO nora_sso_grants (id,created_at,token_hash,connection_id,expires_at,used) SELECT 'cccccccccccccccccccccccccccccccc',created_at,'legacy-grant',id,expires_at,false FROM nora_connections")
        with Operations.context(MigrationContext.configure(connection)):
            importlib.import_module('services.admin.migrations.versions.20261102_nora_workspace').upgrade()
    assert set(inspect(engine).get_table_names()) >= {"nora_connections", "nora_sso_grants", "finance_customers"}
    assert {c["name"] for c in inspect(engine).get_columns("nora_connections")} == set(NoraConnection.__table__.columns.keys())
    with Session(engine) as db:
        assert db.scalar(select(func.count()).select_from(Customer)) == 1
        assert db.scalar(select(func.count()).select_from(Staff)) == 1
        assert db.get(NoraGrant,'c'*32).staff_id is None
        assert db.get(NoraConnection,'b'*32).token_hash==hash_token(KEY)
    assert {c['name'] for c in inspect(engine).get_columns('nora_sso_grants')}==set(NoraGrant.__table__.columns.keys())


@pytest.mark.skipif(not os.getenv("NORA_CONNECTOR_TEST_DATABASE_URL"), reason="Requires the disposable PostgreSQL fixture for real row-lock concurrency")
def test_postgres_concurrent_redeem_and_revoke_never_leaves_a_session(setup):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    client, engine = setup
    for _ in range(5):
        with Session(engine) as db:
            db.get(NoraConnection, "b"*32).active = True; db.commit()
        grant = client.post(PREFIX+"/admin-grants", headers=headers()).json()
        start = Barrier(2)
        def redeem():
            with TestClient(client.app) as browser:
                start.wait()
                return browser.post("/admin/nora-sso", data={"token":grant["token"]}, headers={"origin":"http://localhost:3100"}, follow_redirects=False).status_code
        def revoke():
            with TestClient(client.app) as browser:
                start.wait()
                return browser.post("/admin/nora/"+"b"*32+"/revoke", data={"csrf":"fixture-csrf"}, headers={"cookie":COOKIE+"=fixture-admin"}, follow_redirects=False).status_code
        with ThreadPoolExecutor(max_workers=2) as pool:
            redeem_result, revoke_result = pool.submit(redeem), pool.submit(revoke)
            assert redeem_result.result() in {200,401}
            assert revoke_result.result() == 303
        with Session(engine) as db:
            grants = select(NoraGrant.session_token_hash).where(NoraGrant.connection_id == "b"*32, NoraGrant.session_token_hash.is_not(None))
            assert not db.scalar(select(LoginSession.id).where(LoginSession.token_hash.in_(grants)))

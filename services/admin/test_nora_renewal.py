"""Renewal compatibility, revocation and lost-response recovery with synthetic keys."""
import os
from datetime import timedelta
from concurrent.futures import ThreadPoolExecutor
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from .test_nora_connector import setup, headers, KEY
from .nora_connector import PREFIX
from .nora_models import NoraConnection
from .models import Staff, now
from .security import COOKIE, hash_token

NEXT = "n"*64


def bearer(key):
    return {**headers(), "authorization": "Bearer "+key}


def test_rotation_invalidates_old_key_and_retries_acknowledge_without_extending(setup):
    client, engine = setup
    result = client.post(PREFIX+"/renew", headers=headers(), json={"nextApiKey": NEXT})
    assert result.status_code == 200
    assert result.json()["renewal"] == "rotate.v1"
    assert NEXT not in result.text and KEY not in result.text
    assert client.get(PREFIX+"/capabilities", headers=headers()).status_code == 401
    assert client.get(PREFIX+"/capabilities", headers=bearer(NEXT)).status_code == 200
    retry = client.post(PREFIX+"/renew", headers=bearer(NEXT), json={"nextApiKey": NEXT})
    assert retry.status_code == 200
    assert retry.json()["expiresAt"] == result.json()["expiresAt"]
    assert retry.json()["expiresAt"].endswith("+00:00")
    assert retry.json()["noraOrigin"] == "http://localhost:3100"
    with Session(engine) as db:
        row = db.get(NoraConnection,"b"*32)
        assert row.token_hash == hash_token(NEXT) and row.token_hash != NEXT
        assert row.staff_id == "a"*32
        assert row.scopes == ["catalog","customers","requests","cases","admin"]


def test_browser_missing_expired_disabled_and_revoked_auth_never_renew(setup):
    client, engine = setup
    assert client.post(PREFIX+"/renew",json={"nextApiKey":NEXT}).status_code == 401
    assert client.post(PREFIX+"/renew",headers={**headers(),"origin":"https://evil.example"},json={"nextApiKey":NEXT}).status_code == 403
    with Session(engine) as db:
        row=db.get(NoraConnection,"b"*32);row.expires_at=now()-timedelta(seconds=1);db.commit()
    assert client.post(PREFIX+"/renew",headers=headers(),json={"nextApiKey":NEXT}).status_code == 401
    with Session(engine) as db:
        row=db.get(NoraConnection,"b"*32);row.expires_at=now()+timedelta(days=1)
        db.get(Staff,"a"*32).active=False;db.commit()
    assert client.post(PREFIX+"/renew",headers=headers(),json={"nextApiKey":NEXT}).status_code == 401
    with Session(engine) as db:
        db.get(Staff,"a"*32).active=True;db.get(NoraConnection,"b"*32).active=False;db.commit()
    assert client.post(PREFIX+"/renew",headers=headers(),json={"nextApiKey":NEXT}).status_code == 401


def test_renewal_cannot_change_origin_scopes_expiry_or_accept_an_unbounded_body(setup):
    client, _ = setup
    for body in [None,[],{}, {"nextApiKey":"short"}, {"nextApiKey":NEXT,"scopes":["admin"]}, {"nextApiKey":NEXT,"noraOrigin":"https://evil.example"}, {"nextApiKey":NEXT,"expiresAt":"2999-01-01"}]:
        assert client.post(PREFIX+"/renew",headers=headers(),json=body).status_code == 422
    assert client.post(PREFIX+"/renew",headers=headers(),content="x"*513).status_code == 413


def test_role_reduction_and_revocation_remain_authoritative_after_rotation(setup):
    client,engine=setup
    with Session(engine) as db:
        db.get(Staff,"a"*32).role="unknown";db.commit()
    result=client.post(PREFIX+"/renew",headers=headers(),json={"nextApiKey":NEXT})
    assert result.status_code == 200 and result.json()["scopes"] == ["admin"]
    # Restore fixture's existing owner role solely to exercise the real revoke form.
    with Session(engine) as db: db.get(Staff,"a"*32).role="owner";db.commit()
    client.cookies.set(COOKIE,"fixture-admin",path="/admin")
    assert client.post("/admin/nora/"+"b"*32+"/revoke",data={"csrf":"fixture-csrf"},follow_redirects=False).status_code == 303
    assert client.post(PREFIX+"/renew",headers=bearer(NEXT),json={"nextApiKey":"z"*64}).status_code == 401


@pytest.mark.skipif(not os.getenv("NORA_CONNECTOR_TEST_DATABASE_URL"),reason="Requires the disposable PostgreSQL fixture")
def test_postgres_competing_candidates_have_exactly_one_winner(setup):
    client,engine=setup
    def rotate(key):
        with TestClient(client.app) as browser:
            return browser.post(PREFIX+"/renew",headers=headers(),json={"nextApiKey":key}).status_code
    with ThreadPoolExecutor(max_workers=2) as pool:
        results=list(pool.map(rotate,[NEXT,"z"*64]))
    assert sorted(results) == [200,401]
    with Session(engine) as db:
        assert db.get(NoraConnection,"b"*32).token_hash in {hash_token(NEXT),hash_token("z"*64)}

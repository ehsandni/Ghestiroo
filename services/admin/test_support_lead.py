import hmac
import json
from datetime import datetime, timezone

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from . import support_lead

BRIDGE = "ghestiroo-synthetic-admin-bridge-000"
SECRET = "ghestiroo-synthetic-avina-webhook-000"
NAME = "نام آزمایشی"
CONTACT = {"fullName": f" {NAME} ", "phone": "+۹۸۹۱۲۰۰۰۰۰۰۰"}


@pytest.fixture
def support(monkeypatch):
    monkeypatch.setenv("ADMIN_BRIDGE_SECRET", BRIDGE)
    monkeypatch.setenv("GHESTIROO_CATALOG_WEBHOOK_SECRET", SECRET)
    monkeypatch.setattr(support_lead, "time", lambda: 1_820_000_000)
    support_lead.attempts.clear()
    app = FastAPI()
    app.include_router(support_lead.router)
    with TestClient(app, headers={"Authorization": f"Bearer {BRIDGE}"}) as client:
        yield client
    support_lead.attempts.clear()


def test_auth_bound_event_and_no_transcript_forwarding(support, monkeypatch):
    outgoing = []

    def upstream(request):
        outgoing.append(request)
        return httpx.Response(503 if len(outgoing) == 1 else 201)

    client = httpx.AsyncClient
    monkeypatch.setattr(support_lead.httpx, "AsyncClient", lambda **kw: client(transport=httpx.MockTransport(upstream), **kw))
    assert support.post("/internal/support/event", json=CONTACT, headers={"Authorization": "Bearer invalid"}).status_code == 401
    assert support.post("/internal/support/event", json={**CONTACT, "phone": "1234"}).status_code == 422
    assert support.post("/internal/support/event", json={**CONTACT, "fullName": " "}).status_code == 422

    event = support.post("/internal/support/event", json=CONTACT)
    assert event.status_code == 200, event.text
    token = event.json()["token"]
    assert outgoing == []
    body = {**CONTACT, "token": token}
    for invalid in ({**body, "fullName": "Other Person"}, {**body, "phone": "09120000001"},
                    {**body, "token": "0" * len(token)}, {**body, "message": "private question"}):
        assert support.post("/internal/support/lead", json=invalid).status_code == 422
    assert outgoing == []

    assert support.post("/internal/support/lead", json=body).status_code == 503
    monkeypatch.setattr(support_lead, "time", lambda: 1_820_000_010)
    assert support.post("/internal/support/lead", json=body).status_code == 204
    assert len(outgoing) == 2 and outgoing[0].content == outgoing[1].content

    assert json.loads(outgoing[1].content) == {
        "questionId": token.split(".")[0], "fullName": NAME, "phone": "09120000000",
        "askedAt": datetime.fromtimestamp(1_820_000_000, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    for request in outgoing:
        assert str(request.url) == support_lead.TARGET
        timestamp = request.headers["x-erp-timestamp"]
        signed = f"support-lead.v1.ghestiroo.{timestamp}.".encode() + request.content
        assert request.headers["x-erp-signature"] == hmac.digest(SECRET.encode(), signed, "sha256").hex()


def test_rate_limit_is_bounded_and_stops_repeated_upstream_calls(support, monkeypatch):
    monkeypatch.setattr(support_lead, "PHONE_LIMIT", 1)
    original = httpx.AsyncClient
    monkeypatch.setattr(support_lead.httpx, "AsyncClient", lambda **kw: original(
        transport=httpx.MockTransport(lambda _: httpx.Response(204)), **kw))
    event = support.post("/internal/support/event", json=CONTACT)
    body = {**CONTACT, "token": event.json()["token"]}
    assert support.post("/internal/support/lead", json=body).status_code == 204
    assert support.post("/internal/support/lead", json=body).status_code == 429

from types import SimpleNamespace
from unittest.mock import MagicMock

from fastapi import FastAPI
from fastapi.testclient import TestClient

from . import website_agencies


def test_agency_claim_uses_verified_session_metadata_and_never_sends_a_password(monkeypatch):
    user = SimpleNamespace(email="agency@example.invalid", name="Fixture Manager", phone="09000000000",
                           password_hash="never sent")
    backend = MagicMock()
    backend.__enter__.return_value.get.return_value = user
    erp = MagicMock()
    call = erp.__enter__.return_value.call
    call.return_value = {"status": "REVIEW"}
    monkeypatch.setattr(website_agencies, "SessionLocal", lambda: backend)
    monkeypatch.setattr(website_agencies, "Avina", lambda: erp)
    monkeypatch.setenv("ADMIN_BRIDGE_SECRET", "synthetic-bridge-authorized-only")
    app = FastAPI()
    app.include_router(website_agencies.router)
    client = TestClient(app)
    path = "/internal/avina/website-agencies"
    body = {"legalName": "Synthetic Agency", "nationalId": "12345678901"}
    assert client.post(path, json=body).status_code in (401, 403)
    call.assert_not_called()

    headers = {"Authorization": "Bearer synthetic-bridge-authorized-only",
               "X-Customer-Id": "39fb475e-a754-4da1-aacd-e4aa7557efbb"}
    assert client.post(path, json=body | {"approved": True}, headers=headers).status_code == 422
    assert client.post(path, json=body, headers=headers).json() == {"status": "REVIEW"}
    method, endpoint, data = call.call_args.args
    assert method == "POST" and endpoint.endswith(headers["X-Customer-Id"])
    assert data["username"] == user.email and data["approved"] is False
    assert "never sent" not in str(data)

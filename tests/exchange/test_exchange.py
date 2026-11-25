"""Rate controls and settlement regressions in a disposable database; run alone."""
import os
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

import pytest

TEMP = tempfile.TemporaryDirectory(prefix="ghestiroo-exchange-test-", ignore_cleanup_errors=True)
os.environ.update(ADMIN_DATABASE_URL="sqlite:///" + str(Path(TEMP.name) / "test.db"),
                  ADMIN_DATA_DIR=TEMP.name, ADMIN_REQUIRE_POSTGRES="false", ADMIN_AUTO_MIGRATE="false")

from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import select
from services.admin.app import app
from services.admin.db import Base, SessionLocal, engine
from services.admin.exchange import conversion, currency_cards, rates, settlement
from services.admin.models import Activity, LoginSession, Setting, Staff, now
from services.admin.security import COOKIE, hash_token


@pytest.fixture
def client():
    assert Path(engine.url.database).resolve() == (Path(TEMP.name) / "test.db").resolve()
    with engine.connect() as connection:
        connection.exec_driver_sql("PRAGMA foreign_keys=OFF")
        Base.metadata.drop_all(connection)
        Base.metadata.create_all(connection)
        connection.commit()
        connection.exec_driver_sql("PRAGMA foreign_keys=ON")
    token, csrf = uuid4().hex, uuid4().hex
    with SessionLocal.begin() as db:
        owner = Staff(username="exchange-test", name="Test", role="owner", password_hash="unused-test-hash")
        db.add(owner)
        db.flush()
        db.add(LoginSession(staff_id=owner.id, token_hash=hash_token(token), csrf=csrf, expires_at=now() + timedelta(hours=1)))
    result = TestClient(app, follow_redirects=False)
    try:
        result.cookies.set(COOKIE, token)
        result.csrf = csrf
        yield result
    finally:
        result.close()


def state(currency):
    with SessionLocal() as db:
        return next(row for row in currency_cards(db) if row["currency"] == currency)


def post(client, currency="USD", action="save", **extra):
    data = dict(csrf=client.csrf, section="currency", currency=currency,
                revision=state(currency)["revision"], action=action, rate="300,000")
    return client.post("/admin/pricing", data={**data, **extra}, headers={"Accept": "application/json"})


def test_save_apply_disable_preserves_number_and_its_timestamp(client, monkeypatch):
    import services.admin.exchange as exchange
    first = datetime(2030, 1, 1, 10, 11, tzinfo=timezone.utc)
    monkeypatch.setattr(exchange, "now", lambda: first)
    saved = post(client).json()["currency"]
    assert saved["amount"] == 300000 and not saved["enabled"]
    assert saved["saved_at"] == first.isoformat()
    assert client.get("/api/public/exchange-rates").json()["rates"]["USD"] == 0
    with SessionLocal() as db:
        assert conversion(db, "USD") is None
        with pytest.raises(HTTPException):
            settlement(db, 100, "USD", 30, 6, 12)
    monkeypatch.setattr(exchange, "now", lambda: first + timedelta(hours=1))
    enabled = post(client, action="enable").json()["currency"]
    assert enabled["enabled"] and enabled["saved_at"] == saved["saved_at"]
    assert enabled["status_changed_at"] != enabled["saved_at"]
    with SessionLocal() as db:
        assert conversion(db, "USD")["rate"] == 300000
        assert settlement(db, 100, "USD", 30, 6, 12)["cash"] == 30000000
    disabled = post(client, action="disable").json()["currency"]
    assert not disabled["enabled"] and disabled["amount"] == 300000
    assert disabled["saved_at"] == saved["saved_at"]
    assert client.get("/api/public/exchange-rates").json()["rates"]["USD"] == 0
    assert post(client, action="enable").json()["currency"]["amount"] == 300000
    with SessionLocal() as db:
        actions = list(db.scalars(select(Activity.action).where(Activity.target == "USD")))
        assert actions == ["exchange.updated", "exchange.enabled", "exchange.disabled", "exchange.enabled"]


def test_legacy_rates_keep_their_status_and_independent_saved_dates(client):
    old = "2026-10-20T12:34:00+00:00"
    with SessionLocal.begin() as db:
        db.add(Setting(key="exchange", value={"USD": 300000, "EUR": 350000, "TRY": 0, "updated_at": old}))
    assert state("USD")["enabled"] and state("EUR")["enabled"]
    eur_revision = state("EUR")["revision"]
    assert post(client, rate="۳۲۰٬۰۰۰").status_code == 200
    assert state("USD")["amount"] == 320000 and state("USD")["enabled"]
    assert state("EUR")["saved_at"] == old
    assert state("EUR")["revision"] == eur_revision
    with SessionLocal() as db:
        assert conversion(db, "EUR")["updated_at"] == old
        assert rates(db)["rates"] == {"USD": 320000, "EUR": 350000, "TRY": 0}
    assert post(client, "EUR", rate="400000", revision=eur_revision).status_code == 200


def test_stale_same_currency_write_is_rejected_without_overwriting(client):
    before = state("USD")["revision"]
    assert post(client).status_code == 200
    response = post(client, rate="900000", revision=before)
    assert response.status_code == 409
    assert state("USD")["amount"] == 300000


@pytest.mark.parametrize("amount", ["", "-1", "12.5", "1e5", "۳۰۰تومان", "1,00", "1000000001", pytest.param("9" * 5000, id="oversized-integer")])
def test_invalid_rate_never_changes_the_saved_value(client, amount):
    assert post(client).status_code == 200
    before = state("USD")
    assert post(client, rate=amount).status_code == 400
    assert state("USD") == before


def test_zero_and_unregistered_rates_cannot_be_enabled(client):
    assert post(client, action="enable").status_code == 400
    assert post(client, rate="300000").status_code == 200
    assert post(client, action="enable").status_code == 200
    assert post(client, rate="0").status_code == 200
    assert not state("USD")["enabled"]
    assert post(client, action="enable").status_code == 400
    with SessionLocal() as db:
        assert conversion(db, "IRT")["rate"] == 1


def test_page_shows_three_independent_cards_and_saved_rate_details(client):
    post(client, rate="300000")
    page = client.get("/admin/pricing")
    assert page.status_code == 200
    assert page.text.count('data-exchange-card ') == 3
    assert 'value="300,000"' in page.text
    assert '۳۰۰٬۰۰۰ تومان' in page.text
    assert 'data-exchange-time datetime=' in page.text
    assert 'id="exchange-EUR"' in page.text and 'id="exchange-TRY"' in page.text
    assert 'مدیریت گروهی نرخ‌ها' in page.text


def test_rate_controls_require_finance_access_and_csrf(client):
    assert post(client, csrf="invalid").status_code == 403
    with SessionLocal.begin() as db:
        owner = db.scalar(select(Staff))
        owner.role = "content"
    assert client.get("/admin/pricing").status_code == 403
    assert post(client).status_code == 403


def test_avina_currency_card_controls_foreign_settlement(monkeypatch):
    from types import SimpleNamespace
    from services.admin import avina_exchange_rates as provider
    from services.admin.exchange import toman

    monkeypatch.setenv("GHESTIROO_AVINA_API_URL", "https://example.invalid")
    data = provider.AvinaExchangeRates.model_validate({"data": [{
        "currencyCode": "EUR", "quoteCurrencyCode": "IRR", "rateType": "SELL",
        "rate": "1234.56", "validFrom": "2026-01-01T00:00:00Z", "validTo": None,
    }]})
    monkeypatch.setattr(provider, "fetch_avina_rates", lambda: data)
    session = SimpleNamespace(info={})
    assert rates(session)["rates"] == {"USD": 0, "EUR": 123.456, "TRY": 0}
    assert toman(2, conversion(session, "EUR", required=True)) == 247
    assert conversion(session, "USD") is None
    with pytest.raises(HTTPException):
        conversion(session, "USD", required=True)

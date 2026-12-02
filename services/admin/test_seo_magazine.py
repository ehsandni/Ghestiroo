from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import seo_magazine as magazine


@pytest.fixture
def api(tmp_path, monkeypatch):
    token = "ghestiroo-local-seo-service-token-for-tests"
    monkeypatch.setenv("SEO_SERVICE_TOKEN", token)
    engine = create_engine(f"sqlite:///{tmp_path / 'articles.db'}", connect_args={"check_same_thread": False})
    for model in [magazine.Article, magazine.Receipt, magazine.Snapshot]:
        model.__table__.create(engine)
    app = FastAPI()
    app.include_router(magazine.router)

    def transaction():
        with Session(engine) as db, db.begin():
            try:
                yield db
            except IntegrityError as error:
                raise HTTPException(409) from error

    app.dependency_overrides[magazine.session] = transaction
    with TestClient(app) as client:
        def act(op, *, headers=None, **fields):
            return client.post("/internal/seo/" + op,
                json={"site": "ghestiroo", "requestId": uuid4().hex, **fields},
                headers={"Authorization": "Bearer " + token} if headers is None else headers)
        yield client, act
    engine.dispose()


def test_publish_verify_and_rollback(api):
    client, act = api
    draft = dict(title="سفر", slug="safar", summary="خلاصه", body="## سفر\n\n[شرایط](/installments)")
    first = act("draft", requestId="order", data=draft)
    assert first.status_code == 200, first.text
    row = first.json()
    assert act("draft", requestId="order", data=draft).json() == row
    assert act("draft", requestId="order", data={**draft, "title": "Changed"}).status_code == 409
    path = "/internal/public-magazine/safar"
    assert client.get(path).status_code == 404
    assert client.get("/internal/public-magazine").json()["items"] == []
    ref = {"resourceId": row["resourceId"]}
    assert act("read", **ref).json() == row
    assert act("inventory").json()["items"] == [row]
    pub = act("publish", **ref, expectedVersion=row["version"], requestId="approval")
    assert pub.json()["data"]["state"] == "published"
    assert act("receipt", requestId="approval").json() == pub.json()
    assert act("receipt", requestId="order").json() == row
    assert act("receipt", requestId="missing").status_code == 404
    assert act("receipt", requestId="order", headers={}).status_code == 401
    assert act("rollback", **ref, expectedVersion=pub.json()["version"], data={"changeId": "order"}).status_code == 409
    assert act("publish", **ref, expectedVersion=row["version"], requestId="approval").json() == pub.json()
    assert client.get(path).json()["body"] == draft["body"]
    assert client.get("/internal/public-magazine").json()["items"][0]["slug"] == "safar"
    assert act("update", **ref, expectedVersion=row["version"], data={"title": "Stale"}).status_code == 409
    version = pub.json()["version"]
    assert act("update", **ref, expectedVersion=version, data={"price": 7}).status_code == 422
    assert act("update", **ref, expectedVersion=version, data={"slug": "other"}).status_code == 422
    assert act("update", **ref, expectedVersion=version, data={"links": [{"label": "x", "href": "//other.example/"}]}).status_code == 422
    unpub = act("rollback", **ref, expectedVersion=version, data={"changeId": "approval"})
    assert unpub.json()["data"]["state"] == "draft"
    assert client.get(path).status_code == 404
    assert client.get("/internal/public-magazine").json()["items"] == []


def test_simultaneous_writes_preserve_single_version(api):
    client, act = api
    def create(_):
        return act("draft", requestId="one", data={"title": "Hello", "slug": "hello", "body": "Hello world"}).json()
    with ThreadPoolExecutor(max_workers=2) as workers:
        records = list(workers.map(create, range(2)))
    assert records[0] == records[1]
    ref = {"resourceId": records[0]["resourceId"], "expectedVersion": "1"}
    def edit(n):
        return act("update", **ref, data={"title": f"Edit {n}"})
    with ThreadPoolExecutor(max_workers=2) as workers:
        results = list(workers.map(edit, range(2)))
    assert sorted(response.status_code for response in results) == [200, 409]
    assert len(act("inventory").json()["items"]) == 1
    assert client.get("/internal/public-magazine").json()["items"] == []


def test_site_authority_and_context(api, monkeypatch):
    _, act = api
    assert act("inventory", site="nss").status_code == 422
    assert act("read", resourceId="other", headers={}).status_code == 401
    assert act("context").status_code == 503
    monkeypatch.delenv("SEO_SERVICE_TOKEN")
    assert act("inventory").status_code == 503

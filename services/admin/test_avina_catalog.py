import hashlib
import hmac
import json
import time
from concurrent.futures import ThreadPoolExecutor

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from . import avina_catalog


TEST_KEY = 'synthetic-ghestiroo-catalog-key-for-test'


def flight(product, offer, *, origin='THR', destination='MHD', departure='2099-11-20T20:45:00Z',
           arrival='2099-11-20T22:00:00Z', capacity=4, amount='12500000'):
    return {
        'id': product, 'kind': 'ticket', 'enabled': True,
        'flight': {
            'id': offer, 'originId': origin, 'destinationId': destination,
            'originName': origin, 'destinationName': destination,
            'international': False, 'departureAt': departure, 'arrivalAt': arrival,
            'carrierName': 'Synthetic airline', 'remainingCapacity': capacity, 'status': 'ACTIVE',
            'originAirport': {'iataCode': origin}, 'destinationAirport': {'iataCode': destination},
            'cabinClassCode': 'ECONOMY', 'baggageAllowanceKg': '20',
            'standaloneSalePrice': {'amount': amount, 'currencyCode': 'IRR'},
        },
    }


def setup_client(tmp_path, monkeypatch):
    monkeypatch.setenv('GHESTIROO_CATALOG_WEBHOOK_SECRET', TEST_KEY)
    engine = create_engine(f'sqlite:///{tmp_path / "snapshot.db"}')
    avina_catalog.Snapshot.__table__.create(engine)
    app = FastAPI()
    app.include_router(avina_catalog.router)

    def transaction():
        with Session(engine) as db, db.begin():
            yield db

    app.dependency_overrides[avina_catalog.session] = transaction
    return TestClient(app)


def send(client, revision, rows, *, site='ghestiroo', version=1, key=TEST_KEY, age=0):
    body = json.dumps({'site': site, 'version': version, 'revision': revision, 'data': rows}).encode()
    stamp = str(int(time.time()) - age)
    digest = hmac.new(key.encode(), stamp.encode() + b'.' + body, hashlib.sha256).hexdigest()
    return client.post('/internal/avina/catalog-delivery', content=body,
                       headers={'x-erp-timestamp': stamp, 'x-erp-signature': digest})


def test_latest_valid_snapshot_survives_replays_and_invalid_deliveries(tmp_path, monkeypatch):
    client = setup_client(tmp_path, monkeypatch)
    first = flight('first-product', 'outbound')
    delivery = send(client, 1, [first])
    assert delivery.json() == {'accepted': True, 'revision': 1}
    initial = client.get('/internal/avina/flights').json()
    assert initial['data'][0]['outbound']['productId'] == 'first-product'
    assert send(client, 1, [first]).status_code == 200
    assert send(client, 1, [], key='another-site').status_code == 401
    assert send(client, 2, [], age=301).status_code == 401
    assert send(client, 2, [], site='jahan-bastan').status_code == 422
    assert send(client, 2, [], version=True).status_code == 422
    assert send(client, 2, [{'id': 'bad', 'kind': 'ticket', 'enabled': True}]).status_code == 422
    assert send(client, 1, []).status_code == 409
    assert client.get('/internal/avina/flights').json() == initial

    changed = flight('first-product', 'outbound', amount='11000000', capacity=2)
    assert send(client, 2, [changed]).status_code == 200
    current = client.get('/internal/avina/flights').json()['data'][0]
    assert (current['id'], current['amount'], current['capacity']) == (initial['data'][0]['id'], '11000000', 2)
    assert send(client, 3, [{**changed, 'salesStopped': True}]).status_code == 200
    assert client.get('/internal/avina/flights').json()['data'] == []
    assert send(client, 4, [changed]).status_code == 200
    assert send(client, 5, [{**changed, 'enabled': False}]).status_code == 200
    assert client.get('/internal/avina/flights').json()['data'] == []
    assert send(client, 6, [changed]).status_code == 200
    assert send(client, 7, []).status_code == 200
    assert send(client, 6, [changed]).status_code == 409
    assert client.get('/internal/avina/flights').json()['data'] == []


def test_round_trip_requires_published_reverse_and_uses_tehran_days(tmp_path, monkeypatch):
    client = setup_client(tmp_path, monkeypatch)
    outgoing = flight('outgoing-product', 'outgoing')
    returning = flight('return-product', 'return', origin='MHD', destination='THR', capacity=2,
                       departure='2099-11-21T20:35:00Z', arrival='2099-11-21T22:00:00Z')
    outgoing['flight'].update(returnMinDays=1, returnMaxDays=1, roundTripSalePrices=[
        {'returnOfferId': 'return', 'amount': '21000000', 'currencyCode': 'IRR'},
        {'returnOfferId': 'unpublished', 'amount': '15000000', 'currencyCode': 'IRR'},
    ])
    assert send(client, 1, [outgoing, returning]).status_code == 200
    offers = client.get('/internal/avina/flights').json()['data']
    pairs = [offer for offer in offers if offer['inbound']]
    assert len(offers) == 3 and len(pairs) == 1
    assert pairs[0]['productIds'] == ['outgoing-product', 'return-product']
    assert pairs[0]['capacity'] == 2
    assert send(client, 2, [outgoing, {**returning, 'salesStopped': True}]).status_code == 200
    assert not any(offer['inbound'] for offer in client.get('/internal/avina/flights').json()['data'])


def test_concurrent_deliveries_end_at_highest_revision(tmp_path, monkeypatch):
    client = setup_client(tmp_path, monkeypatch)
    with ThreadPoolExecutor(max_workers=4) as pool:
        responses = list(pool.map(lambda revision: send(client, revision, []), [2, 4, 1, 3]))
    assert responses[1].status_code == 200
    assert all(response.status_code in {200, 409} for response in responses)
    assert client.get('/internal/avina/flights').json()['revision'] == 4

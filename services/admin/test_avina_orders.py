from datetime import date, datetime
from uuid import uuid4

import httpx
import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from . import avina_orders
from .avina_catalog import Catalog, accept
from .models import WebsiteUser
from .test_avina_catalog import flight


class TestUpstream:
    __test__ = False

    def __init__(self):
        self.calls = []
        self.orders = {}
        self.amount = '12500000'
        self.lose_response = False
        self.valid_passenger = True

    def __enter__(self):
        return self

    def __exit__(self, *_):
        pass

    def call(self, method, path, payload=None, *, missing_ok=False):
        self.calls.append((method, path))
        if path == 'people/check':
            assert len(payload['passengers']) == 1
            return [{'index': 0, 'valid': self.valid_passenger}]
        if path == 'flight-quote':
            assert payload == {'productIds': ['test-product'], 'passengerCounts': {'adults': 1, 'children': 0, 'infants': 0}}
            return [{'amount': self.amount, 'currencyCode': 'IRR', 'pricingBreakdown': {
                'coverage': 'one_way', 'currencyCode': 'IRR', 'totalAmount': self.amount,
                'passengers': [{'category': 'ADT', 'amount': self.amount}],
            }}]
        if path.startswith('buyer-profile/'):
            assert method == 'PUT'
            assert payload['displayName']
            assert 'nationalId' not in payload
            return {'id': 'buyer'}
        if path == 'people':
            assert payload['displayName']
            return {'id': 'passenger', 'displayName': 'Synthetic passenger'}
        external = path.removeprefix('orders/')
        if method == 'GET':
            return self.orders.get(external)
        assert payload['ticketSelections'][0]['offerId'] == 'test-offer'
        assert payload['departureDate'] == '2099-11-21'
        assert 'payments' not in payload
        self.orders[external] = {'externalId': external, 'contractId': 'fake-only', 'contractNumber': 'SYNTH-1121',
                                 'status': 'DRAFT', 'hasConfirmedPayment': False, 'fullySettled': False}
        if self.lose_response:
            raise HTTPException(503, 'Synthetic response lost')
        return self.orders[external]


def setup(tmp_path, monkeypatch):
    engine = create_engine(f'sqlite:///{tmp_path / "orders.db"}')
    avina_orders.Base.metadata.create_all(engine)
    db_factory = sessionmaker(engine)
    monkeypatch.setattr(avina_orders, 'SessionLocal', db_factory)
    upstream = TestUpstream()
    monkeypatch.setattr(avina_orders, 'Avina', lambda: upstream)
    monkeypatch.setenv('GHESTIROO_AVINA_ORDER_KEY', 'synthetic-db-order-fingerprint-key')
    monkeypatch.setenv('ADMIN_BRIDGE_SECRET', 'synthetic-internal-bridge-only-test')
    buyer_id, other_id = str(uuid4()), str(uuid4())
    with db_factory.begin() as db:
        for identifier in (buyer_id, other_id):
            db.add(WebsiteUser(id=identifier, email=f'{identifier}@example.invalid', name='Synthetic buyer', password_hash='fixture'))
        accept(db, Catalog(site='ghestiroo', version=1, revision=1, data=[flight('test-product', 'test-offer')]))
    with db_factory() as db:
        offer = db.get(avina_orders.Snapshot, 'ghestiroo').flights[0]
    selection = {'offerId': offer['id'], 'counts': {'adults': 1, 'children': 0, 'infants': 0}, 'passengers': [{
        'first_name': 'Synthetic', 'last_name': 'Passenger', 'gender': 'male', 'nationality': 'IR',
        'birth_date': date(1990, 3, 20).isoformat(), 'document_type': 'passport', 'document_number': 'XTEST1121',
        'expiry': '2099-12-25', 'latin_first_name': 'Synthetic', 'latin_last_name': 'Passenger',
    }]}
    app = FastAPI()
    app.include_router(avina_orders.router)
    headers = {'authorization': 'Bearer synthetic-internal-bridge-only-test', 'x-customer-id': buyer_id}
    return TestClient(app), upstream, headers, other_id, selection, db_factory


def test_quote_confirmation_and_status_first_recovery(tmp_path, monkeypatch):
    client, upstream, headers, other, selection, factory = setup(tmp_path, monkeypatch)
    base = '/internal/avina/orders'
    quote = client.post(f'{base}/review', json=selection, headers=headers).json()
    assert quote['passengerFares'] == [{'category': 'ADT', 'currency': 'IRR', 'amount': '12500000'}]
    assert upstream.calls == [('POST', 'flight-quote'), ('POST', 'people/check')]
    key = str(uuid4())
    request = {**selection, 'quoteToken': quote['quoteToken'], 'key': key, 'buyer': {
        'firstName': 'Synthetic', 'lastName': 'Buyer', 'birthDate': '1990-03-20', 'nationalId': '0000000000',
    }}
    upstream.amount = '13000000'
    assert client.post(f'{base}/confirm', json=request, headers=headers).status_code == 409
    assert not upstream.orders
    assert all(path in {'people/check', 'flight-quote'} for _, path in upstream.calls)
    request['quoteToken'] = client.post(f'{base}/review', json=selection, headers=headers).json()['quoteToken']
    upstream.lose_response = True
    assert client.post(f'{base}/confirm', json=request, headers=headers).status_code == 503
    assert len(upstream.orders) == 1
    assert ('PUT', f"buyer-profile/{headers['x-customer-id']}") in upstream.calls
    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls.fromisoformat('2099-11-20T20:45:00+00:00').astimezone(tz)

    monkeypatch.setattr(avina_orders, 'datetime', Clock)
    assert client.post(f'{base}/review', json=selection, headers=headers).status_code == 409
    with factory() as db:
        sealed = db.get(avina_orders.Draft, key).prepared
        assert isinstance(sealed, bytes) and b'Synthetic' not in sealed
    assert client.get(f'{base}/{key}', headers={**headers, 'x-customer-id': other}).status_code == 404
    recovered = client.get(f'{base}/{key}', headers=headers).json()
    assert (recovered['contractNumber'], recovered['status'], recovered['paymentStatus']) == ('SYNTH-1121', 'DRAFT', 'unpaid')
    assert client.post(f'{base}/confirm', json=request, headers=headers).json() == recovered
    assert client.get(base, headers=headers).json() == [recovered]
    assert sum(method == 'POST' and path.startswith('orders/') for method, path in upstream.calls) == 1
    with factory() as db:
        assert db.get(avina_orders.Draft, key).prepared is None


def test_review_rejects_invalid_passenger_after_live_quote(tmp_path, monkeypatch):
    client, upstream, headers, _, selection, _ = setup(tmp_path, monkeypatch)
    upstream.valid_passenger = False
    response = client.post('/internal/avina/orders/review', json=selection, headers=headers)
    assert response.status_code == 422
    assert upstream.calls == [('POST', 'flight-quote'), ('POST', 'people/check')]


@pytest.mark.parametrize('stage', ['review', 'confirm'])
@pytest.mark.parametrize('status', [409, 503])
def test_live_round_trip_quote_failure_stops_passenger_registration(tmp_path, monkeypatch, stage, status):
    real_client = avina_orders.Avina
    client, _, headers, _, selection, factory = setup(tmp_path, monkeypatch)
    outgoing = flight('out-product', 'out-offer')
    returning = flight('return-product', 'return-offer', origin='MHD', destination='THR',
                       departure='2099-11-21T20:45:00Z', arrival='2099-11-21T22:00:00Z')
    outgoing['flight'].update(returnMinDays=1, returnMaxDays=1, roundTripSalePrices=[
        {'returnOfferId': 'return-offer', 'amount': '21000000', 'currencyCode': 'IRR'},
    ])
    with factory.begin() as db:
        accept(db, Catalog(site='ghestiroo', version=1, revision=2, data=[outgoing, returning]))
        pair = next(f for f in db.get(avina_orders.Snapshot, 'ghestiroo').flights if f['inbound'])
    selection['offerId'] = pair['id']
    selection['passengers'].append({**selection['passengers'][0], 'document_number': 'XTEST1122'})
    selection['counts']['adults'] = 2
    if stage == 'confirm':
        selection.update(key=str(uuid4()), quoteToken='0' * 64, buyer={
            'firstName': 'Synthetic', 'lastName': 'Buyer', 'birthDate': '1990-03-20', 'nationalId': '0000000000',
        })

    paths = []
    def respond(request):
        import json
        paths.append(request.url.path)
        assert request.url.path.endswith('/flight-quote')
        assert json.loads(request.content) == {
            'productIds': ['out-product', 'return-product'],
            'passengerCounts': {'adults': 2, 'children': 0, 'infants': 0},
        }
        return httpx.Response(status, json={'error': {'message': 'ظرفیت بلیت کافی نیست.'}})

    class LiveQuote(real_client):
        def __enter__(self):
            self.http = httpx.Client(base_url='https://fixture.invalid/', transport=httpx.MockTransport(respond))
            return self

    monkeypatch.setattr(avina_orders, 'Avina', LiveQuote)
    response = client.post(f'/internal/avina/orders/{stage}', json=selection, headers=headers)
    assert response.status_code == status
    if status == 409:
        assert 'تعداد مسافران را کاهش دهید' in response.json()['detail']
    assert len(paths) == 1
    with factory() as db:
        assert not db.query(avina_orders.Draft).count()


def test_pending_draft_cannot_start_an_expired_sale_but_remains_in_history(tmp_path, monkeypatch):
    client, upstream, headers, _, _, factory = setup(tmp_path, monkeypatch)
    buyer, key = headers['x-customer-id'], str(uuid4())
    external = avina_orders.external_id(buyer, key)
    payload = {'ticketSelections': [{'departureAt': '2020-11-20T20:45:00+00:00'}]}
    prepared = avina_orders.seal_order(payload, external)
    with factory.begin() as db:
        db.add(avina_orders.Draft(id=key, buyer_id=buyer, fingerprint='expired-fixture', route='Synthetic route',
                                  created_at=datetime.fromisoformat('2020-11-19T08:00:00+00:00'), prepared=prepared))

    base = '/internal/avina/orders'
    assert client.post(f'{base}/{key}/resume', headers=headers).status_code == 409
    assert upstream.calls == [('GET', f'orders/{external}')]
    assert client.get(base, headers=headers).json()[0]['id'] == key
    with factory() as db:
        assert db.get(avina_orders.Draft, key).prepared == prepared

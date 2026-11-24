from copy import deepcopy
import json
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from . import avina_tour_applications as applications
from .models import WebsiteUser


PUBLICATION = '08645db7-113b-401f-82ca-7f2152400581'
ROOM = {
    'publicationId': 'de057920-c775-4dd7-a741-85f1bfd8d8e2', 'hotelName': 'Synthetic hotel', 'hotelId': 'fixture-hotel',
    'roomCode': json.dumps([2, 'fixture-room', 1, [[2, 12]], 'BB']), 'roomTypeName': 'Family room',
    'checkIn': '2099-11-20', 'checkOut': '2099-11-27',
    'prices': [{'currencyCode': 'IRR', 'amount': '12000000'}, {'currencyCode': 'EUR', 'amount': '15.50'}],
}
PRODUCT = {
    'id': PUBLICATION, 'kind': 'tour', 'enabled': True, 'version': 4, 'rooms': [ROOM],
    'tour': {'version': 3, 'startsOn': '2099-11-20', 'endsOn': '2099-11-27', 'remainingCapacity': 4,
             'package': {'name': 'Synthetic fixed tour'},
             'outbound': {'departureAt': '2099-11-20T09:00:00Z', 'arrivalAt': '2099-11-20T11:00:00Z',
                          'originName': 'THR', 'destinationName': 'AYT', 'originId': 'thr', 'destinationId': 'ayt', 'international': True},
             'returning': {'departureAt': '2099-11-27T09:00:00Z', 'arrivalAt': '2099-11-27T11:00:00Z',
                           'originId': 'ayt', 'destinationId': 'thr'}},
}
BUYER = {'firstName': 'Synthetic', 'lastName': 'Buyer', 'phone': '09120000000', 'birthDate': '1990-01-01',
         'nationalId': '0013549802', 'address': 'Synthetic test street', 'postalCode': '1456789012'}


@pytest.fixture
def customer_site(tmp_path, monkeypatch):
    env = {'AVINA_TOUR_APPLICATIONS_ENABLED': 'true', 'GHESTIROO_AVINA_ORDER_KEY': 'synthetic-order-key-for-crypto-tests',
           'ADMIN_BRIDGE_SECRET': 'synthetic-bridge-authorized-only'}
    for name, value in env.items():
        monkeypatch.setenv(name, value)
    engine = create_engine(f'sqlite:///{tmp_path / "app.db"}')
    factory = sessionmaker(engine)
    WebsiteUser.__table__.create(engine)
    applications.TourApplication.__table__.create(engine)
    buyers = [str(uuid4()), str(uuid4())]
    with factory.begin() as db:
        for user in buyers:
            db.add(WebsiteUser(id=user, email=f'{user}@example.invalid', name='Synthetic user', password_hash='fixture'))
    monkeypatch.setattr(applications, 'SessionLocal', factory)
    rows, calls = [deepcopy(PRODUCT)], []

    class LiveCatalog:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            pass

        def call(self, method, path, payload=None, *, missing_ok=False):
            calls.append((method, path))
            if (method, path) == ('GET', 'catalog'):
                return deepcopy(rows)
            if method == 'GET' and path.startswith('orders/GH-TOUR-'):
                assert missing_ok
                return None
            if method == 'PUT' and path.startswith('buyer-profile/'):
                assert path == f'buyer-profile/{buyers[0]}'
                assert payload['roles'] == ['customer']
                assert 'nationalId' not in payload
                return {'id': 'payer'}
            if (method, path) == ('POST', 'people'):
                assert payload['roles'] == ['passenger']
                return {'id': payload['passportNumber'], 'displayName': 'Synthetic Traveler'}
            if method == 'POST' and path.startswith('dated-tour-orders/GH-TOUR-'):
                assert payload['publicationId'] == PUBLICATION
                assert payload['rooms'] == [
                    {'publicationId': ROOM['publicationId'], 'roomCode': ROOM['roomCode'], 'passengerIndexes': [0, 1]},
                ]
                assert payload['expectedTotals'] == [
                    {'currencyCode': 'EUR', 'amount': '15.50'}, {'currencyCode': 'IRR', 'amount': '12000000'},
                ]
                return {'externalId': path.split('/')[1], 'contractId': 'synthetic-contract', 'contractNumber': 4202}
            assert (method, path) == ('POST', 'people/check') and missing_ok is True
            assert [person['passportNumber'] for person in payload['passengers']] == ['SYNTHYOUNG', 'SYNTHADULT']
            assert all('passportFirstName' in person and 'birthDate' in person for person in payload['passengers'])
            if rows[0].get('preflightUnavailable'):
                return None
            return [{'index': index, 'valid': index != rows[0].get('invalidPassengerIndex')}
                    for index in range(len(payload['passengers']))]

    monkeypatch.setattr(applications, 'Avina', LiveCatalog)
    app = FastAPI()
    app.include_router(applications.router)
    headers = {'Authorization': f'Bearer {env["ADMIN_BRIDGE_SECRET"]}', 'X-Customer-Id': buyers[0]}
    return TestClient(app), factory, headers, buyers[1], rows, calls


BASE = '/internal/avina/tour-applications'


def selection(client, headers):
    response = client.get(f'{BASE}/catalog/{PUBLICATION}', headers=headers)
    assert response.status_code == 200, response.text
    room, = response.json()['rooms']
    assert room['childAges'] == [[2, 12]] and 'roomCode' not in room
    person = {'first_name': 'Synthetic', 'last_name': 'Traveler', 'gender': 'male', 'nationality': 'IR',
              'document_type': 'passport', 'expiry': '2099-12-01', 'latin_first_name': 'test', 'latin_last_name': 'person'}
    return {'publicationId': PUBLICATION, 'buyer': BUYER,
            'passengers': [{**person, 'birth_date': '2094-01-01', 'document_number': 'SYNTHYOUNG'},
                           {**person, 'birth_date': '1990-01-01', 'document_number': 'SYNTHADULT'}],
            'rooms': [{'roomId': room['id'], 'passengerIndexes': [0, 1]}]}


def test_application_receipt_is_private_encrypted_idempotent_and_creates_unpaid_contract(customer_site, monkeypatch):
    client, factory, owner, other, rows, calls = customer_site
    payload = selection(client, owner)
    review = client.post(f'{BASE}/review', headers=owner, json=payload)
    assert review.status_code == 200, review.text
    accepted = {**payload, 'quoteToken': review.json()['quoteToken'], 'key': str(uuid4())}
    response = client.post(f'{BASE}/confirm', headers=owner, json=accepted)
    assert response.status_code == 200, response.text
    receipt = response.json()
    assert receipt['status'] == 'awaiting_avina' and receipt['paymentAvailable'] is False
    assert receipt['contractNumber'] == '4202'
    assert receipt['quote']['totals'] == [{'currency': 'EUR', 'amount': '15.50'}, {'currency': 'IRR', 'amount': '12000000'}]
    assert response.headers['cache-control'] == 'private, no-store'
    assert client.get(f'{BASE}/{receipt["id"]}', headers={**owner, 'X-Customer-Id': other}).status_code == 404
    assert client.get(f'{BASE}/{receipt["id"]}/insurance', headers={**owner, 'X-Customer-Id': other}).status_code == 404
    assert client.get(f'{BASE}/{receipt["id"]}/insurance/{uuid4()}', headers={**owner, 'X-Customer-Id': other}).status_code == 404
    assert client.get(BASE, headers={**owner, 'X-Customer-Id': other}).json() == []
    assert client.post(f'{BASE}/confirm', headers={**owner, 'X-Customer-Id': other}, json=accepted).status_code == 409

    rows[0]['enabled'] = False
    assert client.post(f'{BASE}/confirm', headers=owner, json=accepted).json() == receipt
    assert client.get(BASE, headers=owner).json() == [receipt]
    with factory() as db:
        stored, = db.scalars(select(applications.TourApplication)).all()
        assert b'SYNTHADULT' not in stored.prepared and b'Synthetic test street' not in stored.prepared
        assert 'passengers' not in stored.summary and 'buyer' not in stored.summary
    assert calls.count(('POST', 'people/check')) == 1
    assert sum(method == 'POST' and path.startswith('dated-tour-orders/') for method, path in calls) == 1
    assert not any('payment' in path or 'paid' in path for _, path in calls)
    from datetime import datetime

    class AfterDeparture(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls.fromisoformat('2099-11-20T09:00:00+00:00').astimezone(tz)

    monkeypatch.setattr(applications, 'datetime', AfterDeparture)
    assert client.get(f'{BASE}/{receipt["id"]}', headers=owner).json() == {**receipt, 'status': 'expired'}


@pytest.fixture(autouse=True)
def test_clock(monkeypatch):
    from datetime import datetime

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls.fromisoformat('2099-11-19T09:00:00+00:00').astimezone(tz)

    monkeypatch.setattr(applications, 'datetime', Clock)


def test_review_rejects_duplicate_assignments_invented_prices_and_changed_live_quote(customer_site):
    client, factory, owner, _, rows, _ = customer_site
    payload = selection(client, owner)
    duplicate = {**payload['rooms'][0], 'passengerIndexes': [0, 0]}
    assert client.post(f'{BASE}/review', headers=owner, json={**payload, 'rooms': [duplicate]}).status_code == 422
    assert client.post(f'{BASE}/review', headers=owner, json={**payload, 'amount': '1'}).status_code == 422
    invented = {**payload['rooms'][0], 'roomId': 'a' * 64}
    assert client.post(f'{BASE}/review', headers=owner, json={**payload, 'rooms': [invented]}).status_code == 409
    token = client.post(f'{BASE}/review', headers=owner, json=payload).json()['quoteToken']
    rows[0]['rooms'][0]['prices'][0]['amount'] = '13000000'
    assert client.post(f'{BASE}/confirm', headers=owner,
                       json={**payload, 'quoteToken': token, 'key': str(uuid4())}).status_code == 409
    with factory() as db:
        assert db.scalar(select(applications.TourApplication)) is None


@pytest.mark.parametrize('change', [{'salesStopped': True}, {'previewOnly': True}, {'kind': 'floating-tour'}, {'rooms': []}])
def test_ineligible_publications_do_not_open_checkout(customer_site, change):
    client, _, owner, _, rows, _ = customer_site
    rows[0].update(change)
    assert client.get(f'{BASE}/catalog/{PUBLICATION}', headers=owner).status_code == 409


def test_previously_approved_departed_variant_and_wrong_booking_scope_are_rejected(customer_site):
    client, _, owner, _, rows, _ = customer_site
    payload = selection(client, owner)
    rows[0]['pastDepartureApproved'] = True
    rows[0]['tour']['outbound']['departureAt'] = '2099-11-19T09:00:00Z'
    assert client.post(f'{BASE}/review', headers=owner, json=payload).status_code == 409
    assert client.get(f'{BASE}/catalog/{PUBLICATION}').status_code in {401, 403}


def test_draft_packages_can_never_start_checkout(customer_site):
    client, _, owner, _, rows, _ = customer_site
    rows[0]['tour']['package']['publicationStatus'] = 'DRAFT'
    assert client.get(f'{BASE}/catalog/{PUBLICATION}', headers=owner).status_code == 409


@pytest.mark.parametrize('scenario,status', [('preflightUnavailable', 503), ('invalidPassengerIndex', 422)])
def test_preflight_failure_cannot_create_local_success(customer_site, scenario, status):
    client, factory, owner, _, rows, calls = customer_site
    payload = selection(client, owner)
    token = client.post(f'{BASE}/review', headers=owner, json=payload).json()['quoteToken']
    assert ('POST', 'people/check') not in calls
    rows[0][scenario] = True if scenario == 'preflightUnavailable' else 0
    assert client.post(f'{BASE}/confirm', headers=owner,
                       json={**payload, 'quoteToken': token, 'key': str(uuid4())}).status_code == status
    with factory() as db:
        assert db.scalar(select(applications.TourApplication)) is None

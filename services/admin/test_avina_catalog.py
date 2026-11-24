import hashlib
import hmac
import json
import time
from copy import deepcopy
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from . import avina_catalog
from .models import Catalog as TravelRecord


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
    TravelRecord.__table__.create(engine)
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
    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls.fromisoformat('2099-11-20T20:45:00+00:00').astimezone(tz)

    monkeypatch.setattr(avina_catalog, 'datetime', Clock)
    current = client.get('/internal/avina/flights').json()
    assert current['revision'] == 1
    assert [item['productIds'] for item in current['data']] == [['return-product']]
    assert send(client, 1, [outgoing, returning]).status_code == 200
    assert send(client, 2, [outgoing, {**returning, 'salesStopped': True}]).status_code == 200
    assert not any(offer['inbound'] for offer in client.get('/internal/avina/flights').json()['data'])


def test_concurrent_deliveries_end_at_highest_revision(tmp_path, monkeypatch):
    client = setup_client(tmp_path, monkeypatch)
    with ThreadPoolExecutor(max_workers=4) as pool:
        responses = list(pool.map(lambda revision: send(client, revision, []), [2, 4, 1, 3]))
    assert responses[1].status_code == 200
    assert all(response.status_code in {200, 409} for response in responses)
    assert client.get('/internal/avina/flights').json()['revision'] == 4


def dated_tour():
    image = '/api/v1/master-data/hotel-images/' + 'a' * 64 + '.webp'
    hotel = {'id': 'hotel-a', 'identificationCode': 'HTL-AYT-01', 'name': 'Antalya First',
             'starRating': 5, 'city': {'name': 'آنتالیا', 'country': {'name': 'ترکیه', 'code': 'TR'}},
             'sourceMainImage': image, 'sourceGalleryImages': image}
    def room(name, amount):
        return {'hotelId': hotel['id'], 'roomTypeName': name, 'checkIn': '2099-11-20',
                'checkOut': '2099-11-27', 'kind': 'double',
                'hotel': [{'amount': amount, 'currencyCode': 'IRR'}],
                'total': [{'amount': amount, 'currencyCode': 'IRR'}, {'amount': '37.50', 'currencyCode': 'EUR'}]}
    return {'id': 'publication-a', 'kind': 'tour', 'resourceId': 'departure-a', 'enabled': True,
            'version': 1, 'previewOnly': True, 'salesStopped': True,
            'tour': {'startsOn': '2099-11-20', 'endsOn': '2099-11-27', 'remainingCapacity': 0,
                     'package': {'id': 'package-a', 'name': 'آنتالیا'}},
            'presentation': {'publishHotelProfiles': True},
            'hotels': [hotel], 'passengerRates': [room('standard', '87654321'), room('sea view', '123456789')]}


def test_tour_snapshot_preserves_flights_rates_and_profile_permissions(tmp_path, monkeypatch):
    client = setup_client(tmp_path, monkeypatch)
    tour = dated_tour()
    air = flight('flight-a', 'offer-a')
    assert send(client, 1, [tour, air]).status_code == 200
    response = client.get('/internal/avina/tours?record_id=avina-package-a').json()
    product, = response['data']
    period, = product['periods']
    assert (period['id'], period['preview'], period['stopped']) == ('departure-a', True, True)
    assert len({option['id'] for option in period['options']}) == 2
    assert period['options'][0]['rates'][0]['total'] == [
        {'amount': '8765432.1', 'currency': 'IRT'}, {'amount': '37.5', 'currency': 'EUR'}]
    assert period['options'][1]['stays'][0]['room'] == 'sea view'
    profile, = product['hotels']
    assert profile['code'] == 'HTL-AYT-01' and profile['profileId'] == 'avina-hotel-a'
    assert client.get('/internal/avina/hotels/avina-hotel-a').json()['profile']['city'] == 'آنتالیا'
    image, = profile['images']
    assert client.get(image.replace('/api/v1/erp', '/internal/avina')).json()['url'].endswith('.webp')
    assert send(client, 1, [tour, air]).status_code == 200

    changed = deepcopy(tour)
    changed['passengerRates'][0]['total'][0]['amount'] = '90000000'
    changed['presentation']['publishHotelProfiles'] = False
    assert send(client, 2, [changed, air], site='nss').status_code == 422
    assert send(client, 2, [changed, air]).status_code == 200
    assert send(client, 1, [tour, air]).status_code == 409
    assert send(client, 2, [tour, air]).status_code == 409
    assert client.get('/internal/avina/tours').json()['data'][0]['periods'][0]['options'][0]['rates'][0]['total'][0]['amount'] == '9000000'
    assert client.get('/internal/avina/hotels/avina-hotel-a').status_code == 404
    assert send(client, 3, [{**changed, 'enabled': False}, air]).status_code == 200
    assert client.get('/internal/avina/tours?record_id=avina-package-a').json()['data'] == []
    assert client.get(image.replace('/api/v1/erp', '/internal/avina')).status_code == 404
    assert len(client.get('/internal/avina/flights').json()['data']) == 1


def test_floating_periods_keep_stays_and_rates_for_their_own_dates(tmp_path, monkeypatch):
    client = setup_client(tmp_path, monkeypatch)
    tour = dated_tour()
    stay = {'hotelId': 'hotel-a', 'room': 'standard', 'service': 'BB', 'nights': 7}
    price = {'startsOn': '2099-11-20', 'endsOn': '2099-11-27', 'nights': 7, 'stays': [stay],
             'prices': {'childNoBed': [{'currency': 'EUR', 'amount': '120'}]}}
    floating = {**tour, 'kind': 'floating-tour', 'id': 'publication-floating',
                'floatingTour': {'package': {'id': 'floating-package', 'name': 'آنتالیا'},
                                 'dated': [price], 'monthly': {'calendar': 'PERSIAN', 'months': [2, 3],
                                      'rows': [{**price, 'startsOn': None, 'endsOn': None,
                                                'stays': [{**stay, 'room': 'sea view'}]}]}}}
    assert send(client, 5, [floating]).status_code == 200
    dated, monthly = client.get('/internal/avina/tours').json()['data'][0]['periods']
    assert dated['id'] != monthly['id']
    assert dated['start'] == '2099-11-20' and dated['options'][0]['stays'][0]['room'] == 'standard'
    assert monthly['monthly']['months'] == [2, 3] and monthly['options'][0]['stays'][0]['room'] == 'sea view'
    assert monthly['options'][0]['rates'][0]['group'] == 'child_no_bed'


def test_floating_tour_later_rate_survives_an_earlier_same_day_departure(tmp_path, monkeypatch):
    client = setup_client(tmp_path, monkeypatch)
    tour = dated_tour()
    stay = {'hotelId': 'hotel-a', 'room': 'standard', 'service': 'BB', 'nights': 7}
    price = {'startsOn': '2099-11-20', 'endsOn': '2099-11-27', 'nights': 7, 'stays': [stay],
             'prices': {'double': [{'currency': 'EUR', 'amount': '120'}]}}

    def schedule(hour):
        return {'outbound': {'departureAt': f'2099-11-20T{hour}:00:00Z'},
                'inbound': {'departureAt': '2099-11-27T09:00:00Z'}}

    floating = {**tour, 'kind': 'floating-tour', 'id': 'publication-floating',
                'floatingTour': {'package': {'id': 'floating-package', 'name': 'آنتالیا'}, 'dated': [
                    {**price, 'flightSchedule': schedule('08')},
                    {**price, 'stays': [{**stay, 'room': 'late departure'}], 'flightSchedule': schedule('10')},
                ]}}
    assert send(client, 1, [floating]).status_code == 200
    earlier, later = client.get('/internal/avina/tours').json()['data'][0]['periods']
    assert earlier['id'] != later['id']
    assert '_schedule' not in later['options'][0]

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls.fromisoformat('2099-11-20T08:00:00+00:00').astimezone(tz)

    monkeypatch.setattr(avina_catalog, 'datetime', Clock)
    result = client.get('/internal/avina/tours?record_id=avina-floating-package').json()
    assert result['revision'] == 1 and result['data'][0]['periods'] == [later]
def test_public_catalog_expires_each_tour_variant_at_departure_even_when_previously_approved():
    from .avina_tours import active_tours

    same_day = {'start': '2026-11-24', 'end': '2026-11-27'}
    expired = {**same_day, 'outbound': {'departureAt': '2026-11-24T11:30:00+03:30'},
               'pastDepartureApproved': True}
    future = {**same_day, 'outbound': {'departureAt': '2026-11-24T12:00:00+03:30'}}
    invalid_return = {**future, 'returning': {'departureAt': '2026-11-24T11:15:00+03:30'}}
    date_only = {**same_day, 'outbound': {'departureAt': '2026-11-24T11:00:00'}}
    monthly = {'monthly': {'calendar': 'PERSIAN', 'months': [2, 3]}, 'start': None, 'end': None}
    items = [{'periods': [expired, future, invalid_return, date_only, monthly]}, {'periods': [expired]}]
    started = datetime.fromisoformat('2026-11-24T08:00:00+00:00')
    last_second = datetime.fromisoformat('2026-11-24T20:29:59+00:00')
    midnight = datetime.fromisoformat('2026-11-24T20:30:00+00:00')

    assert list(active_tours(items, started)) == [{'periods': [future, date_only, monthly]}]
    assert list(active_tours(items, last_second)) == [{'periods': [date_only, monthly]}]
    assert list(active_tours(items, midnight)) == [{'periods': [monthly]}]
    assert items[0]['periods'][0]['pastDepartureApproved'] is True


def test_dated_tour_disappears_from_list_detail_and_related_public_views(tmp_path, monkeypatch):
    client = setup_client(tmp_path, monkeypatch)
    tour = dated_tour()
    assert send(client, 1, [tour]).status_code == 200
    hotel = client.get('/internal/avina/hotels/avina-hotel-a').json()['profile']
    image = hotel['images'][0].replace('/api/v1/erp', '/internal/avina')

    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls.fromisoformat('2099-11-20T20:30:00+00:00').astimezone(tz)

    monkeypatch.setattr(avina_catalog, 'datetime', Clock)
    assert client.get('/internal/avina/tours').json()['data'] == []
    detail = client.get('/internal/avina/tours?record_id=avina-package-a').json()
    assert detail['revision'] == 1 and detail['data'] == []
    assert client.get('/internal/avina/hotels/avina-hotel-a').status_code == 404
    assert client.get(image).status_code == 404
    assert send(client, 1, [tour]).status_code == 200

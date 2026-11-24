"""Public tour projection of the signed, site-local Avina snapshot."""

import hashlib
import json
import re
import unicodedata
from datetime import date
from decimal import Decimal
from urllib.parse import urljoin, urlsplit

from sqlalchemy import select

from .avina_expiry import departure_is_current
from .models import Catalog


ID = re.compile(r'[a-zA-Z0-9_-]{1,90}')
UPLOAD = re.compile(r'/api/v1/master-data/hotel-images/[a-f0-9]{64}\.webp')
HOTEL_PHOTO = re.compile(r'/media/[a-zA-Z0-9_./-]+\.(?:jpe?g|png|webp)', re.I)
GROUPS = {
    'single': 'single', 'double': 'double', 'extra': 'extra',
    'childWithBed': 'child_bed', 'childBed': 'child_bed',
    'childWithoutBed': 'child_no_bed', 'childNoBed': 'child_no_bed', 'infant': 'infant',
}


def string(value):
    return value.strip() if isinstance(value, str) else ''


def identifier(value):
    if not isinstance(value, str) or not ID.fullmatch(value):
        raise ValueError('Invalid catalog identity')
    return value


def day(value):
    parsed = date.fromisoformat(value)
    if parsed.isoformat() != value:
        raise ValueError('Invalid catalog date')
    return value


def key(*parts):
    return hashlib.sha256(json.dumps(parts, ensure_ascii=False).encode()).hexdigest()


def media_url(value):
    value = string(value)
    if value.startswith('/') and UPLOAD.fullmatch(value):
        value = urljoin('https://avinaofficial.ir', value)
    url = urlsplit(value)
    if url.scheme != 'https' or url.query or url.fragment:
        return ''
    if url.netloc == 'avinaofficial.ir' and UPLOAD.fullmatch(url.path):
        return value
    if url.netloc == 'www.adalyahotels.com' and HOTEL_PHOTO.fullmatch(url.path) and '..' not in url.path:
        return value
    return ''


def money_parts(values):
    result = []
    for value in values or []:
        amount = value.get('amount')
        currency = value.get('currencyCode') or value.get('currency')
        if not isinstance(amount, str) or not re.fullmatch(r'\d{1,15}(?:\.\d{1,4})?', amount):
            raise ValueError('Invalid sale rate amount')
        if not isinstance(currency, str) or not re.fullmatch(r'[A-Z]{3}', currency):
            raise ValueError('Invalid sale rate currency')
        parsed = Decimal(amount)
        if currency == 'IRR':
            parsed, currency = parsed / 10, 'IRT'
        result.append({'amount': format(parsed.normalize(), 'f'), 'currency': currency})
    return result


def hotel_profile(hotel):
    city = hotel.get('city') or {}
    country = city.get('country') or {}
    images = [hotel.get('sourceMainImage'), *string(hotel.get('sourceGalleryImages')).split('|')]
    return {
        'id': identifier(hotel['id']), 'code': string(hotel.get('identificationCode')),
        'title': string(hotel.get('name')), 'latinTitle': string(hotel.get('englishName')),
        'city': string(city.get('name')), 'country': string(country.get('name')),
        'countryCode': string(country.get('code')),
        'stars': hotel['starRating'] if type(hotel.get('starRating')) is int and 1 <= hotel['starRating'] <= 5 else 0,
        'address': string(hotel.get('address')), 'board': string(hotel.get('serviceLevel')),
        'description': string(hotel.get('description')), 'rules': string(hotel.get('hotelRules')),
        'refund': string(hotel.get('sourceRefundRules')),
        'amenities': '\n'.join(string((item.get('facility') or {}).get('name')) for item in hotel.get('facilities', [])),
        'images': list(dict.fromkeys(url for value in images if (url := media_url(value))))[:20],
    }


def flight(leg):
    if not leg:
        return None
    result = {field: string(leg.get(field)) for field in (
        'originName', 'destinationName', 'carrierName', 'serviceNumber',
        'departureAt', 'arrivalAt', 'cabinClassCode',
    )}
    for field in ('origin', 'destination'):
        airport = leg.get(field + 'Airport') or {}
        result[field + 'Name'] = result[field + 'Name'] or string(airport.get('name'))
        result[field + 'Airport'] = string(airport.get('iataCode')) or string(airport.get('code'))
    for field in ('economyBaggageKg', 'businessBaggageKg'):
        if type(leg.get(field)) is int:
            result[field] = leg[field]
    return result


def dated_options(row, hotels):
    options = {}
    for rate in row.get('passengerRates', []):
        group = GROUPS.get(rate.get('kind'))
        if not group:
            continue
        hotel = identifier(rate['hotelId'])
        start, end = day(rate['checkIn']), day(rate['checkOut'])
        room = string(rate.get('roomTypeName'))
        board = string(rate.get('board'))
        room_id = key(hotel, rate.get('roomTypeId') or room, board, start, end)
        option = options.setdefault(room_id, {
            'id': room_id, 'stays': [{'hotelId': hotel, 'room': room, 'board': board,
                'start': start, 'end': end}], 'rates': [],
        })
        projected = {'id': key(room_id, group, rate.get('childAgeMin'), rate.get('childAgeMaxExclusive'), len(option['rates'])),
            'group': group, 'total': money_parts(rate.get('total')),
            'hotel': money_parts(rate.get('hotel')), 'flight': money_parts(rate.get('flight')),
            'ageMin': rate.get('childAgeMin'), 'ageMax': rate.get('childAgeMaxExclusive')}
        if projected['total']:
            option['rates'].append(projected)
    for room in row.get('rooms', []):
        stays = room.get('stays') or []
        if len(stays) < 2:
            continue
        room_id = key(*[room.get(field) for field in ('publicationId', 'roomCode', 'checkIn', 'checkOut')])
        options[room_id] = {'id': room_id, 'stays': [{
            'hotelId': identifier(stay['hotelId']), 'room': string(stay.get('roomTypeName')),
            'board': string(stay.get('board')), 'start': day(stay['checkIn']), 'end': day(stay['checkOut']),
        } for stay in stays], 'rates': []}
    priced = {stay['hotelId'] for option in options.values() for stay in option['stays']}
    for hotel in hotels:
        if hotel['id'] not in priced:
            room_id = key(hotel['id'])
            options[room_id] = {'id': room_id, 'stays': [{'hotelId': hotel['id']}], 'rates': []}
    return list(options.values())


def floating_periods(row, product):
    result = {}
    monthly = product.get('monthly') or {}
    periods = [(price, None) for price in product.get('dated', [])]
    periods.extend((price, monthly) for price in monthly.get('rows', []))
    for price, months in periods:
        start, end = (None, None) if months else (day(price['startsOn']), day(price['endsOn']))
        nights = price['nights']
        if type(nights) is not int or not 1 <= nights <= 90:
            raise ValueError('Invalid length of stay')
        schedule = price.get('flightSchedule') or {}
        route = row.get('floatingRoute') or {}
        legs = {'outbound': flight(schedule.get('outbound') or route), 'returning': flight(schedule.get('inbound'))}
        period = result.setdefault(key(row['id'], start, end, nights), {
            'start': start, 'end': end, 'nights': nights, 'capacity': None,
            'monthly': {'calendar': months['calendar'], 'months': months['months']} if months else None,
            **legs,
            'options': [],
        })
        stays = [{'hotelId': identifier(stay['hotelId']), 'room': string(stay.get('room')),
                  'board': string(stay.get('service')), 'nights': stay.get('nights')} for stay in price['stays']]
        option_id = key(row['id'], start, end, stays)
        option = {'id': option_id, 'stays': stays, 'rates': [
            {'id': key(option_id, group), 'group': GROUPS[group], 'total': money_parts(parts)}
            for group, parts in price['prices'].items() if group in GROUPS and parts
        ]}
        if not months and any(period[name] != leg for name, leg in legs.items()):
            option['_schedule'] = legs
        period['options'].append(option)
    return list(result.values())


def project_tours(items):
    result = []
    for row in items:
        kind = row.get('kind')
        if kind not in ('tour', 'floating-tour') or row.get('enabled') is not True:
            continue
        identifier(row['id'])
        identifier(row['resourceId'])
        product = row['tour' if kind == 'tour' else 'floatingTour']
        if product.get('isActive') is False or product.get('isDeleted') is True:
            continue
        package = product['package']
        presentation = row.get('presentation') or {}
        details = package.get('details') or {}
        hotels = [hotel_profile(hotel) for hotel in row.get('hotels', [])]
        if kind == 'tour':
            start, end = day(product['startsOn']), day(product['endsOn'])
            periods = [{
                'start': start, 'end': end,
                'nights': (date.fromisoformat(end) - date.fromisoformat(start)).days,
                'capacity': product.get('remainingCapacity'),
                'outbound': flight(product.get('outbound')), 'returning': flight(product.get('returning')),
                'options': dated_options(row, hotels),
            }]
        else:
            periods = floating_periods(row, product)
        publication_id = row['id']
        for period in periods:
            period.update({
                'id': row['resourceId'] if kind == 'tour' else key(publication_id, period['start'], period['end'], period['nights']),
                'publicationId': publication_id, 'resourceId': row['resourceId'],
                'version': row['version'], 'preview': row.get('previewOnly') is True,
                'stopped': row.get('salesStopped') is True,
                'pastDepartureApproved': row.get('pastDepartureApproved') is True,
            })
        result.append({
            'id': 'avina-' + identifier(package['id']), 'kind': kind, 'periods': periods, 'hotels': hotels,
            'title': string(presentation.get('title')) or string(product.get('name')) or string(package.get('name')),
            'englishName': string(presentation.get('englishName')) or string(product.get('englishName')) or string(package.get('englishName')),
            'summary': string(details.get('summary')),
            'description': string(presentation.get('description')) or string(details.get('description')),
            'services': [string(details.get('services')), *[label for field, label in (
                ('transferOutbound', 'ترانسفر رفت'), ('transferReturn', 'ترانسفر برگشت'),
                ('visa', 'ویزا'), ('cityTour', 'گشت شهری'), ('tourGuide', 'راهنمای تور'), ('insuranceId', 'بیمهٔ سفر'),
            ) if package.get(field)]],
            'documents': string(details.get('requiredDocuments')), 'refund': string(details.get('refundRules')),
            'itinerary': [{field: step.get(field) for field in ('title', 'description', 'location', 'stayDays')}
                          for step in details.get('itinerary') or []],
            'image': media_url(details.get('image') or details.get('coverImage')),
            'publishProfiles': presentation.get('publishHotelProfiles') is True,
        })
    return result


def normalize(value):
    folded = unicodedata.normalize('NFKD', string(value).casefold().translate(str.maketrans('يكۀ', 'یکه')))
    return ''.join(char for char in folded if char.isalnum())


def country_key(value):
    name = normalize(value)
    return {'ترکیه': 'tr', 'turkey': 'tr', 'türkiye': 'tr', 'turkiye': 'tr',
            'ایران': 'ir', 'iran': 'ir'}.get(name, name)


def published_hotels(db):
    rows = db.scalars(select(Catalog).where(Catalog.status == 'published',
        Catalog.kind.in_(('hotels', 'countries', 'destinations')))).all()
    related = {row.id: row for row in rows if row.kind != 'hotels'}
    result = []
    for row in rows:
        if row.kind != 'hotels':
            continue
        details = row.details
        city = related.get(details.get('destination'))
        country = related.get(details.get('country') or (city.details.get('country') if city else ''))
        result.append({
            'id': row.id,
            'code': normalize(details.get('identification_code') or details.get('hotel_code') or row.external_id),
            'names': {normalize(row.title), normalize(details.get('latin_title'))} - {''},
            'city': normalize(details.get('city') or (city.title if city else '')),
            'country': country_key(country.title if country else ''),
        })
    return result


def match_hotel(hotel, records, allow_profile):
    code = normalize(hotel['code'])
    matches = [record for record in records if code and record['code'] == code]
    if not code:
        names = {normalize(hotel['title']), normalize(hotel['latinTitle'])} - {''}
        city = normalize(hotel['city'])
        country = country_key(hotel['countryCode'] or hotel['country'])
        matches = [record for record in records if city and country and
                   city == record['city'] and country == record['country'] and names & record['names']]
    if len(matches) == 1:
        return matches[0]['id'], 'matched'
    if len(matches) > 1:
        return None, 'ambiguous'
    if allow_profile and code and hotel['title'] and hotel['city'] and hotel['country']:
        return 'avina-' + hotel['id'], 'published'
    return None, 'profile_incomplete' if allow_profile else 'profile_permission_required'


def current_period(period, at):
    if period.get('monthly'):
        # A recurring calendar month is reusable with a future arrival date.
        return True
    outbound = period.get('outbound') or {}
    returning = period.get('returning') or {}
    return departure_is_current(outbound.get('departureAt'), at, period['start']) and (
        not returning or departure_is_current(returning.get('departureAt'), at, period['end'])
    )


def scheduled_variants(period):
    options = period.get('options') or []
    if not any('_schedule' in option for option in options):
        yield period
        return
    variants = {}
    for option in options:
        schedule = option.get('_schedule')
        identity = key(period['id'], schedule) if schedule else period['id']
        variant = variants.setdefault(identity, {**period, **(schedule or {}), 'id': identity, 'options': []})
        variant['options'].append({name: value for name, value in option.items() if name != '_schedule'})
    yield from variants.values()


def active_tours(tours, at):
    for tour in tours:
        periods = [variant for period in tour['periods'] for variant in scheduled_variants(period)
                   if current_period(variant, at)]
        if periods:
            result = {**tour, 'periods': periods}
            if tour.get('kind') == 'floating-tour':
                hotel_ids = {stay['hotelId'] for period in periods for option in period['options'] for stay in option['stays']}
                result['hotels'] = [hotel for hotel in tour['hotels'] if hotel['id'] in hotel_ids]
            yield result


def photo_path(url):
    return '/api/v1/erp/tour-images/' + key(url)

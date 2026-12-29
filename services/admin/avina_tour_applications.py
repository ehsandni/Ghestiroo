"""Owner-bound checkout and Avina contracts for published dated tours."""

import hashlib
import hmac
import json
import os
import re
from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID, uuid4

import httpx

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import JSON, DateTime, ForeignKey, LargeBinary, String, UniqueConstraint, Uuid, select
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Mapped, mapped_column

from .avina_catalog import decimal_text
from .avina_expiry import TEHRAN, timestamp
from .avina_orders import Avina, Buyer, KEY, apply_coupon, buyer_profile, check_passengers, fingerprint, open_order, parse, person_payload, seal_order
from .db import Base, SessionLocal
from .flight_intake import calendar, validate_flight_passengers
from .security import bridge_customer


def require_enabled():
    if os.getenv('AVINA_TOUR_APPLICATIONS_ENABLED') != 'true':
        raise HTTPException(503, 'ثبت آنلاین درخواست تور آوینا در دسترس نیست.')


def private_response(response: Response):
    response.headers['Cache-Control'] = 'private, no-store'


router = APIRouter(prefix='/internal/avina/tour-applications', dependencies=[Depends(require_enabled), Depends(private_response)])
PUBLICATION = r'^[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}$'
MAX_TRAVELERS = 30
MAX_ROOMS = 20
PRICE_CURRENCIES = {'IRR', 'USD', 'EUR', 'TRY'}
TRAVELER_FIELDS = {'first_name', 'last_name', 'gender', 'nationality', 'birth_date', 'document_type',
                   'document_number', 'latin_first_name', 'latin_last_name', 'expiry'}


class TourApplication(Base):
    __tablename__ = 'avina_tour_applications'
    __table_args__ = (UniqueConstraint('buyer_id', 'request_key'),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    buyer_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey('users.id'), index=True)
    request_key: Mapped[str] = mapped_column(String(36))
    fingerprint: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    summary: Mapped[dict] = mapped_column(JSON)
    prepared: Mapped[bytes] = mapped_column(LargeBinary)


class TourBuyer(Buyer):
    phone: str = Field(pattern=r'^\+?[0-9]{10,15}$')
    address: str = Field(min_length=10, max_length=500)
    postalCode: str = Field(pattern=r'^[0-9]{10}$')


class RoomAssignment(BaseModel):
    model_config = ConfigDict(strict=True, extra='forbid')
    roomId: str = Field(pattern=r'^[a-f0-9]{64}$')
    passengerIndexes: list[int] = Field(min_length=1, max_length=MAX_TRAVELERS)


class Selection(BaseModel):
    couponCode: str | None = Field(default=None, pattern=r'^[A-Z0-9_-]{4,32}$')
    model_config = ConfigDict(strict=True, extra='forbid')
    publicationId: str = Field(pattern=PUBLICATION)
    buyer: TourBuyer
    passengers: list[dict[str, str]] = Field(min_length=1, max_length=MAX_TRAVELERS)
    rooms: list[RoomAssignment] = Field(min_length=1, max_length=MAX_ROOMS)


class Confirmation(Selection):
    key: str = Field(pattern='^' + KEY.pattern + '$')
    quoteToken: str = Field(pattern=r'^[a-f0-9]{64}$')


def unavailable():
    return HTTPException(409, 'این نوبت یا اتاق دیگر برای خرید آنلاین در دسترس نیست.')


def room_choice(room, starts, ends):
    try:
        required = ('publicationId', 'hotelId', 'hotelName', 'roomTypeName', 'roomCode')
        if not all(isinstance(room[key], str) and 0 < len(room[key]) <= 2000 for key in required):
            return None
        code = json.loads(room['roomCode'])
        stays = room.get('stays') or [room]
        if room['checkIn'] != starts or stays[-1]['checkOut'] != ends:
            return None
        if isinstance(code, dict) and code.get('combined') == 1:
            code = json.loads(code['identity'])
        version, type_id, adults, bands, board = code
        if (version != 2 or not isinstance(type_id, str) or not type_id or type(adults) is not int
                or not 1 <= adults <= 20 or not isinstance(board, str) or not isinstance(bands, list)
                or adults + len(bands) > MAX_TRAVELERS):
            return None
        if any(not isinstance(band, list) or len(band) != 2 or any(type(age) is not int for age in band)
               or not 0 <= band[0] < band[1] <= 15 for band in bands):
            return None
        prices = []
        for price in room['prices']:
            amount, currency = decimal_text(price.get('amount')), price.get('currencyCode')
            if amount is None or currency not in PRICE_CURRENCIES:
                return None
            prices.append({'currency': currency, 'amount': amount})
        if not prices or not any(Decimal(price['amount']) > 0 for price in prices):
            return None
    except (KeyError, TypeError, ValueError, AttributeError):
        return None
    identity = json.dumps([room['publicationId'], room['roomCode']], separators=(',', ':')).encode()
    return {'id': hashlib.sha256(identity).hexdigest(), 'hotel': room['hotelName'], 'room': room['roomTypeName'],
            'adults': adults, 'childAges': bands, 'board': board, 'prices': prices,
            'hotelId': room['hotelId'], 'pricePublicationId': room['publicationId'], 'roomCode': room['roomCode']}


def published_selection(publication_id):
    with Avina() as erp:
        rows = erp.call('GET', 'catalog')
    at = datetime.now(timezone.utc)
    if not isinstance(rows, list):
        raise HTTPException(502, 'پاسخ کاتالوگ آوینا معتبر نبود.')
    matching = [item for item in rows if isinstance(item, dict) and item.get('id') == publication_id]
    if len(matching) != 1:
        raise unavailable()
    item = matching[0]
    tour = item.get('tour') or {}
    if not isinstance(tour, dict):
        raise HTTPException(502, 'اطلاعات نوبت آوینا کامل نیست.')
    if (item.get('kind') != 'tour' or item.get('enabled') is not True or item.get('salesStopped')
            or item.get('previewOnly') or tour.get('isActive') is False or tour.get('isDeleted') is True):
        raise unavailable()
    try:
        first, last = tour['outbound'], tour.get('returning')
        start = timestamp(first['departureAt'])
        arrival = timestamp(first['arrivalAt'])
        if (start <= at or arrival <= start or type(first['international']) is not bool
                or first.get('status', 'ACTIVE') != 'ACTIVE'):
            raise unavailable()
        if last:
            back = timestamp(last['departureAt'])
            if (back <= at or back < arrival or timestamp(last['arrivalAt']) <= back
                    or last.get('status', 'ACTIVE') != 'ACTIVE'
                    or last['originId'] != first['destinationId'] or last['destinationId'] != first['originId']):
                raise unavailable()
        starts, ends = tour['startsOn'], tour['endsOn']
        if calendar(ends, 'تاریخ پایان تور') <= calendar(starts, 'تاریخ شروع تور'):
            raise unavailable()
        local_departure = start.astimezone(TEHRAN).date()
        last_arrival = timestamp((last or first)['arrivalAt']).astimezone(TEHRAN).date()
        capacity = tour['remainingCapacity']
        if type(capacity) is not int or capacity <= 0 or not all(isinstance(row, dict) for row in item['rooms']):
            raise unavailable()
        versions = (item.get('version'), tour.get('version'))
        if not all(type(version) is int and version > 0 for version in versions):
            raise unavailable()
        choices = [choice for room in item['rooms'] if (choice := room_choice(room, starts, ends)) is not None]
        if not choices or len({room['id'] for room in choices}) != len(choices):
            raise unavailable()
        package = tour['package']
        if package.get('publicationStatus') == 'DRAFT':
            raise unavailable()
        title = (item.get('presentation') or {}).get('title') or tour.get('name') or package.get('name')
        if not isinstance(title, str) or not title.strip():
            raise unavailable()
        context = {'publicationId': publication_id, 'title': title,
                   'origin': first['originName'], 'destination': first['destinationName'],
                   'startsOn': starts, 'endsOn': ends, 'international': first['international'],
                   'departureAt': first['departureAt'], 'returnAt': last['departureAt'] if last else None}
    except (KeyError, TypeError, ValueError, AttributeError) as error:
        raise HTTPException(502, 'اطلاعات نوبت آوینا کامل نیست.') from error
    return context, choices, versions, capacity, local_departure, last_arrival


def public_room(room):
    return {key: room[key] for key in ('id', 'hotel', 'room', 'adults', 'childAges', 'board', 'prices')}


def age_on(born, day):
    return day.year - born.year - ((day.month, day.day) < (born.month, born.day))


def passenger_snapshot(rows, departure, arrival, today, international):
    if any(set(row) - TRAVELER_FIELDS for row in rows):
        raise HTTPException(422, 'فیلد اطلاعات مسافر معتبر نیست.')
    ages = [age_on(calendar(row.get('birth_date'), 'تاریخ تولد مسافر'), departure) for row in rows]
    grouped = sorted(range(len(rows)), key=lambda i: 0 if ages[i] >= 12 else 1 if ages[i] >= 2 else 2)
    counts = {'adults': sum(age >= 12 for age in ages), 'children': sum(2 <= age < 12 for age in ages),
              'infants': sum(age < 2 for age in ages)}
    if counts['adults'] < 1 or counts['adults'] < counts['infants']:
        raise HTTPException(422, 'برای ثبت تور حضور بزرگسال و حداکثر یک نوزاد به ازای هر بزرگسال لازم است.')
    validated = validate_flight_passengers([rows[i] for i in grouped], counts, departure, arrival, today, international)
    ordered = dict(zip(grouped, validated, strict=True))
    return [ordered[i] for i in range(len(rows))], len(rows) - counts['infants']


def quote_selection(selection, buyer_id):
    context, rooms, versions, capacity, departure, arrival = published_selection(selection.publicationId)
    at = datetime.now(timezone.utc)
    people, seats = passenger_snapshot(selection.passengers, departure, arrival, at.astimezone(TEHRAN).date(), context['international'])
    for person in people:
        if person['document_type'] == 'passport':
            person.update(latin_first_name=person['latin_first_name'].upper(), latin_last_name=person['latin_last_name'].upper())
    if seats > capacity:
        raise unavailable()
    indexes = [index for assignment in selection.rooms for index in assignment.passengerIndexes]
    if sorted(indexes) != list(range(len(people))):
        raise HTTPException(422, 'هر مسافر باید دقیقاً در یک اتاق وارد شود.')
    check_in = calendar(context['startsOn'], 'تاریخ ورود به هتل')
    by_id = {room['id']: room for room in rooms}
    matched, totals = [], {}
    for assignment in selection.rooms:
        room = by_id.get(assignment.roomId)
        if not room:
            raise unavailable()
        age_pool = sorted(age_on(calendar(people[i]['birth_date'], 'تاریخ تولد'), check_in) for i in assignment.passengerIndexes)
        for minimum, maximum in sorted(room['childAges'], key=lambda band: band[1]):
            child = next((age for age in age_pool if minimum <= age < maximum), None)
            if child is None:
                raise HTTPException(422, 'سن کودکان با شرایط اتاق انتخابی هم‌خوانی ندارد.')
            age_pool.remove(child)
        if len(age_pool) != room['adults'] or any(age < 12 for age in age_pool):
            raise HTTPException(422, 'ترکیب مسافران با ظرفیت اتاق هم‌خوانی ندارد.')
        matched.append({**room, 'passengerIndexes': assignment.passengerIndexes})
        for price in room['prices']:
            currency = price['currency']
            totals[currency] = totals.get(currency, Decimal(0)) + Decimal(price['amount'])
    if len({room['hotelId'] for room in matched}) != 1:
        raise HTTPException(422, 'اتاق‌های یک درخواست باید در یک هتل باشند.')
    public = {**context, 'roomCount': len(matched), 'passengerCount': len(people),
              'rooms': [public_room(room) for room in matched],
              'totals': [{'currency': currency, 'amount': format(amount, 'f')} for currency, amount in sorted(totals.items())]}
    prepared = {'quote': public, 'catalogVersions': versions, 'buyer': selection.buyer.model_dump(),
                'passengers': people, 'rooms': matched}
    if selection.couponCode:
        with Avina() as erp:
            prepared['salesCoupon'] = apply_coupon(erp, buyer_id, selection.couponCode, public, 'TOUR')
    return public, prepared, fingerprint(['tour-review', buyer_id, prepared])


def public_application(row):
    state = 'expired' if timestamp(row.summary['departureAt']) <= datetime.now(timezone.utc) else 'awaiting_avina'
    created = row.created_at if row.created_at.tzinfo else row.created_at.replace(tzinfo=timezone.utc)
    return {'id': row.id, 'status': state, 'paymentAvailable': False,
            'contractNumber': row.summary.get('contractNumber'),
            'createdAt': created.isoformat(), 'quote': row.summary}


def application_identity(customer, key):
    binding = f'ghestiroo-tour/{customer}/{key}'
    return binding, f"GH-TOUR-{hashlib.sha256(binding.encode()).hexdigest()[:40]}"


def register_contract(erp, external, account_id, prepared):
    buyer = prepared['buyer']
    full_name = f"{buyer['firstName']} {buyer['lastName']}"
    payer = buyer_profile(erp, account_id, buyer)
    travelers = []
    for source in prepared['passengers']:
        identity = person_payload(source)
        person = erp.call('POST', 'people', identity)
        if not isinstance(person, dict) or not person.get('id'):
            raise HTTPException(502, 'شناسهٔ مسافر در آوینا دریافت نشد.')
        travelers.append({'customerId': person['id'], 'birthDate': source['birth_date'],
                          'displayNameSnapshot': person.get('displayName') or identity['displayName']})
    if not isinstance(payer, dict) or not payer.get('id'):
        raise HTTPException(502, 'شناسهٔ خریدار در آوینا دریافت نشد.')
    if len({traveler['customerId'] for traveler in travelers}) != len(travelers):
        raise HTTPException(422, 'مسافر تکراری مجاز نیست.')
    return erp.call('POST', f'dated-tour-orders/{external}', {
        **({'salesCoupon': prepared['salesCoupon']} if 'salesCoupon' in prepared else {}),
        'publicationId': prepared['quote']['publicationId'],
        'customerId': payer['id'],
        'buyerContact': {**{key: buyer[key] for key in ('address', 'phone', 'postalCode')}, 'name': full_name},
        'passengers': travelers,
        'rooms': [
            {'publicationId': room['pricePublicationId'], 'roomCode': room['roomCode'],
             'passengerIndexes': room['passengerIndexes']}
            for room in prepared['rooms']
        ],
        'expectedTotals': [
            {'currencyCode': line['currency'], 'amount': line['amount']}
            for line in prepared['quote']['totals']
        ],
    })


@router.get('/catalog/{publication_id}')
def catalog(publication_id: str, request: Request):
    bridge_customer(request)
    if not re.fullmatch(PUBLICATION, publication_id):
        raise HTTPException(404, 'نوبت تور پیدا نشد.')
    context, choices, _, capacity, _, _ = published_selection(publication_id)
    return {**context, 'capacity': capacity, 'rooms': [public_room(room) for room in choices]}


async def selection_body(request: Request):
    return await parse(request, Selection)


async def confirmation_body(request: Request):
    return await parse(request, Confirmation)


@router.post('/review')
def review(request: Request, selection: Selection = Depends(selection_body)):
    result, _, token = quote_selection(selection, bridge_customer(request))
    return {**result, 'quoteToken': token}


@router.post('/confirm')
def confirm(request: Request, selection: Confirmation = Depends(confirmation_body)):
    customer = bridge_customer(request)
    identity = fingerprint(['tour-application', customer, selection.model_dump(exclude={'key', 'quoteToken'} if selection.couponCode else {'key', 'quoteToken','couponCode'})])
    query = select(TourApplication).where(TourApplication.buyer_id == customer, TourApplication.request_key == selection.key)

    def receipt(row):
        if row.fingerprint != identity:
            raise HTTPException(409, 'این شناسه به درخواست دیگری تعلق دارد.')
        return public_application(row)

    binding, external = application_identity(customer, selection.key)
    with SessionLocal() as db:
        row = db.scalar(query)
    if row is None:
        current, prepared, token = quote_selection(selection, customer)
        if not hmac.compare_digest(token, selection.quoteToken):
            raise HTTPException(409, 'مشخصات یا نرخ تور تغییر کرده است. اطلاعات جدید را دوباره بررسی کنید.')
        with Avina() as erp:
            check_passengers(erp, prepared['passengers'], require_available=True)
        if timestamp(current['departureAt']) <= datetime.now(timezone.utc):
            raise unavailable()
        seal = seal_order(prepared, binding)
        with SessionLocal.begin() as db:
            insert = sqlite_insert if db.get_bind().dialect.name == 'sqlite' else postgres_insert
            statement = insert(TourApplication).values(id=uuid4().hex, buyer_id=customer, request_key=selection.key,
                fingerprint=identity, created_at=datetime.now(timezone.utc), summary=current, prepared=seal)
            db.execute(statement.on_conflict_do_nothing(index_elements=[TourApplication.buyer_id, TourApplication.request_key]))
        with SessionLocal() as db:
            row = db.scalar(query)
    result = receipt(row)
    if result['contractNumber']:
        return result
    with Avina() as erp:
        order = erp.call('GET', f'orders/{external}', missing_ok=True)
        if order is None:
            if (result['status'] == 'expired'
                    or datetime.now(timezone.utc).timestamp() - timestamp(result['createdAt']).timestamp() > 15 * 60):
                raise HTTPException(409, 'مهلت این پیش‌فاکتور تمام شده است.')
            order = register_contract(erp, external, customer, open_order(row.prepared, binding))
    if (not isinstance(order, dict) or order.get('externalId') != external or not order.get('contractId')
            or not isinstance(order.get('contractNumber'), (int, str))):
        raise HTTPException(502, 'پاسخ قرارداد آوینا معتبر نبود.')
    with SessionLocal.begin() as db:
        row = db.scalar(query.with_for_update())
        receipt(row)
        row.summary = {**row.summary, 'contractNumber': str(order['contractNumber'])}
        return receipt(row)


@router.get('')
def recent(request: Request):
    customer = bridge_customer(request)
    with SessionLocal() as db:
        rows = db.scalars(select(TourApplication).where(TourApplication.buyer_id == customer)
                          .order_by(TourApplication.created_at.desc()).limit(30))
        return [public_application(row) for row in rows]


@router.get('/{application_id}')
def status(application_id: str, request: Request):
    customer = bridge_customer(request)
    if not re.fullmatch(r'[a-f0-9]{32}', application_id):
        raise HTTPException(404, 'درخواست تور پیدا نشد.')
    with SessionLocal() as db:
        row = db.scalar(select(TourApplication).where(TourApplication.id == application_id, TourApplication.buyer_id == customer))
        if not row:
            raise HTTPException(404, 'درخواست تور پیدا نشد.')
        return public_application(row)


def insurance_external(application_id: str, request: Request):
    customer = bridge_customer(request)
    if not re.fullmatch(r'[a-f0-9]{32}', application_id):
        raise HTTPException(404)
    with SessionLocal() as db:
        row = db.scalar(select(TourApplication).where(
            TourApplication.id == application_id, TourApplication.buyer_id == customer,
        ))
        if not row or not row.summary.get('contractNumber'):
            raise HTTPException(404)
        _, external = application_identity(customer, row.request_key)
        return external


@router.get('/{application_id}/insurance')
def insurance_status(application_id: str, request: Request):
    external = insurance_external(application_id, request)
    with Avina() as erp:
        return erp.call('GET', f'orders/{external}/tour-insurance', missing_ok=True)


@router.get('/{application_id}/insurance/{policy_id}')
def insurance_pdf(application_id: str, policy_id: UUID, request: Request):
    external = insurance_external(application_id, request)
    with Avina() as erp:
        try:
            result = erp.http.get(f'sales/site-commerce/v1/ghestiroo/orders/{external}/tour-insurance/{policy_id}')
        except httpx.HTTPError as error:
            raise HTTPException(503) from error
        if result.status_code in (403, 404):
            raise HTTPException(404)
        if (not result.is_success or result.headers.get('Content-Type', '').split(';')[0] != 'application/pdf'
                or not result.content.startswith(b'%PDF-') or len(result.content) > 20 * 1024 * 1024):
            raise HTTPException(502)
        return Response(result.content, media_type='application/pdf', headers={
            'Cache-Control': 'private, no-store',
            'Content-Disposition': 'attachment; filename="tour-insurance.pdf"',
            'X-Content-Type-Options': 'nosniff',
        })

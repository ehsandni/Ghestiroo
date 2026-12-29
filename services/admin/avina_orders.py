"""Review a live quote and create or recover an Avina draft for the signed-in buyer."""

import hashlib
import hmac
import json
import os
import re
from datetime import datetime, timezone
from decimal import Decimal
from urllib.parse import urlsplit

import httpx
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import JSON, DateTime, ForeignKey, LargeBinary, String, Uuid, select
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Mapped, mapped_column

from .avina_catalog import SITE, Snapshot, decimal_text
from .avina_expiry import TEHRAN, departure_is_current, flight_is_current, timestamp
from .db import Base, SessionLocal
from .flight_intake import validate_flight_passengers
from .security import bridge_customer

router = APIRouter(prefix='/internal/avina/orders')
CATEGORIES = {'adult': 'ADT', 'child': 'CHD', 'infant': 'INF'}
KEY = re.compile(r'[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}')


class Draft(Base):
    __tablename__ = 'avina_flight_drafts'

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    buyer_id: Mapped[str] = mapped_column(Uuid(as_uuid=False), ForeignKey('users.id'), index=True)
    fingerprint: Mapped[str] = mapped_column(String(64))
    route: Mapped[str] = mapped_column(String(320))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    prepared: Mapped[bytes | None] = mapped_column(LargeBinary)
    result: Mapped[dict | None] = mapped_column(JSON(none_as_null=True))


class Counts(BaseModel):
    model_config = ConfigDict(strict=True, extra='forbid')
    adults: int = Field(ge=1, le=9)
    children: int = Field(ge=0, le=8)
    infants: int = Field(ge=0, le=9)


class Selection(BaseModel):
    couponCode: str | None = Field(default=None, pattern=r'^[A-Z0-9_-]{4,32}$')
    model_config = ConfigDict(strict=True, extra='forbid')
    offerId: str = Field(pattern=r'^avina-[a-f0-9]{32}$')
    counts: Counts
    passengers: list[dict[str, str]] = Field(min_length=1, max_length=18)


class Buyer(BaseModel):
    model_config = ConfigDict(strict=True, extra='forbid')
    firstName: str = Field(min_length=1, max_length=100)
    lastName: str = Field(min_length=1, max_length=100)
    birthDate: str = Field(pattern=r'^\d{4}-\d{2}-\d{2}$')
    nationalId: str = Field(pattern=r'^\d{10}$')


class Confirmation(Selection):
    key: str = Field(pattern='^' + KEY.pattern + '$')
    quoteToken: str = Field(pattern=r'^[a-f0-9]{64}$')
    buyer: Buyer


class Avina:
    def __enter__(self):
        origin = os.getenv('GHESTIROO_AVINA_API_URL', '').rstrip('/')
        username = os.getenv('GHESTIROO_AVINA_USERNAME', '')
        password = os.getenv('GHESTIROO_AVINA_PASSWORD', '')
        url = urlsplit(origin)
        if not username or not password or url.scheme != 'https' or not url.hostname or url.username or url.password or url.query or url.fragment:
            raise HTTPException(503, 'اتصال ثبت سفارش آوینا تنظیم نشده است.')
        self.http = httpx.Client(base_url=origin + '/', timeout=12, follow_redirects=False,
            headers={'accept': 'application/json', 'x-nora-site-commerce': '1'})
        try:
            self.login(username, password)
            return self
        except BaseException:
            self.http.close()
            raise

    def __exit__(self, *_):
        self.http.close()

    def login(self, username, password):
        try:
            response = self.http.post('iam/auth/login', json={'username': username, 'password': password})
        except httpx.HTTPError as error:
            raise HTTPException(503, 'ارتباط با آوینا برقرار نشد.') from error
        if not response.is_success or not self.http.cookies.get('nora_access'):
            raise HTTPException(503, 'احراز هویت اتصال آوینا انجام نشد.')

    def call(self, method, path, payload=None, *, missing_ok=False, support=False):
        prefix = (
            "customer-affairs/sites/ghestiroo/tickets"
            if support
            else f"sales/site-commerce/v1/{SITE}"
        )
        token = self.http.cookies.get("nora_access") if support else None
        headers = {"Authorization": f"Bearer {token}"} if token else None
        try:
            response = self.http.request(
                method, f"{prefix}/{path}" if path else prefix, json=payload, headers=headers
            )
        except httpx.HTTPError as error:
            raise HTTPException(503, 'پاسخ آوینا کامل نشد. همین سفارش را دوباره پیگیری کن.') from error
        if missing_ok and response.status_code == 404:
            return None
        if path == "coupons/preview" and response.status_code in {400, 409, 422}:
            try:
                reason = response.json()["error"]["message"]
            except (ValueError, KeyError, TypeError):
                reason = None
            if isinstance(reason, str) and len(reason) < 160 and any(word in reason for word in ("تخفیف", "این کد", "سهمیه")):
                raise HTTPException(409, reason)
            raise HTTPException(409, "این کد برای خرید انتخاب‌شده معتبر نیست.")
        if path == 'flight-quote' and response.status_code == 409:
            try:
                reason = response.json()['error']['message']
            except (ValueError, KeyError, TypeError):
                reason = None
            if reason in ('ظرفیت بلیت کافی نیست.', 'ظرفیت نرخ پلکانی کافی نیست.'):
                raise HTTPException(409, 'ظرفیت پرواز برای این تعداد مسافر کافی نیست. تعداد مسافران را کاهش دهید یا پرواز دیگری انتخاب کنید.')
        if response.status_code in {400, 403, 404, 409, 410, 422}:
            raise HTTPException(409, 'آوینا انتخاب یا نرخ را نپذیرفت. موجودی و اطلاعات مسافران را دوباره بررسی کن.')
        if not response.is_success:
            raise HTTPException(503, 'سرویس سفارش آوینا در دسترس نیست.')
        try:
            return response.json()['data']
        except (ValueError, TypeError, KeyError) as error:
            raise HTTPException(502, 'پاسخ سفارش آوینا معتبر نبود.') from error


def order_secret():
    secret = os.getenv('GHESTIROO_AVINA_ORDER_KEY', '')
    if len(secret) < 32:
        raise HTTPException(503, 'اتصال ثبت سفارش آوینا تنظیم نشده است.')
    return secret.encode()


def fingerprint(value):
    encoded = json.dumps(value, sort_keys=True, separators=(',', ':')).encode()
    return hmac.digest(order_secret(), b'avina-order-fingerprint-v1\x00' + encoded, 'sha256').hex()


def order_cipher():
    return AESGCM(hmac.digest(order_secret(), b'avina-order-encryption-v1', 'sha256'))


def seal_order(payload, external):
    nonce = os.urandom(12)
    return nonce + order_cipher().encrypt(nonce, json.dumps(payload).encode(), external.encode())


def open_order(payload, external):
    try:
        return json.loads(order_cipher().decrypt(payload[:12], payload[12:], external.encode()))
    except (InvalidTag, ValueError):
        raise HTTPException(503, 'بازیابی درخواست قبلی انجام نشد.') from None


def load_selection(selection):
    with SessionLocal() as db:
        snapshot = db.get(Snapshot, SITE)
        flight = next((flight for flight in snapshot.flights if flight['id'] == selection.offerId), None) if snapshot else None
    current = datetime.now(timezone.utc)
    counts = selection.counts.model_dump()
    seats = counts['adults'] + counts['children']
    if seats > 9 or counts['infants'] > counts['adults']:
        raise HTTPException(422, 'ترکیب مسافران معتبر نیست.')
    if not flight or not flight_is_current(flight, current):
        raise HTTPException(409, 'این پرواز یا ظرفیت انتخابی دیگر در دسترس نیست.')
    departure = timestamp(flight['outbound']['departure']).astimezone(TEHRAN).date()
    arrival = timestamp((flight['inbound'] or flight['outbound'])['arrival']).astimezone(TEHRAN).date()
    passengers = validate_flight_passengers(selection.passengers, counts, departure, arrival,
        current.astimezone(TEHRAN).date(), flight['international'])
    return flight, passengers


def quote(erp, flight, passengers):
    categories = [CATEGORIES[p['passenger_type']] for p in passengers]
    values = erp.call('POST', 'flight-quote', {
        'productIds': flight['productIds'],
        'passengerCounts': {'adults': categories.count('ADT'), 'children': categories.count('CHD'),
                            'infants': categories.count('INF')},
    })
    try:
        if not isinstance(values, list) or len(values) != len(flight['productIds']):
            raise ValueError()
        totals, grouped = {}, {}
        for index, row in enumerate(values):
            amount, currency = decimal_text(row['amount']), row['currencyCode']
            if amount is None or not re.fullmatch(r'[A-Z]{3}', currency):
                raise ValueError()
            row['amount'] = amount
            totals[currency] = totals.get(currency, Decimal(0)) + Decimal(amount)
            breakdown = row.get('pricingBreakdown')
            if index and len(values) == 2 and values[0]['pricingBreakdown']['coverage'] == 'round_trip' and not breakdown:
                continue
            fares = breakdown['passengers']
            if [fare['category'] for fare in fares] != categories or breakdown['currencyCode'] != currency:
                raise ValueError()
            if breakdown['coverage'] != ('round_trip' if len(values) == 2 else 'one_way'):
                raise ValueError()
            breakdown_total = Decimal(0)
            for fare in fares:
                amount = decimal_text(fare['amount'])
                if amount is None:
                    raise ValueError()
                breakdown_total += Decimal(amount)
                key = (fare['category'], currency)
                grouped[key] = grouped.get(key, Decimal(0)) + Decimal(amount)
            if breakdown_total != Decimal(decimal_text(breakdown['totalAmount']) or '-1'):
                raise ValueError()
        if any(total != sum(amount for (_, code), amount in grouped.items() if code == currency) for currency, total in totals.items()):
            raise ValueError()
    except (TypeError, ValueError, KeyError, AttributeError) as error:
        raise HTTPException(502, 'تفکیک نرخ مسافران با جمع سفارش آوینا مطابقت ندارد.') from error
    return values, {
        'totals': [{'currency': currency, 'amount': format(amount, 'f')} for currency, amount in sorted(totals.items())],
        'passengerFares': [{'category': category, 'currency': currency, 'amount': format(amount, 'f')}
                           for (category, currency), amount in grouped.items()],
    }


def person_payload(person):
    identity = {'nationalId': person['document_number']} if person['document_type'] == 'national_id' else {
        'passportNumber': person['document_number'], 'passportExpiryDate': person['expiry'],
        'passportFirstName': person['latin_first_name'], 'passportLastName': person['latin_last_name'],
    }
    return {
        'kind': 'person', 'roles': ['passenger'], 'firstName': person['first_name'], 'lastName': person['last_name'],
        'displayName': f"{person['first_name']} {person['last_name']}"[:200],
        'birthDate': person['birth_date'], 'gender': 'M' if person['gender'] == 'male' else 'F', **identity,
    }


def check_passengers(erp, passengers, *, require_available=False):
    result = erp.call(
        'POST', 'people/check',
        {'passengers': [person_payload(person) for person in passengers]},
        missing_ok=True,
    )
    if result is None:  # Support older flight integrations during rollout.
        if require_available:
            raise HTTPException(503, 'بررسی هویت مسافران در آوینا در دسترس نیست.')
        return
    if not isinstance(result, list) or len(result) != len(passengers) or any(
        not isinstance(item, dict) or type(item.get('index')) is not int
        or item['index'] != index or type(item.get('valid')) is not bool
        for index, item in enumerate(result)
    ):
        raise HTTPException(502, 'پاسخ بررسی هویت مسافران از آوینا معتبر نبود.')
    for index, item in enumerate(result):
        if not item['valid']:
            raise HTTPException(422, f'اطلاعات هویتی مسافر {index + 1} را بررسی کنید.')


def buyer_profile(erp, account_id, buyer):
    return erp.call('PUT', f'buyer-profile/{account_id}', {
        'kind': 'person', 'firstName': buyer['firstName'], 'lastName': buyer['lastName'],
        'displayName': f"{buyer['firstName']} {buyer['lastName']}"[:200], 'roles': ['customer'],
    })


def prepare(erp, account_id, buyer, flight, passengers, prices, totals):
    legs = [flight['outbound']] + ([flight['inbound']] if flight['inbound'] else [])
    keys = ['flight-outbound', 'flight-return'][:len(legs)]
    payer = buyer_profile(erp, account_id, buyer)
    people = [erp.call('POST', 'people', person_payload(person)) for person in passengers]
    services, tickets = [], []
    for index, (leg, key, price) in enumerate(zip(legs, keys, prices, strict=True)):
        direction = 'RETURN' if index else 'OUTBOUND'
        amount, currency = price['amount'], price['currencyCode']
        services.append({
            'kind': 'FLIGHT', 'clientKey': key, 'referenceId': leg['offerId'],
            'titleSnapshot': f"{leg['carrier']} {leg['number']}".strip(),
            'metadata': {'direction': direction, 'catalogSaleQuoteVersion': 1,
                         'catalogSaleQuoteAmount': amount, 'catalogSaleQuoteCurrency': currency},
        })
        tickets.append({
            'offerId': leg['offerId'], 'direction': direction, 'serviceClientKey': key,
            'originId': leg['originId'], 'destinationId': leg['destinationId'],
            'departureAt': leg['departure'], 'arrivalAt': leg['arrival'], 'carrierNameSnapshot': leg['carrier'],
            'cabinClassCode': leg['cabin'], 'serviceNumberSnapshot': leg['number'],
            'quotedPrice': {'amount': amount, 'currencyCode': currency},
        })
    try:
        rows = [{
            'customerId': person['id'],
            'displayNameSnapshot': person.get('displayName') or f"{source['first_name']} {source['last_name']}",
            'birthDate': source['birth_date'], 'ageCategory': CATEGORIES[source['passenger_type']], 'serviceClientKeys': keys,
        } for person, source in zip(people, passengers, strict=True)]
        payer_id = payer['id']
        if not payer_id or any(not row['customerId'] for row in rows):
            raise ValueError()
    except (TypeError, ValueError, KeyError, AttributeError) as error:
        raise HTTPException(502, 'شناسهٔ مسافر یا خریدار در پاسخ آوینا معتبر نبود.') from error
    if len({row['customerId'] for row in rows}) != len(rows):
        raise HTTPException(422, 'مسافر تکراری مجاز نیست.')
    outbound = legs[0]
    return {
        'customerId': payer_id, 'originId': outbound['originId'], 'destinationId': outbound['destinationId'],
        'departureDate': timestamp(outbound['departure']).astimezone(TEHRAN).date().isoformat(),
        'tripType': 'ROUND_TRIP' if len(legs) == 2 else 'ONE_WAY',
        'services': services, 'passengers': rows, 'ticketSelections': tickets,
        'priceComponents': [{'type': 'BASE', 'title': 'نرخ آوینا', 'amount': line['amount'], 'currencyCode': line['currency']} for line in totals],
        **({'returnNotBefore': timestamp(legs[1]['departure']).astimezone(TEHRAN).date().isoformat()} if len(legs) == 2 else {}),
    }


def order_leg(leg):
    fields = ('productId', 'offerId', 'origin', 'destination', 'originAirport', 'destinationAirport',
              'carrier', 'logoHash', 'departure', 'arrival', 'number', 'cabin', 'baggage')
    return {field: leg.get(field) for field in fields}


def public_order(draft):
    return {'id': draft.id, 'route': draft.route, **(draft.result or {'status': 'pending', 'paymentStatus': 'unpaid'})}


def external_id(customer, key):
    return 'ghestiroo-flight-' + hashlib.sha256(f'{customer}:{key}'.encode()).hexdigest()


def sync_order(erp, key, customer, *, send=False):
    with SessionLocal() as db:
        draft = db.get(Draft, key)
        if not draft or draft.buyer_id != customer:
            raise HTTPException(404, 'سفارش پیدا نشد.')
        prepared = draft.prepared
    external = external_id(customer, key)
    order = erp.call('GET', f'orders/{external}', missing_ok=True)
    rejected = False
    if order is None and send and prepared:
        payload = open_order(prepared, external)
        current = datetime.now(timezone.utc)
        if not all(departure_is_current(leg.get('departureAt'), current) for leg in payload['ticketSelections']):
            raise HTTPException(409, 'زمان حرکت این پرواز گذشته است. پرواز دیگری انتخاب کنید.')
        try:
            order = erp.call('POST', f'orders/{external}', payload)
        except HTTPException as error:
            if error.status_code != 409:
                raise
            order = erp.call('GET', f'orders/{external}', missing_ok=True)
            rejected = order is None
    with SessionLocal.begin() as db:
        draft = db.get(Draft, key)
        if order is not None:
            if not isinstance(order, dict) or order.get('externalId') != external or not isinstance(order.get('contractNumber'), (int, str)) or not order.get('contractId'):
                raise HTTPException(502, 'پاسخ پیگیری آوینا معتبر نبود.')
            draft.result = {**(draft.result or {}), 'contractNumber': str(order['contractNumber']), 'status': order.get('status'),
                'paymentStatus': 'paid' if order.get('paymentStatus') == 'paid' and order.get('hasConfirmedPayment') is True and order.get('fullySettled') is True else 'unpaid'}
            draft.prepared = None
        elif rejected and (draft.result or {}).get('status', 'pending') == 'pending':
            draft.result = {**(draft.result or {}), 'status': 'rejected', 'paymentStatus': 'unpaid'}
            draft.prepared = None
        return public_order(draft)


async def parse(request, model):
    bridge_customer(request)
    try:
        return model.model_validate(await request.json())
    except (ValueError, ValidationError):
        raise HTTPException(422, 'مشخصات سفارش معتبر نیست.') from None


async def selection_body(request: Request):
    return await parse(request, Selection)


async def confirmation_body(request: Request):
    return await parse(request, Confirmation)


def apply_coupon(erp, customer, code, result, service):
    from .models import WebsiteUser
    with SessionLocal() as db:
        phone = db.scalar(select(WebsiteUser.phone).where(WebsiteUser.id == customer))
    if not phone:
        raise HTTPException(422, "برای استفاده از تخفیف شماره همراه حساب را کامل کنید.")
    totals = result['totals']
    if not totals or any(line['currency'] != 'IRR' for line in totals):
        raise HTTPException(409, "این کد فقط برای خرید ریالی قابل استفاده است.")
    gross = sum(Decimal(line['amount']) for line in totals)
    if gross != int(gross):
        raise HTTPException(409, "مبلغ ریالی معتبر نیست.")
    data = erp.call('POST', 'coupons/preview', {'code': code, 'service': service, 'phone': phone, 'gross': str(int(gross))})
    try:
        if (data['code'] != code or data['gross'] != str(int(gross)) or not 0 < int(data['discount']) < gross
                or int(data['net']) != gross - int(data['discount'])):
            raise ValueError()
    except (ValueError, KeyError, TypeError) as error:
        raise HTTPException(502, "مبلغ تخفیف تأیید نشد.") from error
    result['coupon'] = {k: data[k] for k in ('code','gross','discount','net')}
    return {'code': code, 'phone': phone, 'discount': data['discount']}


@router.post('/review')
def review(request: Request, selection: Selection = Depends(selection_body)):
    customer = bridge_customer(request)
    flight, passengers = load_selection(selection)
    with Avina() as erp:
        _, result = quote(erp, flight, passengers)
        if selection.couponCode:
            apply_coupon(erp, customer, selection.couponCode, result, 'FLIGHT')
        check_passengers(erp, passengers)
    result['quoteToken'] = fingerprint([customer, flight, passengers, result])
    return result


@router.post('/confirm')
def confirm(request: Request, selection: Confirmation = Depends(confirmation_body)):
    customer = bridge_customer(request)
    key = selection.key
    identity = fingerprint([customer, selection.offerId, selection.counts.model_dump(), selection.passengers] + ([selection.couponCode] if selection.couponCode else []))
    with SessionLocal() as db:
        previous = db.get(Draft, key)
        if previous and (previous.buyer_id != customer or previous.fingerprint != identity):
            raise HTTPException(409, 'شناسهٔ درخواست به سفارش دیگری تعلق دارد.')
    with Avina() as erp:
        if not previous:
            flight, passengers = load_selection(selection)
            prices, result = quote(erp, flight, passengers)
            coupon = apply_coupon(erp, customer, selection.couponCode, result, 'FLIGHT') if selection.couponCode else None
            if not hmac.compare_digest(selection.quoteToken, fingerprint([customer, flight, passengers, result])):
                raise HTTPException(409, 'نرخ یا مشخصات پرواز تغییر کرده است. نرخ جدید را دوباره تأیید کن.')
            check_passengers(erp, passengers)
            external = external_id(customer, key)
            prepared = prepare(erp, customer, selection.buyer.model_dump(), flight, passengers, prices, result['totals'])
            if coupon:
                prepared['salesCoupon'] = coupon
            route = f"{flight['outbound']['origin']} به {flight['outbound']['destination']}"
            with SessionLocal.begin() as db:
                insert = sqlite_insert if db.get_bind().dialect.name == 'sqlite' else postgres_insert
                record = insert(Draft).values(id=key, buyer_id=customer, fingerprint=identity, route=route,
                    result={'status': 'pending', 'paymentStatus': 'unpaid',
                            'legs': [order_leg(leg) for leg in (flight['outbound'], flight['inbound']) if leg]},
                    created_at=datetime.now(timezone.utc), prepared=seal_order(prepared, external))
                db.execute(record.on_conflict_do_nothing(index_elements=[Draft.id]))
                previous = db.get(Draft, key)
                if previous.buyer_id != customer or previous.fingerprint != identity:
                    raise HTTPException(409, 'شناسهٔ درخواست به سفارش دیگری تعلق دارد.')
        return sync_order(erp, key, customer, send=True)


@router.get('')
def recent(request: Request):
    customer = bridge_customer(request)
    with SessionLocal() as db:
        rows = db.scalars(select(Draft).where(Draft.buyer_id == customer).order_by(Draft.created_at.desc(), Draft.id.desc()))
        return [public_order(row) for row in rows]


@router.get('/{key}')
def status(key: str, request: Request):
    return owned_order(key, request, send=False)


@router.post('/{key}/resume')
def resume(key: str, request: Request):
    return owned_order(key, request, send=True)


def owned_order(key, request, *, send):
    customer = bridge_customer(request)
    if not KEY.fullmatch(key):
        raise HTTPException(404, 'سفارش پیدا نشد.')
    with SessionLocal() as db:
        row = db.get(Draft, key)
        if not row or row.buyer_id != customer:
            raise HTTPException(404, 'سفارش پیدا نشد.')
    with Avina() as erp:
        return sync_order(erp, key, customer, send=send)

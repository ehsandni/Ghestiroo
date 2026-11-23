"""Receive the Avina v1 site snapshot and expose only its public projection."""

import base64
import hashlib
import hmac
import json
import os
import re
import time
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from typing import Any, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import BigInteger, DateTime, JSON, String
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Mapped, Session, mapped_column

from .db import Base, session
from .avina_tours import active_tours, match_hotel, photo_path, project_tours, published_hotels

SITE = 'ghestiroo'
MAX_BODY = 4 * 1024 * 1024
TEHRAN = ZoneInfo('Asia/Tehran')
LOGO_URL = re.compile(r'https://ghestiroo\.ir/api/v1/erp/airline-logos/([0-9a-f]{64})')
HASH = re.compile(r'[0-9a-f]{64}')
router = APIRouter(prefix='/internal/avina')


class Snapshot(Base):
    __tablename__ = 'avina_catalog_snapshots'

    site: Mapped[str] = mapped_column(String(40), primary_key=True)
    revision: Mapped[int] = mapped_column(BigInteger)
    digest: Mapped[str] = mapped_column(String(64))
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    flights: Mapped[list] = mapped_column(JSON)
    logos: Mapped[dict] = mapped_column(JSON)
    tours: Mapped[list] = mapped_column(JSON, default=list)


class Catalog(BaseModel):
    model_config = ConfigDict(strict=True)

    site: Literal['ghestiroo']
    version: Literal[1]
    revision: int = Field(gt=0, le=2**53 - 1)
    data: list[dict[str, Any]]
    airlineLogos: list[dict[str, Any]] = Field(default_factory=list)


def signed(body: bytes, stamp: str, signature: str, secret: str) -> bool:
    if not re.fullmatch(r'[0-9]{10}', stamp) or not HASH.fullmatch(signature):
        return False
    if abs(int(time.time()) - int(stamp)) > 300:
        return False
    expected = hmac.digest(secret.encode(), stamp.encode() + b'.' + body, 'sha256').hex()
    return hmac.compare_digest(expected, signature)


def logos_from(catalog: Catalog) -> dict[str, str]:
    logos = {}
    for asset in catalog.airlineLogos[:32]:
        digest, encoded = asset.get('sha256'), asset.get('dataBase64')
        if asset.get('mimeType') != 'image/png' or not isinstance(digest, str) or not HASH.fullmatch(digest):
            continue
        if not isinstance(encoded, str) or len(encoded) > 349528:
            continue
        try:
            data = base64.b64decode(encoded, validate=True)
        except ValueError:
            continue
        if len(data) <= 256 * 1024 and data.startswith(b'\x89PNG\r\n\x1a\n') and hashlib.sha256(data).hexdigest() == digest:
            logos[digest] = encoded
    return logos


def timestamp(value: str) -> datetime:
    result = datetime.fromisoformat(value)
    if result.utcoffset() is None:
        raise ValueError('Timestamp must include an offset')
    return result


def airport(value: object) -> dict:
    if not isinstance(value, dict):
        return {}
    code = value.get('iataCode')
    return {
        'name': value.get('name') if isinstance(value.get('name'), str) else '',
        'code': code.upper() if isinstance(code, str) and re.fullmatch(r'[a-zA-Z]{3}', code) else '',
    }


def decimal_text(value: object) -> str | None:
    if not isinstance(value, str) or not re.fullmatch(r'\d{1,18}(?:\.\d{1,6})?', value):
        return None
    return format(Decimal(value), 'f')


def leg_from(product_id: str, flight: dict, logos: dict[str, str]) -> dict:
    for field in ('id', 'originId', 'destinationId', 'originName', 'destinationName', 'carrierName'):
        if not isinstance(flight[field], str) or not flight[field].strip():
            raise ValueError('Missing flight identity')
    start, end = timestamp(flight['departureAt']), timestamp(flight['arrivalAt'])
    if end <= start or type(flight['remainingCapacity']) is not int:
        raise ValueError('Invalid flight schedule or capacity')
    logo = LOGO_URL.fullmatch(str(flight.get('carrierLogoUrl', '')))
    cabin = flight.get('cabinClassCode')
    baggage = {'ECONOMY': 'economyBaggageKg', 'BUSINESS': 'businessBaggageKg'}.get(cabin, '')
    return {
        'productId': product_id,
        'offerId': flight['id'],
        'originId': flight['originId'],
        'destinationId': flight['destinationId'],
        'origin': flight['originName'],
        'destination': flight['destinationName'],
        'originAirport': airport(flight.get('originAirport')),
        'destinationAirport': airport(flight.get('destinationAirport')),
        'carrier': flight['carrierName'],
        'logoHash': logo[1] if logo and logo[1] in logos else None,
        'departure': flight['departureAt'],
        'arrival': flight['arrivalAt'],
        'capacity': flight['remainingCapacity'],
        'number': str(flight.get('serviceNumber') or ''),
        'cabin': cabin if cabin in ('ECONOMY', 'BUSINESS', 'FIRST') else '',
        'baggage': decimal_text(flight.get('baggageAllowanceKg')) or decimal_text(flight.get(baggage)),
    }


def sale_routes(flight: dict) -> set[tuple[str, str]]:
    return {(row['originId'], row['destinationId']) for row in [flight, *(flight.get('saleRoutes') or [])]}


def fare_amount(fare: dict, consumed: int) -> str | None:
    amount = fare.get('amount')
    if fare.get('tiers'):
        for tier in fare['tiers']:
            consumed -= tier['seatCount']
            if consumed < 0:
                amount = tier['amount']
                break
        else:
            return None
    return decimal_text(amount)


def project(catalog: Catalog, logos: dict[str, str]) -> list[dict]:
    legs = {}
    seen = set()
    for row in catalog.data:
        if row.get('kind') != 'ticket':
            continue
        product = row.get('id')
        if not isinstance(product, str) or not product or product in seen or type(row.get('enabled')) is not bool:
            raise ValueError('Invalid ticket publication')
        seen.add(product)
        if not row['enabled'] or row.get('salesStopped'):
            continue
        flight = row['flight']
        if flight['status'] != 'ACTIVE' or flight['remainingCapacity'] <= 0:
            continue
        if type(flight.get('international')) is not bool:
            raise ValueError('Missing flight scope')
        leg = leg_from(product, flight, logos)
        if leg['offerId'] in legs:
            raise ValueError('Duplicate ticket offer')
        legs[leg['offerId']] = (flight, leg)

    def seats_used(flight: dict) -> int:
        return flight.get('allocatedCapacity', 0) + flight.get('reservedCapacity', 0)

    result = []
    for flight, outbound in legs.values():
        fares = [(flight.get('standaloneSalePrice'), False)]
        fares.extend((fare, True) for fare in flight.get('roundTripSalePrices') or [])
        for fare, paired in fares:
            if fare is None:
                continue
            inbound = None
            consumed = seats_used(flight)
            if paired:
                reverse, inbound = legs.get(fare['returnOfferId'], (None, None))
                if not inbound:
                    continue
                departure = timestamp(inbound['departure'])
                stay = (departure.astimezone(TEHRAN).date() - timestamp(outbound['departure']).astimezone(TEHRAN).date()).days
                if (departure < timestamp(outbound['arrival'])
                    or not any((b, a) in sale_routes(reverse) for a, b in sale_routes(flight))
                    or stay < (flight.get('returnMinDays') or 0)
                    or (flight.get('returnMaxDays') is not None and stay > flight['returnMaxDays'])):
                    continue
                consumed = max(consumed, seats_used(reverse))
            amount, currency = fare_amount(fare, consumed), fare.get('currencyCode')
            if amount is None or not isinstance(currency, str) or not re.fullmatch(r'[A-Z]{3}', currency):
                continue
            product_ids = [outbound['productId']] + ([inbound['productId']] if inbound else [])
            result.append({
                'id': 'avina-' + hashlib.sha256('\0'.join(product_ids).encode()).hexdigest()[:32],
                'productIds': product_ids,
                'international': flight['international'],
                'outbound': outbound,
                'inbound': inbound,
                'capacity': min(outbound['capacity'], inbound['capacity']) if inbound else outbound['capacity'],
                'amount': amount,
                'currency': currency,
            })
    return result


def accept(db: Session, catalog: Catalog) -> None:
    table = Snapshot.__table__
    logos = logos_from(catalog)
    flights = project(catalog, logos)
    tours = project_tours(catalog.data)
    # Keep the digest of pre-tour snapshots compatible during a replay.
    projected = {'flights': flights, 'logos': logos, **({'tours': tours} if tours else {})}
    serialized = json.dumps(projected, sort_keys=True, separators=(',', ':'))
    digest = hashlib.sha256(serialized.encode()).hexdigest()
    insert = sqlite_insert if db.get_bind().dialect.name == 'sqlite' else postgres_insert
    record = insert(table).values(site=SITE, revision=catalog.revision, digest=digest,
        received_at=datetime.now(timezone.utc), flights=flights, logos=logos, tours=tours)
    row = db.execute(record.on_conflict_do_update(
        index_elements=[table.c.site],
        set_={column.name: record.excluded[column.name] for column in table.c if column.name != 'site'},
        where=table.c.revision < record.excluded.revision,
    ).returning(table.c.revision)).scalar_one_or_none()
    if row is None:
        current = db.get(Snapshot, SITE)
        if current.revision != catalog.revision or current.digest != digest:
            raise HTTPException(409, 'Superseded or conflicting catalog revision')


async def signed_body(request: Request, limit: int):
    secret = os.getenv('GHESTIROO_CATALOG_WEBHOOK_SECRET', '')
    if len(secret) < 32:
        raise HTTPException(503, 'Catalog receiver is not configured')
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > limit:
            raise HTTPException(413, 'Catalog too large')
        body.extend(chunk)
    payload = bytes(body)
    if not signed(payload, request.headers.get('x-erp-timestamp', ''), request.headers.get('x-erp-signature', ''), secret):
        raise HTTPException(401, 'Invalid catalog signature')
    return payload


@router.post('/catalog-delivery')
async def receive(request: Request, db: Session = Depends(session, scope='function')):
    payload = await signed_body(request, MAX_BODY)
    # The dispatcher can recompute envelope metadata on retries. Compare the
    # stored public projection, excluding cancellation records.
    try:
        decoded = json.loads(payload)
        if not isinstance(decoded, dict) or type(decoded.get('version')) is not int:
            raise ValueError('Invalid catalog version')
        catalog = Catalog.model_validate(decoded)
        accept(db, catalog)
    except (ValidationError, ValueError, KeyError, TypeError, InvalidOperation) as error:
        raise HTTPException(422, 'Invalid site catalog') from error
    return {'accepted': True, 'revision': catalog.revision}


@router.get('/flights')
def flights(db: Session = Depends(session, scope='function')):
    snapshot = db.get(Snapshot, SITE)
    if not snapshot:
        return {'revision': None, 'receivedAt': None, 'data': []}
    now = datetime.now(timezone.utc)
    return {'revision': snapshot.revision, 'receivedAt': snapshot.received_at,
        'data': [flight for flight in snapshot.flights if timestamp(flight['outbound']['departure']) > now]}


def current_tours(snapshot):
    today = datetime.now(TEHRAN).date().isoformat()
    return list(active_tours(snapshot.tours, today)) if snapshot else []


def public_tour(tour, records):
    hotels = []
    for hotel in tour['hotels']:
        profile_id, status = match_hotel(hotel, records, tour['publishProfiles'])
        hotels.append({**hotel, 'profileId': profile_id, 'profileStatus': status,
                       'images': [photo_path(url) for url in hotel['images']]})
    return {**tour, 'hotels': hotels, 'image': photo_path(tour['image']) if tour['image'] else ''}


@router.get('/tours')
def tours(record_id: str = '', db: Session = Depends(session, scope='function')):
    snapshot = db.get(Snapshot, SITE)
    items = [tour for tour in current_tours(snapshot) if not record_id or tour['id'] == record_id]
    records = published_hotels(db) if items else []
    return {'revision': snapshot.revision if snapshot else None,
            'receivedAt': snapshot.received_at if snapshot else None,
            'data': [public_tour(tour, records) for tour in items]}


@router.get('/hotels/{profile_id}')
def tour_hotel(profile_id: str, db: Session = Depends(session, scope='function')):
    snapshot = db.get(Snapshot, SITE)
    items = current_tours(snapshot)
    records = published_hotels(db) if items else []
    related = []
    profile = None
    for tour in items:
        projected = public_tour(tour, records)
        for hotel in projected['hotels']:
            if hotel['profileId'] == profile_id:
                profile = hotel
                related.append(projected)
    if not profile or not profile_id.startswith('avina-'):
        raise HTTPException(404)
    return {'profile': profile, 'data': related}


@router.get('/tour-images/{digest}')
def tour_image(digest: str, db: Session = Depends(session, scope='function')):
    if not HASH.fullmatch(digest):
        raise HTTPException(404)
    path = '/api/v1/erp/tour-images/' + digest
    for tour in current_tours(db.get(Snapshot, SITE)):
        for url in [tour['image'], *(url for hotel in tour['hotels'] for url in hotel['images'])]:
            if url and photo_path(url) == path:
                return {'url': url}
    raise HTTPException(404)


@router.get('/airline-logos/{digest}')
def airline_logo(digest: str, db: Session = Depends(session, scope='function')):
    if not HASH.fullmatch(digest):
        raise HTTPException(404)
    snapshot = db.get(Snapshot, SITE)
    encoded = snapshot.logos.get(digest) if snapshot else None
    if not encoded:
        raise HTTPException(404)
    return Response(base64.b64decode(encoded), media_type='image/png', headers={
        'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff',
    })

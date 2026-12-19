import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PhoneRoutes } from '@/components/phone-home-results';
import { mapFlightOffers } from '@/lib/flights';
import { buildHomeFlightPicks, type FlightPickGroup, type FlightPickSettings } from '@/lib/home-flight-picks';
import { buildHomeGroundPicks, busPickFares, trainPickFares } from '@/lib/home-ground-picks';
import { emptyTravelDirectory } from '@/lib/travel-discovery';
import type { PublishedRecord } from '@/lib/public-catalog';
import type { BusOffer } from '@/app/buses/model';
import type { Offer as TrainOffer } from '@/app/trains/train-model';

const now = new Date('2030-01-10T04:30:00Z'); // 08:00 Tehran
const group = (patch: Partial<FlightPickGroup> = {}): FlightPickGroup => ({
  id: 'a'.repeat(32), origin: 'تهران', scope: 'domestic', priority: 1, enabled: true, code: '', image: '', subtitle: '', footer: '',
  routes: [{ destination: 'کیش', currency: 'IRT', priority: 1 }], ...patch,
});
const settings: FlightPickSettings = { version: 1, groups: [group()] };
const ticket = (id: string, cash: number, details: Record<string, unknown> = {}): PublishedRecord => ({
  id, title: id, currency: 'IRT', price: 150, details: { scope: 'domestic', transport: 'flight', origin: 'تهران', destination_text: 'کیش',
    departure: '2030-01-10', time: '10:00', availability: 'available', capacity: 3, cash_price: cash,
    down_payment: 30, monthly_installment: 10, installment_months: 12,
    installment_plans: [3, 4, 6, 9, 12].map(months => ({ months, price: 30 + months * 10, down_payment: 30, monthly_installment: 10 })), ...details },
});
const flights = (tickets: PublishedRecord[], config = settings, scope: 'domestic' | 'international' = 'domestic') =>
  buildHomeFlightPicks(config, mapFlightOffers({ items: tickets, fields: [] }, [], '2030-01-10'), scope, emptyTravelDirectory, now);

describe('automatic home route fares', () => {
  it('uses the origin clock for a published international flight at the departure cutoff', () => {
    const config = { version: 1, groups: [] };
    const paris = (time: string) => ticket(time, 90, { scope: 'international', origin: 'پاریس',
      origin_timezone: 'Europe/Paris', destination_text: 'تهران', time });
    const fares = flights([paris("05:30"), paris("05:31")], config, 'international');
    expect(fares.groups[0].routes[0]).toMatchObject({ offerId: '05:31', date: '2030-01-10' });
    expect(flights([paris("05:30")], config, 'international').groups).toHaveLength(0);
  });

  it('uses the cheapest valid future cash fare, and follows ticket updates without changing route settings', () => {
    const invalid = [ticket('departed', 1, { time: '07:59' }), ticket('expired', 1, { price_valid_until: '2030-01-09' }),
      ticket('closed', 1, { availability: 'closed' }), ticket('full', 1, { capacity: 0 }),
      ticket('inquiry', 1, { availability: 'on_request' }), ticket('unknown-capacity', 1, { capacity: null }),
      ticket('other-route', 1, { destination_text: 'شیراز' })];
    expect(flights([...invalid, ticket('later', 90, { departure: '2030-01-12' }), ticket('sooner', 100)]).groups[0].routes[0])
      .toMatchObject({ amount: 90, date: '2030-01-12', offerId: 'later' });
    const updated = flights([ticket('later', 110), ticket('sooner', 80)]).groups[0].routes[0];
    expect(updated).toMatchObject({ amount: 80, offerId: 'sooner' });
    expect(updated.href).toContain('home_offer=sooner');
    expect(settings.groups[0].routes[0]).not.toHaveProperty('amount');
  });
  it('preserves explicit priority and disabled groups, and keeps missing routes visible without fake prices', () => {
    const config = { version: 1, groups: [group({ priority: 2 }), group({ id: 'b', origin: 'مشهد', priority: 1 }),
      group({ id: 'c', enabled: false, priority: 3 })] };
    const result = flights([ticket('one', 100)], config);
    expect(result.groups.map(item => item.origin)).toEqual(['مشهد', 'تهران']);
    expect(result.groups[0].routes[0]).not.toHaveProperty('href');
    expect(result.groups[0].routes[0]).not.toHaveProperty('amount');
  });
  it('never compares currencies and resolves equal prices by date then stable offer ID', () => {
    const config = { version: 1, groups: [group({ scope: 'international', routes: [{ destination: 'استانبول', currency: 'EUR', priority: 1 }] })] };
    const international = (id: string, currency: string, time = '10:00') => ({ ...ticket(id, currency === 'EUR' ? 100 : 1,
      { scope: 'international', destination_text: 'استانبول', time }), currency });
    expect(flights([international('usd', 'USD'), international('late', 'EUR', '12:00'), international('b', 'EUR'), international('a', 'EUR')], config, 'international').groups[0].routes[0])
      .toMatchObject({ currency: 'EUR', amount: 100, offerId: 'a' });
  });
});

const train: TrainOffer = {
  id: 'train', version: 1, title: 'قطار', origin: { id: 'a', title: 'ایستگاه تهران', city: 'تهران', aliases: '' },
  destination: { id: 'b', title: 'ایستگاه کیش', city: 'کیش', aliases: '' }, carrier: { id: 'c', title: 'شرکت' },
  vehicle: { id: 'v', title: 'قطار', number: '1', wagon: 'compartment', beds: 4, grade: '', amenities: '' },
  departure: '2030-01-11', time: '10:00', arrival_date: '2030-01-11', arrival: '16:00', duration_minutes: 360, days: 0,
  availability: 'available', capacity: 2, quota: 'general', private_compartment: true, policy: null,
  adult_quote: { principal: 100, upfront_extras: 0, down_payment: 30, monthly_installment: 15, months: 6, total: 120, currency: 'IRT' },
  extras: [], fare_available: { adults: true, children: true, infants: true, infant_seats: true }, stops: [], catering: '', luggage: '',
  documents: '', station_rules: '', refund_rules: '', change_rules: '', body: '', image: '', alt: '', price_valid_until: '2030-01-11',
};
const place = (id: string, city: string) => ({ id, city, title: id, city_id: id, address: '', timezone: 'Asia/Tehran', country: 'IR' });
const bus: BusOffer = {
  id: 'bus', revision: '1', title: 'اتوبوس', scope: 'domestic', company: { id: 'c', title: 'شرکت' }, vehicle: null,
  origin: place('a', 'تهران'), destination: place('b', 'کیش'), boarding: null, alighting: null,
  departure: '2030-01-11T10:00:00Z', departure_date: '2030-01-11', arrival: null, arrival_approximate: true, duration_minutes: null,
  availability: 'available', capacity: 2, inventory_mode: 'manual', inventory_updated: null, inventory_until: '2030-01-11T12:00:00Z',
  layout: null, seat_states: [], max_passengers: 6, policy: null, currency: 'IRT',
  unit_quote: { cash: 100, down_payment: 30, monthly_installment: 15, months: 6, upfront_extra: 0, total: 120 }, extras: [], amenities: [], terms: {}, stops: [],
};
it('uses train principal and real station IDs while excluding non-buyable services', () => {
  const fares = trainPickFares([train, { ...train, id: 'cheap', adult_quote: { ...train.adult_quote!, principal: 80 } },
    { ...train, id: 'no-stock', capacity: null }, { ...train, id: 'inquiry', availability: 'on_request' }, { ...train, id: 'old', departure: '2030-01-09' }], now);
  expect(fares).toHaveLength(2);
  const result = buildHomeGroundPicks('train', settings, fares, 'domestic', emptyTravelDirectory).groups[0].routes[0];
  expect(result).toMatchObject({ amount: 80, offerId: 'cheap' });
  expect(result.href).toContain('origin=a&destination=b');
});
it('uses bus cash prices and valid inventory snapshots, retaining route priorities', () => {
  const fares = busPickFares([bus, { ...bus, id: 'cheap', unit_quote: { ...bus.unit_quote!, cash: 80 } },
    { ...bus, id: 'expired', inventory_until: '2030-01-10T00:00:00Z' }, { ...bus, id: 'full', capacity: 0 },
    { ...bus, id: 'inquiry', availability: 'on_request' }, { ...bus, id: 'no-price', unit_quote: null }], now);
  expect(fares).toHaveLength(2);
  const result = buildHomeGroundPicks('bus', settings, fares, 'domestic', emptyTravelDirectory).groups[0].routes[0];
  expect(result).toMatchObject({ amount: 80, offerId: 'cheap' });
  expect(result.href).toContain('origin=terminal%3Aa&destination=terminal%3Ab');
});

it('projects inventory without manual settings into the existing phone route cards for all transports', () => {
  const automatic = { version: 1, groups: [] };
  const data = {
    flight: flights([ticket('plain', 150), ticket('best', 100)], automatic),
    bus: buildHomeGroundPicks('bus', automatic, busPickFares([bus], now), 'domestic', emptyTravelDirectory),
    train: buildHomeGroundPicks('train', automatic, trainPickFares([train], now), 'domestic', emptyTravelDirectory),
  };
  expect(data.flight.groups[0].routes).toHaveLength(1);
  expect(data.flight.groups[0].routes[0].offerId).toBe('best');
  for (const service of ['bus', 'train', 'flight'] as const) {
    const route = data[service].groups[0].routes[0];
    expect(route.amount).toBe(100);
    const link = new URL(route.href!, 'https://site.test');
    expect(link.searchParams.get('home_offer')).toBe(route.offerId);
    expect(link.hash).toBe('#' + service + '-offer-' + route.offerId);
    const html = renderToStaticMarkup(createElement(PhoneRoutes, { service, scope: 'domestic', data: data[service], error: '', retry: () => {} }));
    expect(html).toContain('۱۰۰ تومان');
    expect(html).toContain('مبدأ');
    expect(html).toContain('مقصد');
    expect(html).toContain(link.hash);
  }
});

it('keeps disabled and unavailable transport inventory out of automatic recommendations', () => {
  const disabled = { version: 1, groups: [group({ enabled: false })] };
  expect(buildHomeGroundPicks('bus', disabled, busPickFares([bus], now), 'domestic', emptyTravelDirectory).groups).toEqual([]);
  expect(buildHomeGroundPicks('train', disabled, trainPickFares([train], now), 'domestic', emptyTravelDirectory).groups).toEqual([]);
  expect(flights([ticket('unpublished', 110)], disabled).groups).toEqual([]);
  expect(flights([ticket('sold', 100, { capacity: 0 })], { version: 1, groups: [] }).groups).toEqual([]);
});

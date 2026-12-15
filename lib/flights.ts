import {matchesFilter} from "./checkbox-filters";
import type { PublishedCatalog, PublishedRecord } from "./public-catalog";
import { defaultPassengers, passengerSeats, type FlightPassengers } from "./flight-passengers";

export type FlightScope = "domestic" | "international";
export type FlightCurrency = "IRT" | "USD" | "EUR";
export const flightCurrencyLabels: Record<FlightCurrency, string> = { IRT: "تومان", USD: "دلار", EUR: "یورو" };
export const FLIGHT_MONTHS = 6;
export const FLIGHT_PERIODS = [3, 4, 6, 9, 12] as const;
export type FlightMonths = typeof FLIGHT_PERIODS[number];
export const parseFlightMonths = (value: unknown, fallback: FlightMonths = FLIGHT_MONTHS): FlightMonths =>
  FLIGHT_PERIODS.find(months => value === months || value === String(months)) ?? fallback;
export type FlightPlan = { months: number; price: number; downPayment: number; monthly: number };
export type FlightLeg = {
  date: string; time: string; timezone?: string; arrivalDate: string; arrival: string; number: string;
  airline: string; logo: string; duration: number; stops: number | null; stopDescription: string;
  cabin: string; luggage: number | null;
};
export type FlightOffer = {
  source?: undefined;
  cashPrice?: number; interestBps?: number;
  id: string; version: number; title: string; scope: FlightScope; tripType: "one-way" | "round-trip";
  origin: string; destination: string; originCode: string; destinationCode: string;
  outbound: FlightLeg; inbound: FlightLeg | null; aircraft: string; cabinBaggage: number | null;
  price: number; currency: FlightCurrency; downPayment: number; monthly: number; months: number; plans: FlightPlan[];
  availability: "available" | "on_request"; capacity: number; validity: string;
  refund: string; changes: string; terms: string; body: string; documents: string; entry: string;
  image: string; imageAlt: string; custom: { label: string; value: string }[];
};
export type AvinaFlightLeg = Omit<FlightLeg, "stops" | "stopDescription" | "luggage"> & {
  productId: string; offerId: string; origin: string; destination: string;
  originCode: string; destinationCode: string; originAirport: string; destinationAirport: string;
  luggage: number | null; stops?: undefined;
};
export type AvinaFlightOffer = Pick<FlightOffer, "id" | "title" | "scope" | "tripType" | "origin" | "destination" | "originCode" | "destinationCode" | "capacity" | "image"> & {
  source: "avina"; outbound: AvinaFlightLeg; inbound: AvinaFlightLeg | null; amount: string; currency: string;
};
export type SearchFlightOffer = FlightOffer | AvinaFlightOffer;

/** Project actual leg endpoints. A return flight may use a different airport. */
export function flightSegment(offer: SearchFlightOffer, returning = false) {
  const leg = returning ? offer.inbound : offer.outbound;
  if (!leg) return null;
  const route = "origin" in leg ? leg : returning ? {
    origin: offer.destination, destination: offer.origin, originCode: offer.destinationCode, destinationCode: offer.originCode,
  } : offer;
  const hours = Math.floor(leg.duration / 60);
  const minutes = leg.duration % 60;
  return {
    ...leg, origin: route.origin, destination: route.destination,
    originCode: route.originCode, destinationCode: route.destinationCode,
    originAirport: "originAirport" in leg ? leg.originAirport : "",
    destinationAirport: "destinationAirport" in leg ? leg.destinationAirport : "",
    durationText: [hours && hours.toLocaleString("fa-IR") + " ساعت", minutes && minutes.toLocaleString("fa-IR") + " دقیقه"].filter(Boolean).join(" و "),
    stopsText: leg.stops == null ? "" : leg.stops === 0 ? "مستقیم" : leg.stops.toLocaleString("fa-IR") + " توقف",
    baggageText: leg.luggage == null ? "" : leg.luggage.toLocaleString("fa-IR") + " کیلوگرم",
  };
}

export type FlightContent = {
  id: string; placement: "intro" | "destinations" | "results" | "guide" | "faq";
  scope: FlightScope | ""; title: string; summary: string; body: string; image: string; alt: string;
};
export type FlightFilters = {
  scope: FlightScope; origin: string; destination: string; departure: string; returnDate: string; months: FlightMonths;
  tripType: "one-way" | "round-trip"; passengers: FlightPassengers; airline: string;
  cabin: string; direct: boolean; luggage: number; period: string; maxMonthly: string;
  originAirport?: string; destinationAirport?: string; sameAirline?: boolean; arrivalPeriod?: string; durationRange?: string;
  sort: "recommended" | "departure" | "monthly" | "total";
};
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const optionalNumber = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
const number = (value: unknown) => optionalNumber(value) ?? 0;
export const normalizeFlightText = (value: string) => value.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\u200c\u200e\u200f]/g, "").trim().toLocaleLowerCase("fa");
export const flightMedia = (value: unknown) => typeof value === "string" && /^[a-zA-Z0-9-]{1,80}$/.test(value) ? `/api/catalog/media/${value}` : "";
export const flightMoney = (value: number, currency: FlightCurrency) => `${value.toLocaleString("fa-IR")} ${flightCurrencyLabels[currency]}`;
export function flightDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? new Intl.DateTimeFormat("fa-IR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date) : "";
}
export function flightToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function mapFlightOffers(catalog: PublishedCatalog, airlines: PublishedRecord[], today: string): FlightOffer[] {
  const carriers = new Map(airlines.filter(item => item.details.transport === "flight" || !item.details.transport).map(item => [item.id, item]));
  return catalog.items.flatMap(item => {
    const d = item.details;
    if (d.transport !== "flight" || (d.scope !== "domestic" && d.scope !== "international")) return [];
    const currency = item.currency;
    if (currency !== "IRT" && currency !== "USD" && currency !== "EUR" || d.scope === "domestic" && currency !== "IRT") return [];
    const downPayment = number(d.down_payment), monthly = number(d.monthly_installment);
    const baseMonths = number(d.installment_months);
    if (!downPayment || !monthly || ![3, 4, 6, 9, 12].includes(baseMonths) || item.price !== downPayment + baseMonths * monthly || !Number.isSafeInteger(item.price)) return [];
    const plans: FlightPlan[] = Array.isArray(d.installment_plans) ? d.installment_plans.flatMap(value => {
      if (!value || typeof value !== "object") return [];
      const months = number(value.months), price = number(value.price), down = number(value.down_payment), payment = number(value.monthly_installment);
      return [3, 4, 6, 9, 12].includes(months) && down > 0 && payment > 0 && price === down + months * payment
        ? [{ months, price, downPayment: down, monthly: payment }] : [];
    }) : baseMonths === 12 && !d.cash_price ? [{ months: 12, price: item.price, downPayment, monthly }] : [];
    const legacy = plans.length === 1 && plans[0].months === 12 && !d.cash_price;
    if (!legacy && (plans.length !== FLIGHT_PERIODS.length || !FLIGHT_PERIODS.every(months => plans.some(plan => plan.months === months)) || plans.some(plan => plan.downPayment !== downPayment))) return [];
    if (!plans.some(plan => plan.months === baseMonths && plan.price === item.price && plan.downPayment === downPayment && plan.monthly === monthly)) return [];
    if (!text(d.origin) || !text(d.destination_text) || !flightDate(text(d.departure)) || (!text(d.origin_timezone) && text(d.departure) < today)) return [];
    if ([d.booking_deadline, d.price_valid_until].some(value => text(value) && text(value) < today)) return [];
    if (d.availability === "closed" || d.availability === "sold_out") return [];
    const leg = (returning: boolean): FlightLeg => {
      const airline = carriers.get(text(returning ? d.return_airline || d.airline : d.airline));
      return {
        date: text(returning ? d.return_date : d.departure), time: text(returning ? d.return_time : d.time),
        timezone: text(returning ? d.destination_timezone : d.origin_timezone) || undefined,
        arrivalDate: text(returning ? d.return_arrival_date : d.arrival_date), arrival: text(returning ? d.return_arrival : d.arrival),
        number: text(returning ? d.return_flight_number : d.flight_number), airline: airline?.title || "ایرلاین در اطلاعات تکمیلی",
        logo: flightMedia(airline?.details.image), duration: number(returning ? d.return_duration_minutes : d.duration_minutes),
        stops: optionalNumber(returning ? d.return_stops : d.stops), stopDescription: text(returning ? d.return_stop_description : d.stop_description),
        cabin: text(returning ? d.return_class : d.class), luggage: optionalNumber(returning ? d.return_luggage : d.luggage),
      };
    };
    const tripType = d.trip_type === "round-trip" ? "round-trip" : "one-way";
    if (tripType === "round-trip" && (!flightDate(text(d.return_date)) || !text(d.return_time))) return [];
    const custom = catalog.fields.filter(field => field.custom).flatMap(field => {
      const value = d[field.key];
      if (value === undefined || value === null || value === "" || typeof value === "object") return [];
      const label = field.options.find(([key]) => key === String(value))?.[1];
      return [{ label: field.label, value: label || (typeof value === "boolean" ? value ? "بله" : "خیر" : typeof value === "number" ? value.toLocaleString("fa-IR") : String(value)) }];
    });
    return [{ id: item.id, version: number(item.version), title: item.title, scope: d.scope, tripType, origin: text(d.origin), destination: text(d.destination_text),
      originCode: text(d.origin_airport), destinationCode: text(d.destination_airport), outbound: leg(false), inbound: tripType === "round-trip" ? leg(true) : null,
      aircraft: text(d.vehicle), cabinBaggage: optionalNumber(d.cabin_baggage), cashPrice: number(d.cash_price) || undefined, interestBps: typeof d.monthly_interest_percent === "number" ? d.monthly_interest_percent * 100 : d.cash_price ? 600 : undefined, price: item.price, currency, downPayment, monthly, months: baseMonths, plans,
      availability: d.availability === "on_request" ? "on_request" : "available", capacity: number(d.capacity), validity: text(d.price_valid_until),
      refund: text(d.refund_rules), changes: text(d.change_rules), terms: text(d.installment_terms), body: text(d.body),
      documents: text(d.passport_notes), entry: text(d.entry_requirements), image: flightMedia(d.image), imageAlt: text(d.alt), custom }];
  });
}

export function mapFlightContent(items: PublishedRecord[]): FlightContent[] {
  return items.flatMap(item => {
    const placement = item.details.placement || "guide";
    if (placement !== "intro" && placement !== "destinations" && placement !== "results" && placement !== "guide" && placement !== "faq") return [];
    const scope = text(item.details.scope);
    if (scope !== "" && scope !== "domestic" && scope !== "international") return [];
    return [{ id: item.id, placement, scope, title: item.title, summary: text(item.details.summary), body: text(item.details.body), image: flightMedia(item.details.image), alt: text(item.details.alt) }];
  });
}

export function defaultFlightFilters(scope: FlightScope = "domestic"): FlightFilters {
  return { scope, origin: "", destination: "", departure: "", returnDate: "", months: FLIGHT_MONTHS, tripType: "one-way", passengers: defaultPassengers(),
    airline: "", cabin: "", direct: false, luggage: 0, period: "", maxMonthly: "", sort: "recommended" };
}

export const isLegacyFlightPlan = (offer: FlightOffer) => offer.plans.length === 1 && offer.plans[0].months === 12;

export function flightWithPlan(offer: FlightOffer, months: number): FlightOffer {
  // Legacy manual offers stay explicitly 12-month; no invented cash principal.
  const plan = offer.plans.find(plan => plan.months === months) || (isLegacyFlightPlan(offer) ? offer.plans[0] : undefined);
  if (!plan) throw new Error("FLIGHT_PLAN_UNAVAILABLE");
  return { ...offer, ...plan };
}

// Use the admin's units; never compare dollars, euros and tomans as raw numbers.
export function flightComparisonCurrency(offers: SearchFlightOffer[], scope: FlightScope): FlightCurrency | null {
  const currencies = new Set(offers.flatMap(offer => !offer.source && offer.scope === scope ? [offer.currency] : []));
  return currencies.size === 1 ? [...currencies][0] : null;
}

const comparisonUnit = (offer: SearchFlightOffer) => offer.currency === "IRR" ? "IRT" : offer.currency;

export const flightTimePeriod = (time: string) => /^\d{2}:\d{2}$/.test(time) ? String(Math.floor(Number(time.slice(0, 2)) / 6)) : "";
export const flightDurationRange = (minutes: number) => minutes > 0 ? (minutes < 120 ? "0" : minutes < 240 ? "1" : "2") : "";
export const displayFare = (offer: SearchFlightOffer) => {
  if (!offer.source) return { amount: String(offer.price), currency: offer.currency };
  return { amount: offer.amount, currency: offer.currency };
};

export function canCompareFlightTotals(offers: SearchFlightOffer[]) {
  return new Set(offers.map(comparisonUnit)).size === 1;
}

export function exactComparableAmount(offer: SearchFlightOffer): bigint {
  const [whole, fraction = ""] = (offer.source ? offer.amount : String(offer.price)).split(".");
  const scaled = BigInt(whole) * 10_000_000n + BigInt(fraction.padEnd(7, "0"));
  return offer.currency === "IRR" ? scaled / 10n : scaled;
}

type FilterOptions = { allTripTypes?: boolean };
export function filterFlights(offers: FlightOffer[], filters: FlightFilters, options?: FilterOptions): FlightOffer[];
export function filterFlights(offers: SearchFlightOffer[], filters: FlightFilters, options?: FilterOptions): SearchFlightOffer[];
export function filterFlights(offers: SearchFlightOffer[], filters: FlightFilters, options: FilterOptions = {}): SearchFlightOffer[] {
  const comparisonCurrency = flightComparisonCurrency(offers, filters.scope);
  const same = (a: string, b: string) => normalizeFlightText(a) === normalizeFlightText(b);
  const matches = offers.map(offer => offer.source ? offer : flightWithPlan(offer, filters.months)).filter(offer => {
    return offer.scope === filters.scope && (options.allTripTypes || offer.tripType === filters.tripType)
      && (!filters.origin || same(offer.origin, filters.origin) || same(offer.originCode, filters.origin))
      && (!filters.destination || same(offer.destination, filters.destination) || same(offer.destinationCode, filters.destination))
      && (!filters.departure || offer.outbound.date === filters.departure)
      && (!filters.returnDate || filters.tripType !== "round-trip" || offer.inbound?.date === filters.returnDate)
      && matchesFilter(filters.airline, offer.outbound.airline)
      && matchesFilter(filters.cabin, offer.outbound.cabin)
      && matchesFilter(filters.originAirport || "", offer.originCode)
      && matchesFilter(filters.destinationAirport || "", offer.destinationCode)
      && (!filters.sameAirline || !offer.inbound || offer.outbound.airline === offer.inbound.airline)
      && (filters.scope !== "international" || !filters.direct || offer.outbound.stops === 0 && (!offer.inbound || offer.inbound.stops === 0))
      && (!filters.luggage || (offer.outbound.luggage ?? -1) >= filters.luggage && (!offer.inbound || (offer.inbound.luggage ?? -1) >= filters.luggage))
      && matchesFilter(filters.period, flightTimePeriod(offer.outbound.time))
      && matchesFilter(filters.arrivalPeriod || "", flightTimePeriod(offer.outbound.arrival))
      && matchesFilter(filters.durationRange || "", flightDurationRange(offer.outbound.duration))
      && (!comparisonCurrency || !filters.maxMonthly || (!offer.source && offer.monthly <= Number(filters.maxMonthly)))
      && ((!offer.source && (!offer.capacity || offer.availability === "on_request")) || offer.capacity >= passengerSeats(filters.passengers));
  });
  if (filters.sort === "departure") return matches.sort((a, b) => `${a.outbound.date}T${a.outbound.time}`.localeCompare(`${b.outbound.date}T${b.outbound.time}`));
  if (comparisonCurrency && filters.sort === "monthly") return matches.sort((a, b) => {
    if (a.source || b.source) return Number(Boolean(a.source)) - Number(Boolean(b.source));
    return a.monthly - b.monthly;
  });
  if (filters.sort === "total" && canCompareFlightTotals(offers.filter(offer => offer.scope === filters.scope))) {
    return matches.sort((a, b) => {
      const difference = exactComparableAmount(a) - exactComparableAmount(b);
      return difference < 0 ? -1 : difference > 0 ? 1 : 0;
    });
  }
  return matches;
}

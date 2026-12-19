import { componentSchema, fareLabels, type DatedConfiguration, type FareGroup, type FixedTourTransport } from "@/lib/dated-tour";
import { normalizePersian, type AvinaSearchPeriod, type TourItem } from "./tour-model";

type Money = { currency: string; amount: string };
type Flight = {
  carrierLogoUrl?: string;
  originName: string; destinationName: string; carrierName: string; serviceNumber: string;
  departureAt: string; arrivalAt: string; cabinClassCode: string; originAirport: string; destinationAirport: string;
  economyBaggageKg?: number; businessBaggageKg?: number;
};
type Rate = { id: string; group: FareGroup; total: Money[]; hotel?: Money[]; flight?: Money[]; ageMin?: number; ageMax?: number };
type HotelStay = { hotelId: string; room?: string; board?: string; start?: string; end?: string; nights?: number };
type Option = { id: string; stays: HotelStay[]; rates: Rate[] };
export type AvinaHotel = {
  id: string; code: string; title: string; latinTitle: string; city: string; country: string; countryCode: string;
  stars: number; board: string; address: string; description: string; rules: string; refund: string;
  amenities: string; images: string[]; profileId: string | null; profileStatus: string;
};
export type MonthlyPeriod = { calendar: "PERSIAN" | "GREGORIAN"; months: number[] };
export type AvinaPeriod = {
  id: string; publicationId: string; resourceId: string; version: number; start: string | null; end: string | null;
  monthly?: MonthlyPeriod; preview: boolean; stopped: boolean; capacity: number | null; nights: number;
  outbound: Flight | null; returning: Flight | null; options: Option[];
};
export type AvinaTour = {
  id: string; kind: "tour" | "floating-tour"; title: string; summary: string; description: string; image: string;
  englishName?: string;
  documents: string; refund: string; services: string[]; hotels: AvinaHotel[]; periods: AvinaPeriod[];
  itinerary: { title?: string; location?: string; description?: string; stayDays?: number }[];
};
type AvinaHotelDisplay = DatedConfiguration["hotels"][number] & { profileId?: string; profileEnglishName?: string; publishedRates?: Rate[] };
export type AvinaTourOptions = {
  departures: DatedConfiguration["departures"];
  hotels: AvinaHotelDisplay[];
};
export type AvinaTourGroup = { item: TourItem; periods: { source: AvinaTour; period: AvinaPeriod }[] };

export function avinaMoney(parts: Money[]) {
  const units: Record<string, string> = { IRT: "تومان", USD: "دلار", EUR: "یورو", TRY: "لیر" };
  return parts.map(({ amount, currency }) => {
    const [integer, decimal] = amount.split(".");
    const number = BigInt(integer).toLocaleString("fa-IR");
    const fraction = decimal ? "٫" + decimal.replace(/\d/g, n => Number(n).toLocaleString("fa-IR")) : "";
    return [number + fraction, units[currency] || currency].join(" ");
  }).join(" + ");
}

export function addDays(day: string, count: number) {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

function status(period: AvinaPeriod) {
  if (period.capacity === 0 && !period.preview) return "sold_out" as const;
  return period.stopped || period.preview ? "closed" as const : "on_request" as const;
}

function airportTime(value?: string) {
  if (!value || !Number.isFinite(Date.parse(value))) return "";
  return new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tehran" }).format(new Date(value));
}

function transport(out: Flight | null, back: Flight | null): FixedTourTransport | undefined {
  if (!out) return undefined;
  return {
    id: "priced-flight", title: out.carrierName, transport: "flight", carrier: out.carrierName,
    return_carrier: back?.carrierName || "", carrier_image: "", return_carrier_image: "",
    origin: out.originName, destination: out.destinationName, origin_airport: out.originAirport,
    destination_airport: out.destinationAirport, outbound_number: out.serviceNumber,
    outbound_time: airportTime(out.departureAt), outbound_arrival_time: airportTime(out.arrivalAt),
    return_number: back?.serviceNumber || "", return_time: airportTime(back?.departureAt),
    return_arrival_time: airportTime(back?.arrivalAt), travel_class: out.cabinClassCode === "ECONOMY" ? "اکونومی" : out.cabinClassCode === "BUSINESS" ? "بیزینس" : "",
    luggage: (out.cabinClassCode === "BUSINESS" ? out.businessBaggageKg : out.economyBaggageKg) ?? 0, capacity: null,
  };
}

export function avinaOptions(source: AvinaTour, period: AvinaPeriod, start: string, end: string): AvinaTourOptions {
  const byId = new Map(source.hotels.map(hotel => [hotel.id, hotel]));
  const hotels = period.options.flatMap(option => {
    const stays = option.stays.flatMap(stay => {
      const hotel = byId.get(stay.hotelId);
      if (!hotel) return [];
      return [{
        hotel_id: hotel.id, title: hotel.title, location: hotel.city, stars: hotel.stars,
        room: stay.room || "", board: stay.board || hotel.board, image: hotel.images[0] || "",
        gallery: hotel.images.slice(1), summary: hotel.description, amenities: hotel.amenities, rules: hotel.rules,
        profileId: hotel.profileId ?? undefined, profileEnglishName: hotel.latinTitle, destination_id: hotel.id, destination: hotel.city,
        nights: stay.nights ?? (stay.start && stay.end ? Math.round((Date.parse(stay.end) - Date.parse(stay.start)) / 86_400_000) : period.nights),
      }];
    });
    if (!stays.length) return [];
    return [{
      ...stays[0], id: option.id, departure_id: period.id, categories: [],
      stays: stays.length > 1 ? stays : undefined, publishedRates: option.rates,
    }];
  });
  return { departures: [{ id: period.id, date: start, return_date: end, capacity: period.capacity, availability: status(period),
    transport: transport(period.outbound, period.returning) }], hotels };
}

export function avinaRateLabel(rate: Rate) {
  const age = Number.isInteger(rate.ageMin) && Number.isInteger(rate.ageMax)
    ? " (" + rate.ageMin + " تا کمتر از " + rate.ageMax + " سال)" : "";
  return fareLabels[rate.group] + age;
}

function searchPeriod({ source, period }: AvinaTourGroup["periods"][number], canon: (name: string) => string): AvinaSearchPeriod {
  const profiles = new Map(source.hotels.map(hotel => [hotel.id, hotel]));
  const stays = period.options.flatMap(option => option.stays);
  const hotels = stays.flatMap(stay => {
    const hotel = profiles.get(stay.hotelId);
    return hotel ? [{ ...hotel, board: stay.board || hotel.board }] : [];
  });
  const rates = period.options.flatMap(option => option.rates);
  const offers = rates.filter(rate => rate.group === "double" && rate.total.length);
  const minimum = offers.find(rate => offers.every(other => rate.total.length === other.total.length && rate.total.every(part =>
    other.total.some(candidate => candidate.currency === part.currency && Number(part.amount) <= Number(candidate.amount))
  )));
  const price = componentSchema.array().safeParse((minimum ?? offers[0])?.total);
  return {
    departure: period.start && period.end ? { date: period.start, returnDate: period.end,
      availability: status(period), capacity: period.capacity ?? undefined } : undefined,
    id: period.id, monthly: period.monthly,
    destination: [source.title, canon(period.outbound?.destinationName || ""),
      ...hotels.flatMap(hotel => [canon(hotel.city), canon(hotel.country)])].join(" "),
    origin: period.outbound?.originName || "",
    carriers: [period.outbound?.carrierName || "", period.returning?.carrierName || ""],
    hotels: hotels.map(hotel => ({ stars: String(hotel.stars), board: hotel.board })),
    currencies: [...new Set(rates.flatMap(rate => rate.total.map(amount => amount.currency)))],
    samplePrice: offers.length > 0 && !minimum,
    startingPrice: price.success ? price.data : undefined,
    days: period.nights + 1,
    transport: period.outbound ? "flight" : "",
  };
}

export function groupAvinaTours(items: AvinaTour[], destinationNames: string[]): AvinaTourGroup[] {
  const groups = new Map<string, AvinaTourGroup["periods"]>();
  for (const tour of items) {
    const periods = groups.get(tour.id) ?? [];
    periods.push(...tour.periods.map(period => ({ source: tour, period })));
    groups.set(tour.id, periods);
  }
  const names = new Map<string, string>();
  for (const name of destinationNames) {
    const key = normalizePersian(name);
    if (!names.has(key)) names.set(key, name);
  }
  const canon = (name: string) => names.get(normalizePersian(name)) || name;
  return [...groups.entries()].flatMap(([id, periods]) => {
    periods.sort((a, b) => (a.period.start || "9999").localeCompare(b.period.start || "9999"));
    const first = periods[0];
    if (!first) return [];
    const { source, period } = first;
    const hotels = [...new Map(periods.flatMap(row => row.source.hotels).map(hotel => [hotel.id, hotel])).values()];
    const destination = canon(source.hotels[0]?.city || period.outbound?.destinationName || "");
    const country = canon(source.hotels[0]?.country || "");
    const searchPeriods = periods.map(row => searchPeriod(row, canon));
    const preview = periods.every(row => row.period.preview);
    const item: TourItem = {
      id, title: source.title, englishName: source.englishName, image: source.image || source.hotels.find(hotel => hotel.images.length)?.images[0] || "",
      alt: source.title, scope: /^(?:IR|IRN|ایران)$/i.test(source.hotels[0]?.countryCode || country) ? "domestic" : "international",
      destination, country, origin: period.outbound?.originName || "", summary: source.summary,
      body: source.description, gallery: [], nights: period.nights, days: period.nights + 1,
      stars: String(source.hotels[0]?.stars || ""), board: source.hotels[0]?.board || "",
      carrier: period.outbound?.carrierName || "", carrierLogo: period.outbound?.carrierLogoUrl, transport: period.outbound ? "flight" : "",
      direct: false, featured: false, payment: null, samplePrice: searchPeriods[0].samplePrice, nativePrice: searchPeriods[0].startingPrice,
      avina: { preview, periods: searchPeriods },
      departures: searchPeriods.flatMap(period => period.departure ? [period.departure] : []),
      hotels: hotels.map(hotel => hotel.title), documents: source.documents, terms: "", refund: source.refund,
      services: source.services.flatMap(service => service.split(/\r?\n/)).filter(Boolean),
      itinerary: source.itinerary.map(step => ({ title: step.title || "", city: step.location || "", body: step.description || "", days: step.stayDays ?? 0 })),
      custom: [],
    };
    return [{ item, periods }];
  });
}

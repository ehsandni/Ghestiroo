import type { HotelRoomGuests } from "@/lib/hotel-room-guests";
import type { TravelerParty } from "@/lib/traveler-party";
import { installmentDurations } from "@/lib/installment-options";
import type { DatedConfiguration } from "@/lib/dated-tour";
export type HotelTourRate = DatedConfiguration["hotels"][number] & {tour_id:string;tour_title:string;departure:DatedConfiguration["departures"][number]};

export const HOTEL_PERIODS = installmentDurations;
export type HotelMonths = typeof HOTEL_PERIODS[number];
export type HotelScope = "domestic" | "international";
export type HotelPlan = { interest_bps?: number; cash: number; down_payment: number; monthly_installment: number; months: HotelMonths; upfront_extra: number; total: number };
export type HotelRoom = { external_id: string; room: string; board: string; occupancy: number; starts: string; ends: string; currency: string; bed: string; area: number; amenities: string; conditions: string; refund_rules: string; valid_until: string; availability: string; requestable: boolean; plans: HotelPlan[] };
export type Hotel = { tour_rates?: HotelTourRate[]; discovery_image?: string; featured?: boolean; id: string; version: number; title: string; latin_title: string; scope: HotelScope; country: string; province: string; city: string; district: string; address: string; stars: number; summary: string; body: string; rules: string; refund_rules: string; amenities: string; image: string; alt: string; gallery: string[] | ""; check_in: string; check_out: string; local_charges: string; entry_requirements: string; passport_notes: string; reception_documents: string; rooms: HotelRoom[]; extra_fields?: { key: string; label: string; value: string | number }[] };
export type HotelStay = { checkin: string; checkout: string; rooms: number; guests: number; nights: number; party?: TravelerParty; roomGuests?: HotelRoomGuests[] };
export type HotelCatalog = { items: Hotel[]; stay: HotelStay; today: string; error?: string; unavailable?: boolean };
export type HotelFilters = { scope: HotelScope; destination: string; query: string; stars: string; months: HotelMonths; currency: string; sort: string; maxMonthly: string };
export type HotelSearch = Record<string, string>;
export type HotelContent = { id: string; title: string; summary: string; body: string; scope: string; placement: string; image: string };

export const currencyLabels: Record<string, string> = { IRT: "تومان", USD: "دلار", EUR: "یورو", TRY: "لیر" };
export const fa = (value: number) => value.toLocaleString("fa-IR");
export const money = (value: number, currency: string) => `${fa(value)} ${currencyLabels[currency] || currency}`;
export const normalize = (value: string) => value.replaceAll("ي", "ی").replaceAll("ك", "ک").replaceAll("‌", " ").trim().toLocaleLowerCase("fa");
export function hotelDate(value: string) {
  if (!value) return "";
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("fa-IR", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Tehran" }).format(date);
}
export function hotelToday() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
export function hotelMonths(value: unknown): HotelMonths { const n = Number(value); return HOTEL_PERIODS.includes(n as HotelMonths) ? n as HotelMonths : 6; }
export function initialHotelFilters(query: HotelSearch): HotelFilters {
  return { scope: query.scope === "international" ? "international" : "domestic", destination: query.destination || "", query: query.query || "", stars: query.stars || "", months: hotelMonths(query.months), currency: query.currency || "", sort: query.sort || "recommended", maxMonthly: query.max_monthly || "" };
}
export function hotelQuery(filters: HotelFilters, stay: HotelStay, room = "") {
  const query = new URLSearchParams({ scope: filters.scope, months: String(filters.months), rooms: String(stay.rooms), travelers: String(stay.guests) });
  if (stay.roomGuests) query.set("room_guests",JSON.stringify(stay.roomGuests));
  for (const [key, value] of Object.entries({ destination: filters.destination, query: filters.query, stars: filters.stars, currency: filters.currency, sort: filters.sort === "recommended" ? "" : filters.sort, max_monthly: filters.maxMonthly, date: stay.checkin, until: stay.checkout, room })) if (value) query.set(key, value);
  return query.toString();
}
export function roomPlan(room: HotelRoom, months: HotelMonths) { return room.plans.find(plan => plan.months === months); }
export function startingRoom(hotel: Hotel, filters: HotelFilters) {
  const priced = hotel.rooms.filter(room => roomPlan(room, filters.months) && (!filters.currency || room.currency === filters.currency));
  const currencies = new Set(priced.map(room => room.currency));
  return currencies.size === 1 ? priced.sort((a, b) => roomPlan(a, filters.months)!.total - roomPlan(b, filters.months)!.total)[0] : undefined;
}
export function destinationMatch(hotel: Hotel, value: string) {
  if (!value) return true;
  const [kind, ...parts] = value.split(":");
  const term = parts.join(":");
  if (kind === "city" || kind === "province" || kind === "country") return normalize(hotel[kind]) === normalize(term);
  return [hotel.city, hotel.province, hotel.country].some(place => normalize(place) === normalize(value));
}
export function filterHotels(hotels: Hotel[], filters: HotelFilters) {
  const result = hotels.filter(hotel => hotel.scope === filters.scope && destinationMatch(hotel, filters.destination)
    && (!filters.query || normalize([hotel.title, hotel.latin_title, hotel.city, hotel.province, hotel.country, hotel.district].join(" ")).includes(normalize(filters.query)))
    && (!filters.stars || hotel.stars === Number(filters.stars))
    && (!filters.currency || hotel.rooms.some(room => room.currency === filters.currency && roomPlan(room, filters.months)))
    && (!filters.maxMonthly || !filters.currency || hotel.rooms.some(room => room.currency === filters.currency && (roomPlan(room, filters.months)?.monthly_installment ?? Infinity) <= Number(filters.maxMonthly))));
  if (filters.sort === "stars") result.sort((a, b) => b.stars - a.stars);
  if (filters.currency && (filters.sort === "monthly" || filters.sort === "total")) {
    const field = filters.sort === "monthly" ? "monthly_installment" : "total";
    const amount = (hotel: Hotel) => Math.min(...hotel.rooms.filter(room => room.currency === filters.currency).map(room => roomPlan(room, filters.months)?.[field] ?? Infinity));
    result.sort((a, b) => amount(a) - amount(b));
  }
  return result;
}
export function hotelDestinations(hotels: Pick<Hotel, "scope" | "city" | "province" | "country">[], scope: HotelScope, kind: "city" | "province" | "country") {
  const counts = new Map<string, number>();
  for (const hotel of hotels) if (hotel.scope === scope && hotel[kind]) counts.set(hotel[kind], (counts.get(hotel[kind]) || 0) + 1);
  return [...counts].sort(([a], [b]) => a.localeCompare(b, "fa")).map(([name, count]) => ({ name, value: `${kind}:${name}`, count }));
}

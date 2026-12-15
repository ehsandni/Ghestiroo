import {matchesFilter, matchesAnyFilter} from "@/lib/checkbox-filters";
export type Money = { cash: number; down_payment: number; monthly_installment: number; months: number; upfront_extra: number; total: number };
export const INSTALLMENT_MONTHS = [3, 4, 6, 9] as const;
export type InstallmentMonths = (typeof INSTALLMENT_MONTHS)[number];
export const MAX_PASSENGERS = 20;
export const DEFAULT_MONTHS: InstallmentMonths = 6;
export type Place = { id: string; title: string; address: string; city_id: string; city: string; timezone: string; country: string; province?: string };
export type Band = { key: string; label: string; min_age: number; max_age: number; seat: "yes" | "no"; fare_bps: number; companion: "yes" | "no" };
export type BusScope = "domestic" | "international";
export const scopeLabels: Record<BusScope, string> = { domestic: "داخلی", international: "خارجی" };
export type BusOffer = {
  inquiry?: { amount?: number; currency: string; instant: number };
  interest_bps?: number;
  discovery_image?: string;
  featured?: boolean;
  id: string; revision: string; title: string; scope: BusScope;
  company: { id: string; title: string; image?: string }; vehicle: { id: string; title: string; model: string; grade: string } | null;
  origin: Place; destination: Place; boarding: { id: string; title: string; address: string } | null; alighting: { id: string; title: string; address: string } | null;
  departure: string; departure_date: string; arrival: string | null; arrival_approximate: boolean; duration_minutes: number | null;
  availability: "available" | "on_request" | "sold_out" | "closed"; capacity: number | null;
  inventory_mode: "manual" | "snapshot"; inventory_updated: string | null; inventory_until: string | null;
  layout: { columns: number; driver_column: number; seats: { number: string; row: number; column: number }[] } | null;
  seat_states: { number: string; status: "free" | "reserved" | "blocked" }[]; max_passengers: number;
  policy: { id: string; version: number; source: string; valid_until: string; terms: string; bands: Band[]; adult_age: number; max_dependents: number | null; seat_restrictions: string } | null;
  currency: string; unit_quote: Money | null; installment_quotes?: Record<string, Money | null>; extras: { key: string; label: string; amount: number; financed: "yes" | "no" }[];
  amenities: string[]; terms: Record<string, string>; stops: { place: string; note: string }[];
};
export type BusContent = { id: string; title: string; scope?: BusScope | "all" | ""; section: "intro" | "destination" | "guide" | "faq"; body: string; city: string; image: string; alt: string };
export type BusCatalog = { offers: BusOffer[]; content: BusContent[] };
export type Passenger = { first_name: string; last_name: string; birth_date: string; nationality: string; document_type: "national_id" | "passport" | "residence"; document_number: string; expiry: string; needs_seat: boolean };
export type GroupQuote = { return_quote?: GroupQuote; revision: string; token: string; currency: string; months: InstallmentMonths; travelers: number; seats: number; money: Money | null; inquiry: boolean; lines: { index: number; label: string; needs_seat: boolean; cash: number | null }[]; extras: BusOffer["extras"] };
export type Filters = { trip: "one-way" | "round"; return_date: string; outbound: string; scope: BusScope; months: string; origin: string; destination: string; destinationText: string; date: string; company: string; terminalFrom: string; terminalTo: string; vehicle: string; grade: string; time: string; amenity: string; budget: string; availability: string; sort: string; travelers: string };
export const availabilityLabels = { available: "قابل درخواست", on_request: "نیازمند استعلام", sold_out: "تکمیل ظرفیت", closed: "بسته" };
export const termLabels: Record<string, string> = { baggage: "بار و اضافه‌بار", prohibited: "اقلام ممنوع", attendance: "حضور و مدارک", refund: "استرداد بلیط", change: "تغییر سفر", no_show: "عدم حضور", cancellation: "لغو توسط شرکت", international_terms: "سفر خارجی", description: "توضیحات", border_note: "عبور از مرز" };
export const normalize = (s: string) => s.normalize("NFKC").replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s\u200c\u200d]+/g, "").toLocaleLowerCase("fa");
export const digits = (s: string) => s.replace(/[۰-۹٠-٩]/g, c => String(c.charCodeAt(0) - (c.charCodeAt(0) >= 1776 ? 1776 : 1632)));
export function installmentMonths(value: string): InstallmentMonths {
  const months = Number(digits(value));
  return INSTALLMENT_MONTHS.includes(months as InstallmentMonths) ? months as InstallmentMonths : DEFAULT_MONTHS;
}
export function quoteForMonths(offer: BusOffer, months: number): Money | null {
  const quote = offer.installment_quotes ? offer.installment_quotes[String(months)] : offer.unit_quote;
  return quote?.months === months ? quote : null;
}
export const money = (value: number, currency: string) => `${value.toLocaleString("fa-IR")} ${{ IRT: "تومان", USD: "دلار", EUR: "یورو" }[currency] || currency}`;
export const dateLabel = (iso: string, zone = "Asia/Tehran") => new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeZone: zone }).format(new Date(iso.length === 10 ? iso+"T12:00:00Z" : iso));
export const timeLabel = (iso: string, zone: string) => new Intl.DateTimeFormat("fa-IR", { hour: "2-digit", minute: "2-digit", timeZone: zone }).format(new Date(iso));
export const localDay = (iso: string, zone: string) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: zone }).format(new Date(iso));
export function validDate(value: string) { return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value; }
export function initialFilters(values: Record<string, string> = {}): Filters {
  const budget = digits(values.budget || "");
  return { trip: values.trip === "round" ? "round" : "one-way", return_date: values.trip === "round" ? values.return_date || "" : "", outbound: values.trip === "round" ? values.outbound || "" : "", months: String(installmentMonths(values.months || "")), scope: values.scope === "international" ? "international" : "domestic", origin: values.origin || "", destination: values.destination || "", destinationText: values.destination ? "" : (values.destinationText || "").trim().slice(0, 120), date: validDate(values.date || "") ? values.date : "", company: values.company || "", terminalFrom: values.terminalFrom || "", terminalTo: values.terminalTo || "", vehicle: values.vehicle || "", grade: values.grade || "", time: values.time || "", amenity: values.amenity || "", budget: /^\d{1,13}$/.test(budget) ? budget : "", availability: values.availability || "", sort: values.sort || "departure", travelers: String(passengerCount(values.travelers || "")) };
}
export function busSearchHref(scope: BusScope, destinationText: string, travelers: number) {
  const query = new URLSearchParams({ scope, travelers: String(travelers) });
  if (destinationText.trim()) query.set("destinationText", destinationText.trim().slice(0, 120));
  return `/buses?${query}`;
}
export function switchScope(filters: Filters, scope: BusScope): Filters {
  if (filters.scope === scope) return filters;
  return initialFilters({ scope, date: filters.date, travelers: filters.travelers, months: filters.months, trip: filters.trip, return_date: filters.return_date });
}
export function contentForScope(content: BusContent[], scope: BusScope) {
  return content.filter(item => !item.scope || item.scope === "all" || item.scope === scope);
}
export function matchesPlace(place: Place, key: string) { return !key || key === "city:"+place.city_id || key === "terminal:"+place.id; }
export function placeOptions(offers: BusOffer[], side: "origin" | "destination") {
  const options = new Map<string, { id: string; label: string; hint: string }>();
  for (const offer of offers) {
    const p = offer[side];
    options.set("city:"+p.city_id, { id: "city:"+p.city_id, label: p.city, hint: "همه پایانه‌های معتبر شهر" });
    options.set("terminal:"+p.id, { id: "terminal:"+p.id, label: p.city+"، "+p.title, hint: "فقط این پایانه" });
  }
  return [...options.values()];
}
export function restoreFilters(values: Record<string, string>, offers: BusOffer[]): Filters {
  const filters = initialFilters(values);
  if (!filters.destinationText) return filters;
  const choices = placeOptions(offers.filter(o => o.scope === filters.scope && matchesPlace(o.origin, filters.origin)), "destination");
  const matches = choices.filter(option => normalize(option.label) === normalize(filters.destinationText));
  // Only an unambiguous catalog match may become a stable place identifier.
  return matches.length === 1 ? { ...filters, destination: matches[0].id, destinationText: "" } : filters;
}
export function matchesRoute(offer: BusOffer, filters: Filters) {
  const destination = offer.destination;
  return offer.scope === filters.scope && matchesPlace(offer.origin, filters.origin) && matchesPlace(destination, filters.destination)
    && (!filters.destinationText || normalize(`${destination.city} ${destination.title}`).includes(normalize(filters.destinationText)))
    && (!filters.date || offer.departure_date === filters.date);
}
export function comparisonCurrency(offers: BusOffer[]) {
  const values = new Set(offers.map(o => o.currency));
  return values.size === 1 ? [...values][0] : null;
}
export function filterOffers(offers: BusOffer[], f: Filters) {
  const scoped = offers.filter(o => matchesRoute(o, f));
  const currency = comparisonCurrency(scoped);
  const found = scoped.filter(o => {
    const quote = quoteForMonths(o, Number(f.months));
    const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: o.origin.timezone }).format(new Date(o.departure)));
    return matchesFilter(f.company, o.company.id) && matchesFilter(f.terminalFrom, o.origin.id) && matchesFilter(f.terminalTo, o.destination.id) && matchesFilter(f.vehicle, o.vehicle?.id || "") && matchesFilter(f.grade, o.vehicle?.grade || "") && matchesAnyFilter(f.amenity, o.amenities) && matchesFilter(f.time, String(Math.floor(hour/6))) && matchesFilter(f.availability, o.availability) && (!f.budget || !currency || (quote && quote.monthly_installment <= Number(digits(f.budget))));
  });
  const value = (o: BusOffer) => f.sort === "duration" ? o.duration_minutes : currency && f.sort === "monthly" ? quoteForMonths(o, Number(f.months))?.monthly_installment : currency && f.sort === "total" ? quoteForMonths(o, Number(f.months))?.total : Date.parse(o.departure);
  return found.sort((a,b) => (value(a) ?? Infinity) - (value(b) ?? Infinity) || a.id.localeCompare(b.id));
}
export const blankPassenger = (scope: string): Passenger => ({ first_name: "", last_name: "", birth_date: "", nationality: "IR", document_type: scope === "international" ? "passport" : "national_id", document_number: "", expiry: "", needs_seat: true });

export function passengerCount(value: string): number {
  const count = Number(digits(value));
  return Number.isInteger(count) ? Math.min(MAX_PASSENGERS, Math.max(1, count)) : 1;
}
export function compatibleReturn(outbound: BusOffer, back: BusOffer): boolean {
  return outbound.id !== back.id && outbound.scope === back.scope
    && outbound.destination.city_id === back.origin.city_id && outbound.origin.city_id === back.destination.city_id
    && Date.parse(back.departure) > Date.parse(outbound.arrival || outbound.departure);
}
export function returnFilters(filters: Filters, outbound: BusOffer): Filters {
  return { ...filters, origin: "city:" + outbound.destination.city_id, destination: "city:" + outbound.origin.city_id,
    destinationText: "", date: filters.return_date };
}
export function searchError(filters: Filters, today: string, optional: { origin?: boolean; destination?: boolean; departure?: boolean; return_date?: boolean } = {}): string {
  if ((!optional.origin && !filters.origin) || (!optional.destination && !filters.destination)) return "شهر یا پایانه معتبر مبدأ و مقصد را انتخاب کنید.";
  if (filters.origin && filters.origin === filters.destination) return "مبدأ و مقصد باید متفاوت باشند.";
  if (filters.date && (!validDate(filters.date) || filters.date < today)) return "تاریخ رفت معتبر و از امروز به بعد باشد.";
  if (filters.trip === "round" && ((!optional.departure && !validDate(filters.date)) || (!optional.return_date && !validDate(filters.return_date)) || (filters.date && filters.return_date && filters.return_date < filters.date))) return "تاریخ رفت و برگشت را انتخاب کنید؛ برگشت نباید قبل از رفت باشد.";
  return "";
}

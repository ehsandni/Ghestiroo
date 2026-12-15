import type { PublishedCatalog, PublishedRecord } from "@/lib/public-catalog";
import { readTourRooms, encodeTourRooms } from "@/lib/tour-search-rooms";
import { componentSchema, type MoneyComponent } from "@/lib/dated-tour";
import type { MonthlyPeriod } from "./avina-tour-model";

export type Scope = "domestic" | "international";
export type Currency = "IRT" | "USD" | "EUR";
export type Query = Record<string, string | string[] | undefined>;
export const currencies: Record<Currency, string> = { IRT: "تومان", USD: "دلار", EUR: "یورو" };
export const transports: Record<string, string> = { flight: "هوایی", train: "قطار", bus: "اتوبوس", own: "وسیله شخصی", mixed: "ترکیبی" };
export const boards: Record<string, string> = { RO: "بدون وعده غذایی", BB: "صبحانه", HB: "صبحانه و یک وعده", FB: "سه وعده", ALL: "ALL", UALL: "UALL" };
export type Payment = { total: number; down: number; monthly: number; cashPrice?: number; currency: Currency; basis: string; validUntil: string };
type TourDeparture = { date: string; returnDate: string; availability: string; capacity?: number };
export type AvinaSearchPeriod = {
  id?: string;
  departure?: TourDeparture;
  monthly?: MonthlyPeriod;
  destination: string;
  origin: string;
  carriers: string[];
  hotels: { stars: string; board: string }[];
  currencies: string[];
  samplePrice?: boolean;
  startingPrice?: MoneyComponent[];
  days: number;
  transport: string;
};
export type TourItem = {
  id: string; title: string; scope: Scope; destination: string; country: string; province?: string; origin: string;
  englishName?: string;
  summary: string; showCardSummary?: boolean; body: string; image: string; discoveryImage?: string; alt: string; gallery: string[];
  days: number; nights: number; stars: string; tourRating?: number; board: string; carrier: string; carrierLogo?: string; periodLogo?: string; samplePrice?: boolean; transport: string;
  direct: boolean; featured: boolean; payment: Payment | null; sample?: boolean; nativePrice?: MoneyComponent[];
  departures: TourDeparture[];
  itinerary: { title: string; city: string; body: string; days: number; nights?: number }[];
  hotels: string[]; services: string[]; documents: string; terms: string; refund: string;
  custom: { label: string; value: string }[];
  avina?: { preview: boolean; periods: AvinaSearchPeriod[] };
};
export type ContentSection = {
  id: string; title: string; scope: string; section: string; summary: string; body: string;
  image: string; alt: string; eyebrow: string; entries: { title: string; body: string }[];
  link: string; linkLabel: string; searchTitle: string; resultsTitle: string; emptyTitle: string; emptyBody: string;
};
export function text(value: unknown) { return typeof value === "string" ? value.trim() : ""; }
function amount(value: unknown) { return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 9_000_000_000_000 ? value : 0; }
export function rows(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((row): row is Record<string, unknown> => !!row && typeof row === "object" && !Array.isArray(row)) : [];
}
export function media(value: unknown) { const id = text(value); return /^[a-f0-9]{32}$/.test(id) ? `/api/catalog/media/${id}` : ""; }
export function localLink(value: unknown) { const link = text(value); return /^\/(?!\/)/.test(link) && !/[\\\s\u0000-\u001f]/.test(link) ? link : ""; }
export function dateValue(value: unknown) {
  const day = text(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
  const time = new Date(`${day}T12:00:00Z`);
  return !Number.isNaN(time.getTime()) && time.toISOString().slice(0, 10) === day ? day : "";
}
export function todayInTehran() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
export function monthlyAllowed(day: string, period: MonthlyPeriod) {
  if (!dateValue(day)) return false;
  const calendar = period.calendar === "PERSIAN" ? "persian" : "gregory";
  const month = new Intl.DateTimeFormat("en-u-ca-" + calendar, { month: "numeric", timeZone: "UTC" }).format(new Date(day + "T12:00:00Z"));
  return period.months.includes(Number(month));
}

function monthlyMatches(periods: MonthlyPeriod[], from: string, until: string) {
  if (!periods.length) return false;
  if (!until && !from) return true;
  const min = from || todayInTehran();
  const end = until || min;
  const date = new Date(min + "T12:00:00Z");
  for (let index = 0; index < 367; index++) {
    const day = date.toISOString().slice(0, 10);
    if (day > end) break;
    if (periods.some(period => monthlyAllowed(day, period))) return true;
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return false;
}
export function persianDate(day: string) { return dateValue(day) ? new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "Asia/Tehran" }).format(new Date(`${day}T12:00:00Z`)) : "زمان سفر با هماهنگی"; }
export function money(value: number, currency: Currency) { return `${value.toLocaleString("fa-IR")} ${currencies[currency]}`; }
export function paymentFor(record: PublishedRecord, today: string): Payment | null {
  const d = record.details;
  const allowed = d.scope === "domestic" ? ["IRT"] : ["USD", "EUR"];
  if (d.price_mode === "configurable") {
    const plan = d.starting_plan;
    if (!plan || typeof plan !== "object" || Array.isArray(plan) || !allowed.includes(record.currency)) return null;
    const p = plan as Record<string, unknown>;
    const down = amount(p.down_payment), monthly = amount(p.monthly_installment), total = amount(p.price);
    const validUntil = dateValue(d.price_valid_until);
    if (!down || !monthly || !total || total !== down + 12 * monthly || !validUntil || validUntil < today || !text(d.price_basis)) return null;
    return { down, monthly, total, cashPrice: amount(p.cash_price) || undefined, currency: record.currency as Currency, basis: text(d.price_basis), validUntil };
  }
  if (d.price_mode !== "installments" || d.installment_months !== 12 || !allowed.includes(record.currency)) return null;
  const down = amount(d.down_payment), monthly = amount(d.monthly_payment), total = amount(record.price);
  const validUntil = dateValue(d.price_valid_until);
  if (!down || !monthly || !total || total !== down + 12 * monthly || !validUntil || validUntil < today || !text(d.price_basis)) return null;
  return { down, monthly, total, currency: record.currency as Currency, basis: text(d.price_basis), validUntil };
}
export function normalizeTours<T extends Pick<PublishedRecord, "id" | "title" | "details">>(catalog: PublishedCatalog, related: T[], today: string): TourItem[] {
  const names = new Map(related.map((item) => [item.id, item.title]));
  const logos = new Map(related.map(item => [item.id, media(item.details.image)]));
  const name = (value: unknown) => names.get(text(value)) || "";
  return catalog.items.flatMap((record) => {
    const d = record.details;
    if (d.scope !== "domestic" && d.scope !== "international") return [];
    const departures = rows(d.departures).flatMap((row) => {
      const date = dateValue(row.departure), deadline = dateValue(row.booking_deadline);
      if (!date || date < today || deadline && deadline < today || ["closed", "sold_out"].includes(text(row.availability))) return [];
      return [{ date, returnDate: dateValue(row.return_date), availability: text(row.availability), capacity: amount(row.capacity) }];
    }).sort((a, b) => a.date.localeCompare(b.date));
    const custom = catalog.fields.filter((f) => f.custom).flatMap((field) => {
      const value = d[field.key];
      if (value === undefined || value === null || value === "" || typeof value === "object") return [];
      const display = field.options.find(([key]) => key === String(value))?.[1]
        ?? (typeof value === "boolean" ? value ? "بله" : "خیر" : typeof value === "number" ? value.toLocaleString("fa-IR") : String(value));
      return [{ label: field.label, value: display }];
    });
    return [{ id: record.id, title: record.title, englishName: text(d.english_name) || text(d.latin_title), scope: d.scope, destination: name(d.destination), country: name(d.country), province: text(d.province), origin: text(d.origin),
      summary: text(d.summary), showCardSummary: d.show_card_summary === true, body: text(d.body), image: media(d.image), discoveryImage: media(d.discovery_image), alt: text(d.alt),
      gallery: Array.isArray(d.gallery) ? d.gallery.map(media).filter(Boolean) : [],
      days: amount(d.duration), nights: amount(d.nights), stars: text(d.hotel_stars), tourRating: /^[1-5]$/.test(String(d.tour_rating)) ? Number(d.tour_rating) : 0, board: text(d.board), carrier: name(d.airline), periodLogo: logos.get(text(d.airline)), transport: text(d.transport),
      direct: d.direct_flight === true, featured: d.featured === true, payment: paymentFor(record, today), nativePrice: componentSchema.array().max(4).safeParse(d.dated_starting_price).success ? d.dated_starting_price as MoneyComponent[] : [], departures,
      itinerary: rows(d.itinerary).map((row) => ({ title: text(row.title), city: name(row.stay_destination) || text(row.city), body: text(row.body), days: amount(row.days), nights: amount(row.nights) })),
      hotels: Array.isArray(d.hotels) ? d.hotels.map(name).filter(Boolean) : [], services: text(d.services).split(/\r?\n/).filter(Boolean),
      documents: [text(d.documents), text(d.passport_notes), text(d.entry_requirements)].filter(Boolean).join("\n\n"),
      terms: text(d.installment_terms), refund: text(d.refund_rules), custom }];
  });
}
export function normalizeContent(items: PublishedRecord[]): ContentSection[] {
  return items.map(({ id, title, details: d }) => ({ id, title, scope: text(d.scope) || "all", section: text(d.section) || "article",
    summary: text(d.summary), body: text(d.body), image: media(d.image), alt: text(d.alt), eyebrow: text(d.eyebrow),
    entries: rows(d.entries).map((row) => ({ title: text(row.title), body: text(row.body) })).filter((row) => row.title && row.body),
    link: localLink(d.link), linkLabel: text(d.link_label), searchTitle: text(d.search_title), resultsTitle: text(d.results_title), emptyTitle: text(d.empty_title), emptyBody: text(d.empty_body) }));
}
export function normalizePersian(value: string) { return value.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\u200c\u200e\u200f]/g, " ").replace(/\s+/g, " ").trim().toLowerCase(); }
function queryNumber(value: string) {
  const normalized = value.replace(/[۰-۹]/g, (n) => String(n.charCodeAt(0) - 1776)).replace(/[٠-٩]/g, (n) => String(n.charCodeAt(0) - 1632)).replace(/[,٬\s]/g, "");
  if (!value) return 0;
  return /^\d{1,13}$/.test(normalized) && Number(normalized) <= 9_000_000_000_000 ? Number(normalized) : -1;
}
export function filtersFrom(query: Query) {
  const get = (key: string) => typeof query[key] === "string" ? query[key].slice(0, 160).trim() : "";
  const type = get("type") || get("scope");
  const scope: Scope | "all" = type === "domestic" || type === "international" ? type : "all";
  const currency = scope === "domestic" ? get("currency") === "IRT" ? "IRT" : "" : ["USD", "EUR"].includes(get("currency")) ? get("currency") : (scope === "all" || get("region").startsWith("country:")) && get("currency") === "IRT" ? "IRT" : "";
  const sort = ["recommended", "departure", "monthly", "total", "price-low", "price-high", "shortest"].includes(get("sort")) ? get("sort") : "recommended";
  const travelers = Math.max(1, Math.min(9, queryNumber(get("travelers")) || 1));
  const rooms = readTourRooms(get("tour_rooms"), travelers);
  return { type: scope, destination: get("destination"), origin: get("origin"), date: dateValue(get("date")), until: dateValue(get("until")),
    child_ages: get("child_ages"),
    children_under_six: Math.max(0,queryNumber(get("children_under_six"))),
    children_six_to_eleven: Math.max(0,queryNumber(get("children_six_to_eleven"))),
    infants: Math.max(0,queryNumber(get("infants"))),
    currency, budget: queryNumber(get("budget")), downBudget: queryNumber(get("downBudget")), travelers, tour_rooms: rooms ? encodeTourRooms(rooms) : "",
    available: ["1", "true"].includes(get("available")), priced: ["1", "true"].includes(get("priced")), installments: get("installments") === "1",
    stars: /^[1-5]$/.test(get("stars")) ? get("stars") : "", board: Object.hasOwn(boards, get("board")) ? get("board") : "",
    carrier: get("carrier"), transport: Object.hasOwn(transports, get("transport")) ? get("transport") : "", duration: ["short", "week", "long"].includes(get("duration")) ? get("duration") : "",
    featured: ["1", "true"].includes(get("featured")), direct: ["1", "true"].includes(get("direct")), sort, page: Math.max(1, Math.min(10000, queryNumber(get("page")) || 1)) };
}
export type Filters = ReturnType<typeof filtersFrom>;
export function tourUrl(filters: Filters, changes: Partial<Filters> = {}) {
  const next = { ...filters, ...changes }, params = new URLSearchParams();
  for (const [key, value] of Object.entries(next)) {
    if (!value || key === "type" && value === "all" || key === "sort" && value === "recommended" || ["page", "travelers"].includes(key) && value === 1) continue;
    params.set(key, value === true ? "1" : String(value));
  }
  return `/tours${params.size ? `?${params}` : ""}`;
}
export function selectTours(items: TourItem[], filters: Filters, pageSize = 9, priceUnit: string = filters.currency) {
  const issues: string[] = [];
  const numericSort = ["monthly", "total", "price-low", "price-high"].includes(filters.sort);
  if (filters.budget < 0) issues.push("سقف قسط ماهانه باید عدد صحیح و نامنفی باشد.");
  if (filters.downBudget < 0) issues.push("سقف پیش‌پرداخت باید عدد صحیح و نامنفی باشد.");
  if ((filters.budget > 0 || filters.downBudget > 0) && !filters.currency || numericSort && !priceUnit) issues.push("برای فیلتر یا مرتب‌سازی مبلغ، واحد پول را انتخاب کنید.");
  if (filters.date && filters.until && filters.until < filters.date) issues.push("پایان بازه سفر باید بعد از شروع آن باشد.");
  const scopeItems = items.filter((item) => filters.type === "all" || item.scope === filters.type);
  const eligibleDepartures = (item: TourItem) => item.departures.filter((d) => (!filters.date || d.date >= filters.date) && (!filters.until || d.date <= filters.until)
    && (!d.capacity || d.availability === "on_request" || d.capacity >= filters.travelers));
  const found = issues.length ? [] : scopeItems.flatMap((item) => {
    if (filters.installments && !item.payment) return [];
    if (item.avina) return selectAvinaTour(item, item.avina.periods, filters);
    const departures = eligibleDepartures(item);
    const matches = matchText([item.title, item.destination, item.country].join(" "), filters.destination)
      && matchText(item.origin, filters.origin)
      && (!filters.featured || item.featured) && (!filters.direct || item.direct)
      && (!filters.stars || item.stars === filters.stars) && (!filters.board || item.board === filters.board)
      && (!filters.carrier || item.carrier === filters.carrier) && (!filters.transport || item.transport === filters.transport)
      && (!filters.currency || item.payment?.currency === filters.currency || !!item.nativePrice?.some(p=>p.currency===filters.currency))
      && (!filters.budget || !!item.payment && item.payment.monthly <= filters.budget)
      && (!filters.downBudget || !!item.payment && item.payment.down <= filters.downBudget)
      && (!filters.priced || !!item.payment || !!item.nativePrice?.length)
      && matchesDuration(item.days, filters.duration)
      && (!(filters.date || filters.until || filters.available || item.departures.length) || departures.length > 0);
    return matches ? [{ ...item, departures }] : [];
  });
  found.sort((a, b) => filters.sort === "monthly" ? (a.payment?.monthly ?? Infinity) - (b.payment?.monthly ?? Infinity)
    : filters.sort === "total" ? comparableTotal(a, filters.currency) - comparableTotal(b, filters.currency)
    : filters.sort === "price-low" || filters.sort === "price-high" ? compareStartingPrices(a, b, priceUnit, filters.sort === "price-high")
    : filters.sort === "shortest" ? (a.days || Infinity) - (b.days || Infinity)
    : filters.sort === "departure" ? (a.departures[0]?.date || "9999").localeCompare(b.departures[0]?.date || "9999") : Number(b.featured) - Number(a.featured));
  const pages = Math.max(1, Math.ceil(found.length / pageSize)), page = Math.min(filters.page, pages);
  return { scopeItems, items: found.slice((page - 1) * pageSize, page * pageSize), total: found.length, pages, page, issues };
}

function matchText(target: string, query: string) {
  return !query || normalizePersian(target).includes(normalizePersian(query));
}

function matchesDuration(days: number, filter: string) {
  return !filter || days > 0 && (filter === "short" ? days <= 4 : filter === "week" ? days >= 5 && days <= 8 : days >= 9);
}

function selectAvinaTour(item: TourItem, periods: AvinaSearchPeriod[], filters: Filters) {
  if (filters.featured || filters.direct || filters.budget || filters.downBudget) return [];
  const matched = periods.filter(period => {
    const date = period.departure;
    const withinDates = date
      ? (!filters.date || date.date >= filters.date) && (!filters.until || date.date <= filters.until)
      : period.monthly && monthlyMatches([period.monthly], filters.date, filters.until);
    return withinDates && matchText(period.destination, filters.destination)
      && matchText(period.origin, filters.origin)
      && (!filters.carrier || period.carriers.includes(filters.carrier))
      && (!filters.transport || filters.transport === period.transport)
      && (!filters.currency || period.currencies.includes(filters.currency))
      && (!filters.priced || period.currencies.length > 0)
      && matchesDuration(period.days, filters.duration)
      && (!(filters.stars || filters.board) || period.hotels.some(hotel =>
        (!filters.stars || hotel.stars === filters.stars) && (!filters.board || hotel.board === filters.board)))
      && (!filters.available || !!date && date.availability === "on_request" && (date.capacity == null || date.capacity >= filters.travelers));
  });
  if (!matched.length) return [];
  const starting = matched.find(period => !filters.currency || period.startingPrice?.some(part => part.currency === filters.currency));
  return [{ ...item, samplePrice: starting?.samplePrice, nativePrice: starting?.startingPrice ?? [],
    departures: matched.flatMap(period => period.departure ? [period.departure] : []) }];
}

function comparableTotal(item: TourItem, currency: string) {
  if (item.payment?.currency === currency) return item.payment.total;
  return item.nativePrice?.length === 1 && item.nativePrice[0].currency === currency
    ? Number(item.nativePrice[0].amount) : Infinity;
}

function compareStartingPrices(a: TourItem, b: TourItem, currency: string, descending: boolean) {
  const price = (item: TourItem) => {
    const part = item.nativePrice?.find(part => part.currency === currency);
    if (part) return Number(part.amount);
    if (item.payment?.currency === currency) return item.payment.cashPrice ?? item.payment.total;
    return descending ? -Infinity : Infinity;
  };
  return descending ? price(b) - price(a) : price(a) - price(b);
}

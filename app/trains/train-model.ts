import {matchesFilter, matchesAnyFilter} from "@/lib/checkbox-filters";
export type Counts = {
  adults: number;
  children: number;
  infants: number;
  infant_seats: number;
};
export const installmentMonths = [3, 4, 6, 9, 12] as const;
export function parseMonths(value: string | undefined, fallback = 6): number {
  return installmentMonths.some((n) => String(n) === value) ? Number(value) : fallback;
}
export type Money = {
  principal: number;
  upfront_extras: number;
  down_payment: number;
  monthly_installment: number;
  months: number;
  total: number;
  currency: string;
};
export type Station = {
  id: string;
  title: string;
  city: string;
  aliases: string;
  province?: string;
};
export type RailPolicy = {
  infant_months: number;
  child_months: number;
  companion_years: number;
  max_people: number;
  infants_per_companion: number;
  infant_seat: boolean;
  private_infant_seat: boolean;
  source: string;
  reviewed_on: string;
  body: string;
  finance_terms: string;
};
export type Extra = {
  code: string;
  title: string;
  amount: number;
  payment: "installments" | "upfront";
  conditions: string;
};
export type Offer = {
  inquiry?: { amount?: number; currency: string; instant: number };
  scope?: "domestic" | "international";
  country?: string;
  interest_bps?: number;
  discovery_image?: string;
  featured?: boolean;
  id: string;
  version: number;
  title: string;
  origin: Station;
  destination: Station;
  carrier: { id: string; title: string; image?: string };
  vehicle: {
    id: string;
    title: string;
    number: string;
    wagon: string;
    beds?: number;
    grade: string;
    amenities: string;
  };
  departure: string;
  time: string;
  arrival_date: string;
  arrival: string;
  duration_minutes: number;
  days: number;
  availability: "available" | "on_request" | "sold_out" | "closed";
  quota: string;
  capacity: number | null;
  private_compartment: boolean;
  policy: RailPolicy | null;
  adult_quote: Money | null;
  adult_quotes?: Record<string, Money>;
  fare_available: Record<keyof Counts, boolean>;
  extras: Extra[];
  stops: { station: string; time: string; description: string }[];
  catering: string;
  luggage: string;
  documents: string;
  station_rules: string;
  refund_rules: string;
  change_rules: string;
  body: string;
  image: string;
  alt: string;
  price_valid_until: string;
};
export type Content = {
  id: string;
  title: string;
  placement: string;
  summary: string;
  body: string;
  image: string;
  alt: string;
};
export type Catalog = {
  default_months: number;
  offers: Offer[];
  content: Content[];
  today: string;
  car_transport: boolean;
};
export type Journey = {
  months: number;
  legs: {
    offer: Offer;
    counts: Counts;
    groups: string[];
    seats: number;
    compartments: number;
    reserved_places: number;
    empty_places: number;
    cash: number;
    extras: Extra[];
    policy_id: string;
    policy_version: number;
  }[];
  quote: Money | null;
  inquiry: boolean;
  counts: Counts;
  private: boolean;
  age_verified: boolean;
  fingerprint: string;
};
export type Filters = {
  months: number;
  origin: string;
  destination: string;
  date: string;
  return_date: string;
  trip: string;
  quota: string;
  private: boolean;
  counts: Counts;
  carrier: string;
  wagon: string;
  beds: string;
  grade: string;
  amenity: string;
  departure_after: string;
  arrival_before: string;
  max_duration: string;
  budget: string;
  sort: string;
  outbound: string;
};
export const countKeys = [
  "adults",
  "children",
  "infants",
  "infant_seats",
] as const;
export const countLabels: Record<keyof Counts, string> = {
  adults: "بزرگسال",
  children: "کودک",
  infants: "نوزاد بدون جایگاه",
  infant_seats: "نوزاد با جایگاه",
};
export const stateLabels = {
  available: "قابل درخواست",
  on_request: "نیازمند استعلام",
  sold_out: "تکمیل ظرفیت",
  closed: "بسته",
};
export const quotaLabels: Record<string, string> = {
  general: "عمومی",
  women: "ویژه بانوان",
  men: "ویژه آقایان",
};
export const fa = (n: number) => n.toLocaleString("fa-IR");
export function wagonLabel(vehicle: Offer["vehicle"]) {
  if (vehicle.wagon === "saloon") return "واگن سالنی";
  return vehicle.beds ? `کوپه ${fa(vehicle.beds)} تخته` : vehicle.wagon ? "کوپه‌ای" : "";
}
export function durationLabel(minutes: number) {
  if (!minutes) return "سفر ریلی";
  return `${fa(Math.floor(minutes / 60))} ساعت${minutes % 60 ? ` و ${fa(minutes % 60)} دقیقه` : ""}`;
}
export const money = (n: number) => `${fa(n)} تومان`;
export const normalize = (s: string) =>
  s
    .replace(/ي|ى/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\s\u200c\u200d]+/g, "")
    .toLowerCase();
export function dateValid(s: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    !Number.isNaN(Date.parse(s)) &&
    new Date(`${s}T12:00:00Z`).toISOString().slice(0, 10) === s
  );
}
export const displayDate = (s: string) =>
  dateValid(s)
    ? new Intl.DateTimeFormat("fa-IR", {
        timeZone: "UTC",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date(`${s}T12:00:00Z`))
    : "انتخاب تاریخ";
export const countTotal = (c: Counts) =>
  countKeys.reduce((n, k) => n + c[k], 0);
export function parseCounts(q: Record<string, string>): Counts | null {
  const values = Object.fromEntries(
    countKeys.map((k) => [
      k,
      q[k] === undefined
        ? k === "adults"
          ? 1
          : 0
        : /^\d{1,2}$/.test(q[k])
          ? Number(q[k])
          : -1,
    ]),
  ) as Counts;
  return countKeys.every((k) => values[k] >= 0) &&
    countTotal(values) > 0 &&
    countTotal(values) <= 20
    ? values
    : null;
}
export function filtersFrom(q: Record<string, string>, defaultMonths = 6): Filters {
  return {
    months: parseMonths(q.months, defaultMonths),
    origin: q.origin || "",
    destination: q.destination || "",
    date: q.date || "",
    return_date: q.return_date || "",
    trip: q.trip === "round" ? "round" : "one",
    quota: q.quota === undefined ? "general" : q.quota,
    private: q.private === "1",
    counts: parseCounts(q) || {
      adults: 1,
      children: 0,
      infants: 0,
      infant_seats: 0,
    },
    carrier: q.carrier || "",
    wagon: q.wagon || "",
    beds: q.beds || "",
    grade: q.grade || "",
    amenity: q.amenity || "",
    departure_after: q.departure_after || "",
    arrival_before: q.arrival_before || "",
    max_duration: q.max_duration || "",
    budget: q.budget || "",
    sort: q.sort || "departure",
    outbound: q.outbound || "",
  };
}
export function queryFor(f: Filters) {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(f))
    if (k !== "counts" && v !== "" && v !== false)
      query.set(k, k === "private" ? "1" : String(v));
  for (const k of countKeys) query.set(k, String(f.counts[k]));
  return query;
}
export function searchError(f: Filters, today: string, optional: { return_date?: boolean } = {}) {
  if (f.origin && f.origin === f.destination)
    return "مبدأ و مقصد باید متفاوت باشند.";
  if (f.date && (!dateValid(f.date) || f.date < today))
    return "تاریخ رفت معتبر و از امروز به بعد باشد.";
  if (
    f.trip === "round" &&
    ((!optional.return_date && !dateValid(f.return_date)) || (f.return_date && f.return_date < (f.date || today)))
  )
    return "تاریخ برگشت معتبر و پس از تاریخ رفت باشد.";
  return "";
}
export function offerForPassengers(o: Offer, counts: Counts, privateCompartment: boolean): Offer {
  if (o.availability !== "available") return o;
  const actual = { ...counts };
  if (privateCompartment && o.policy?.private_infant_seat) {
    actual.infant_seats += actual.infants;
    actual.infants = 0;
  }
  const missingFare = countKeys.some((key) => actual[key] > 0 && !o.fare_available?.[key]);
  return missingFare ? { ...o, availability: "on_request", adult_quote: null } : o;
}
export function filterOffers(offers: Offer[], f: Filters) {
  const outbound = offers.find((o) => o.id === f.outbound && !o.inquiry);
  const returning = f.trip === "round" && Boolean(outbound);
  const items = offers.map((o) => offerForPassengers(offerForMonths(o, f.months), f.counts, f.private)).filter(
    (o) =>
      (returning ? o.origin.id === outbound!.destination.id : !f.origin || o.origin.id === f.origin) &&
      (returning ? o.destination.id === outbound!.origin.id : !f.destination || o.destination.id === f.destination) &&
      (!(returning ? f.return_date : f.date) ||
        o.departure === (returning ? f.return_date : f.date)) &&
      (!returning ||
        `${o.departure}T${o.time}` >
          `${outbound!.arrival_date}T${outbound!.arrival}`) &&
      (!f.quota || o.quota === f.quota) &&
      (!f.private || o.private_compartment) &&
      matchesFilter(f.carrier, o.carrier.id) &&
      matchesFilter(f.wagon, o.vehicle.wagon) &&
      matchesFilter(f.beds, String(o.vehicle.beds)) &&
      matchesFilter(f.grade, o.vehicle.grade) &&
      matchesAnyFilter(f.amenity, (o.vehicle.amenities || "").split("\n")) &&
      (!f.departure_after || o.time >= f.departure_after) &&
      (!f.arrival_before || (o.arrival && o.arrival <= f.arrival_before)) &&
      (!f.max_duration || (o.duration_minutes > 0 && o.duration_minutes <= Number(f.max_duration))) &&
      (!f.budget ||
        (o.adult_quote &&
          o.adult_quote.monthly_installment <= Number(f.budget))),
  );
  return items.sort((a, b) =>
    f.sort === "duration"
      ? a.duration_minutes - b.duration_minutes
      : f.sort === "monthly"
        ? (a.adult_quote?.monthly_installment ?? Infinity) -
          (b.adult_quote?.monthly_installment ?? Infinity)
        : f.sort === "total"
          ? (a.adult_quote?.total ?? Infinity) -
            (b.adult_quote?.total ?? Infinity)
          : `${a.departure}T${a.time}`.localeCompare(
              `${b.departure}T${b.time}`,
            ),
  );
}

export function offerForMonths(o: Offer, months: number): Offer {
  const quote = o.adult_quotes?.[String(months)] ?? (o.adult_quote?.months === months ? o.adult_quote : null);
  return { ...o, adult_quote: quote, availability: o.availability === "available" && !quote ? "on_request" : o.availability };
}

import { searchFieldVisible, type SearchService, type SearchSettings, type SearchSurface } from "./search-boxes";

// Only search inputs are removed. Chosen services and checkout data have their own validation.
const fields: Partial<Record<SearchService, Record<string, string[]>>> = {
  tour: { origin: ["origin"], destination: ["destination", "region"], dates: ["date", "until"], passengers: ["travelers", "tour_rooms", "child_ages", "children_under_six", "children_six_to_eleven", "infants"], stars: ["stars"], board: ["board"], duration: ["duration"], transport: ["transport"], available: ["available"], priced: ["priced"], featured: ["featured"], direct: ["direct"] },
  flight: { origin: ["origin"], destination: ["destination", "region"], departure: ["departure", "date"], return_date: ["return_date"], passengers: ["adults", "children", "infants", "travelers"] },
  train: { origin: ["origin"], destination: ["destination", "region"], departure: ["date"], return_date: ["return_date"], passengers: ["adults", "children", "infants", "infant_seats"], quota: ["quota"], private: ["private"] },
  bus: { origin: ["origin"], destination: ["destination", "destinationText", "region"], departure: ["date"], return_date: ["return_date"], passengers: ["travelers"] },
  hotel: { destination: ["destination", "region"], checkin: ["date", "checkin"], checkout: ["until", "checkout"], guests: ["room_guests", "rooms", "travelers", "guests"] },
  visa: { country: ["country", "destination"], visa_type: ["visa_type"], query: ["query"] },
};
const advanced = ["stars", "board", "duration", "transport", "available", "priced", "featured", "direct"];
export type SearchPolicy = { surface: SearchSurface; settings: SearchSettings };
export function shown(policy: SearchPolicy, service: SearchService, field: string) {
  if (!policy.settings.enabled) return false;
  if (field === "swap" && ["flight", "train", "bus"].includes(service) && (!searchFieldVisible(policy.settings,policy.surface,service,"origin") || !searchFieldVisible(policy.settings,policy.surface,service,"destination"))) return false;
  return searchFieldVisible(policy.settings, policy.surface, service, field) && !(service === "tour" && advanced.includes(field) && !searchFieldVisible(policy.settings, policy.surface, service, "advanced"));
}
export function searchScope<T extends string>(policy: SearchPolicy, service: SearchService, value: T, choices: readonly T[]): T {
  const owner = policy.surface === "home" ? "home" : service;
  const visible = (scope: string) => searchFieldVisible(policy.settings, policy.surface, owner, `scope.${scope}`);
  return visible(value) ? value : choices.find(visible) || choices[0];
}
export function cleanSearchQuery(policy: SearchPolicy, service: SearchService, source: Record<string, string | string[] | undefined>): Record<string, string> {
  const query = Object.fromEntries(Object.entries(source).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  for (const [field, keys] of Object.entries(fields[service] || {})) if (!shown(policy, service, field)) for (const key of keys) delete query[key];
  if (service === "hotel") {
    if (!shown(policy, service, "guests")) { query.travelers = "1"; query.rooms = "1"; }
    if (!shown(policy, service, "checkin") || !shown(policy, service, "checkout")) query.partial_dates = "1";
  }
  if (service === "train" && !shown(policy, service, "quota")) query.quota = "";
  if (service === "tour") {
    query.type = searchScope(policy, service, query.type || query.scope || "all", policy.surface === "home" ? ["international", "domestic"] : ["all", "international", "domestic"]);
    delete query.scope;
  } else if (["flight", "hotel", "bus"].includes(service)) query.scope = searchScope(policy, service, query.scope === "international" ? "international" : "domestic", ["domestic", "international"]);
  if (["flight", "train", "bus"].includes(service)) {
    const key = service === "flight" ? "trip_type" : "trip", round = service === "flight" ? "round-trip" : "round", one = service === "train" ? "one" : "one-way";
    const selectedRound = query[key] === round;
    if (!shown(policy, service, selectedRound ? "trip.round" : "trip.one")) query[key] = shown(policy, service, selectedRound ? "trip.one" : "trip.round") ? selectedRound ? one : round : one;
    if (query[key] !== round) { delete query.return_date; delete query.outbound; }
  }
  return query;
}
export function cleanSearchHref(policy: SearchPolicy, service: SearchService, href: string) {
  const url = new URL(href, "http://search.local");
  const query = new URLSearchParams(cleanSearchQuery(policy, service, Object.fromEntries(url.searchParams)));
  return `${url.pathname}${query.size ? `?${query}` : ""}${url.hash}`;
}
export function cleanFlightValues<T extends { scope: "domestic" | "international"; origin: string; destination: string; departure: string; returnDate: string; tripType: "one-way" | "round-trip"; passengers: { adults: number; children: number; infants: number } }>(policy: SearchPolicy, value: T): T {
  const query = cleanSearchQuery(policy, "flight", { scope: value.scope, trip_type: value.tripType });
  return { ...value, scope: query.scope as T["scope"], tripType: (query.trip_type || value.tripType) as T["tripType"], origin: shown(policy,"flight","origin") ? value.origin : "", destination: shown(policy,"flight","destination") ? value.destination : "", departure: shown(policy,"flight","departure") ? value.departure : "", returnDate: shown(policy,"flight","return_date") && query.trip_type !== "one-way" ? value.returnDate : "", passengers: shown(policy,"flight","passengers") ? value.passengers : { adults: 1, children: 0, infants: 0 } };
}
export function cleanTrainValues<T extends { origin: string; destination: string; date: string; return_date: string; trip: string; quota: string; private: boolean; counts: { adults: number; children: number; infants: number; infant_seats: number } }>(policy: SearchPolicy, value: T): T {
  const query = cleanSearchQuery(policy, "train", { trip: value.trip });
  return { ...value, trip: query.trip || value.trip, origin: shown(policy,"train","origin") ? value.origin : "", destination: shown(policy,"train","destination") ? value.destination : "", date: shown(policy,"train","departure") ? value.date : "", return_date: shown(policy,"train","return_date") && query.trip !== "one" ? value.return_date : "", quota: shown(policy,"train","quota") ? value.quota : "", private: shown(policy,"train","private") && value.private, counts: shown(policy,"train","passengers") ? value.counts : { adults: 1, children: 0, infants: 0, infant_seats: 0 } };
}
export function cleanBusValues<T extends { scope: "domestic" | "international"; trip: string; origin: string; destination: string; destinationText: string; date: string; return_date: string; travelers: string }>(policy: SearchPolicy, value: T): T {
  const query = cleanSearchQuery(policy, "bus", { scope: value.scope, trip: value.trip });
  return { ...value, scope: query.scope as T["scope"], trip: query.trip || value.trip, origin: shown(policy,"bus","origin") ? value.origin : "", destination: shown(policy,"bus","destination") ? value.destination : "", destinationText: shown(policy,"bus","destination") ? value.destinationText : "", date: shown(policy,"bus","departure") ? value.date : "", return_date: shown(policy,"bus","return_date") && query.trip !== "one-way" ? value.return_date : "", travelers: shown(policy,"bus","passengers") ? value.travelers : "1" };
}
export function cleanHotelStay<T extends { checkin: string; checkout: string; guests: number; rooms: number; nights: number }>(policy: SearchPolicy, value: T): T {
  const checkin = shown(policy,"hotel","checkin") ? value.checkin : "", checkout = shown(policy,"hotel","checkout") ? value.checkout : "";
  return { ...value, checkin, checkout, nights: checkin && checkout ? value.nights : 1, ...(!shown(policy,"hotel","guests") ? { rooms: 1, guests: 1 } : {}) };
}

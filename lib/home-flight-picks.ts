import { normalizeFlightText, type FlightCurrency, type SearchFlightOffer, type FlightScope } from "./flights";
import type { TravelDirectory } from "./travel-discovery";
import { localInstant, type Clocks } from "./ticket-time";

export type FlightPickRoute = { destination: string; currency: FlightCurrency; priority: number };
export type FlightPickGroup = { id: string; origin: string; scope: FlightScope; priority: number; image: string; code: string; subtitle: string; footer: string; enabled: boolean; routes: FlightPickRoute[] };
export type FlightPickSettings = { version: number; groups: FlightPickGroup[] };
export type HomeFlightPick = { destination: string; currency: string; amount?: number; date?: string; href?: string; offerId?: string; detail?: string; image?: string; destinationCode?: string };
export type HomeFlightPickGroup = Omit<FlightPickGroup, "routes" | "enabled"> & { routes: HomeFlightPick[] };
export type HomeFlightPicks = { groups: HomeFlightPickGroup[] };

const place = (value: string) => normalizeFlightText(value).replace(/\s+/g, "");
function destinationImage(directory: TravelDirectory, name: string) {
  const destination = directory.cities.find(item => [item.name, item.englishName].some(candidate => candidate && place(candidate) === place(name)));
  return destination?.image || (["دبی", "dubai"].includes(place(name)) ? "/concepts/destination-dubai.webp" : "");
}

type PublishedFare = {
  id: string; origin: string; destination: string; scope: FlightScope; currency: string;
  amount: number; instant: number; code?: string;
};

/** A published route can populate the existing rail before any editorial groups are set.
 * Once a scope has settings, its ordering, disabled groups and unpriced slots are authoritative. */
export function homeRoutePicks<T extends PublishedFare>(
  settings: FlightPickSettings, fares: T[], scope: FlightScope, directory: TravelDirectory,
  present: (fare: T) => HomeFlightPick,
): HomeFlightPicks {
  const best = new Map<string, T>();
  const key = (fare: Pick<PublishedFare, "origin" | "destination" | "currency">) =>
    JSON.stringify([place(fare.origin), place(fare.destination), fare.currency]);
  for (const fare of fares) {
    if (fare.scope !== scope || !fare.origin.trim() || !fare.destination.trim() || !fare.currency) continue;
    const previous = best.get(key(fare));
    if (!previous || fare.amount < previous.amount || fare.amount === previous.amount && (
      fare.instant < previous.instant || fare.instant === previous.instant && fare.id < previous.id
    )) best.set(key(fare), fare);
  }
  const image = (origin: string) => directory.cities.find(city => place(city.name) === place(origin))?.image || "";
  const configured = settings.groups.filter(group => group.scope === scope);
  if (configured.length) {
    return { groups: configured.filter(group => group.enabled)
      .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id)).map(group => ({
        ...group, image: group.image ? `/api/catalog/media/${group.image}` : image(group.origin),
        routes: [...group.routes].sort((a, b) => a.priority - b.priority).map(route => {
          const fare = best.get(key({ origin: group.origin, ...route }));
          return { ...(fare ? present(fare) : {}), destination: route.destination, currency: route.currency };
        }),
      })) };
  }
  const groups = new Map<string, HomeFlightPickGroup>();
  for (const fare of best.values()) {
    const id = `route-${scope}-${place(fare.origin)}`;
    const group = groups.get(id) ?? { id, origin: fare.origin, scope, priority: groups.size + 1,
      image: image(fare.origin), code: fare.code || "", subtitle: "", footer: "", routes: [] as HomeFlightPick[] };
    group.routes.push(present(fare));
    groups.set(id, group);
  }
  return { groups: [...groups.values()] };
}

export function buildHomeFlightPicks(settings: FlightPickSettings, offers: SearchFlightOffer[], scope: FlightScope, directory: TravelDirectory, now = new Date()): HomeFlightPicks {
  const clocks: Clocks = new Map();
  const fares = offers.flatMap(offer => {
    if (offer.scope !== scope || offer.capacity <= 0) return [];
    const leg = offer.outbound;
    const instant = localInstant(leg.date, leg.time, leg.timezone || "Asia/Tehran", clocks);
    if (instant == null || instant <= now.getTime()) return [];
    const installment = "plans" in offer;
    if (installment && (offer.availability !== "available" || !Number.isSafeInteger(offer.cashPrice))) return [];
    const rate = installment ? offer.cashPrice! : Number(offer.amount);
    const amount = offer.currency === "IRR" ? rate / 10 : rate;
    if (!Number.isFinite(amount) || amount <= 0 || amount > Number.MAX_SAFE_INTEGER) return [];
    return [{ id: offer.id, origin: offer.origin, destination: offer.destination, code: offer.originCode, scope, amount, instant,
      currency: offer.currency === "IRR" ? "IRT" : offer.currency, offer }];
  });
  const result = homeRoutePicks(settings, fares, scope, directory, ({ offer, amount, currency }) => {
    const query = new URLSearchParams({ scope, origin: offer.origin, destination: offer.destination,
      departure: offer.outbound.date, trip_type: offer.tripType, adults: "1", children: "0", infants: "0",
      travelers: "1", results: "1", home_offer: offer.id, ...(offer.inbound ? { return_date: offer.inbound.date } : {}) });
    if ("plans" in offer) query.set("months", String(offer.plans.some(plan => plan.months === 6) ? 6 : offer.months));
    return { destination: offer.destination, currency, destinationCode: offer.destinationCode, amount, date: offer.outbound.date,
      offerId: offer.id, href: `/flights?${query}#flight-offer-${encodeURIComponent(offer.id)}` };
  });
  for (const group of result.groups) for (const route of group.routes) route.image = destinationImage(directory, route.destination);
  return result;
}

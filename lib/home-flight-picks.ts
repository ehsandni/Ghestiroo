import { normalizeFlightText, type FlightCurrency, type FlightOffer, type AvinaFlightOffer, type FlightScope } from "./flights";
import type { TravelDirectory } from "./travel-discovery";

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
export function buildHomeFlightPicks(settings: FlightPickSettings, offers: FlightOffer[], scope: FlightScope, directory: TravelDirectory, now = new Date()): HomeFlightPicks {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const part = (key: string) => parts.find(item => item.type === key)!.value;
  const today = `${part("year")}-${part("month")}-${part("day")}`, time = `${part("hour")}:${part("minute")}:${part("second")}`;
  const available = offers.filter(offer => offer.scope === scope && offer.availability === "available" && offer.capacity > 0
    && Number.isSafeInteger(offer.cashPrice) && offer.cashPrice! > 0
    && (offer.outbound.date > today || offer.outbound.date === today && /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(offer.outbound.time) && offer.outbound.time.padEnd(8, ":00") > time));
  return { groups: settings.groups.filter(group => group.enabled && group.scope === scope).sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id)).map(group => {
    const city = directory.cities.find(item => place(item.name) === place(group.origin));
    return { ...group, image: group.image ? `/api/catalog/media/${group.image}` : city?.image || "", routes: [...group.routes].sort((a, b) => a.priority - b.priority).map(route => {
      const best = available.filter(offer => place(offer.origin) === place(group.origin) && place(offer.destination) === place(route.destination) && offer.currency === route.currency)
        .sort((a, b) => a.cashPrice! - b.cashPrice! || `${a.outbound.date}T${a.outbound.time}`.localeCompare(`${b.outbound.date}T${b.outbound.time}`) || a.id.localeCompare(b.id))[0];
      const image = destinationImage(directory, route.destination);
      if (!best) return { destination: route.destination, currency: route.currency, image };
      const months = best.plans.some(plan => plan.months === 6) ? 6 : best.months;
      const query = new URLSearchParams({ scope, origin: best.origin, destination: best.destination, departure: best.outbound.date, trip_type: best.tripType,
        adults: "1", children: "0", infants: "0", travelers: "1", months: String(months), results: "1", home_offer: best.id, ...(best.inbound ? { return_date: best.inbound.date } : {}) });
      return { destination: route.destination, currency: route.currency, image, destinationCode: best.destinationCode, amount: best.cashPrice!, date: best.outbound.date, offerId: best.id, href: `/flights?${query}#flight-offer-${encodeURIComponent(best.id)}` };
    }) };
  }) };
}

// ERP publication is the selection: no second manual route configuration is needed.
export function addErpHomeFlightPicks(picks: HomeFlightPicks, offers: AvinaFlightOffer[], scope: FlightScope, directory: TravelDirectory, now = new Date()): HomeFlightPicks {
  const groups = picks.groups.map(group => ({ ...group, routes: group.routes.map(route => ({ ...route })) }));
  const available = offers.filter(offer => offer.scope === scope && offer.capacity > 0
    && offer.origin.trim() && offer.destination.trim()
    && Date.parse(`${offer.outbound.date}T${offer.outbound.time}+03:30`) > now.getTime());
  for (const offer of available) {
    if (!/^\d+(?:\.\d+)?$/.test(offer.amount)) continue;
    const amount = Number(offer.amount) / (offer.currency === "IRR" ? 10 : 1);
    if (!Number.isFinite(amount) || amount <= 0 || amount > Number.MAX_SAFE_INTEGER || !offer.currency) continue;
    const currency = offer.currency === "IRR" ? "IRT" : offer.currency;
    let group = groups.find(item => place(item.origin) === place(offer.origin));
    if (!group) {
      const city = directory.cities.find(item => place(item.name) === place(offer.origin));
      group = { id: `erp-${scope}-${place(offer.origin)}`, origin: offer.origin, scope,
        priority: groups.length + 1, image: city?.image || "", code: offer.originCode,
        subtitle: "", footer: "", routes: [] };
      groups.push(group);
    }
    const previous = group.routes.find(route => place(route.destination) === place(offer.destination) && route.currency === currency);
    if (previous?.amount && (previous.amount < amount || previous.amount === amount && (previous.date || "") <= offer.outbound.date)) continue;
    const query = new URLSearchParams({ scope, origin: offer.origin, destination: offer.destination,
      departure: offer.outbound.date, trip_type: offer.tripType, adults: "1", children: "0", infants: "0",
      travelers: "1", results: "1", home_offer: offer.id, ...(offer.inbound ? { return_date: offer.inbound.date } : {}) });
    const route: HomeFlightPick = { destination: offer.destination, currency, image: destinationImage(directory, offer.destination), destinationCode: offer.destinationCode, amount, date: offer.outbound.date,
      offerId: offer.id, href: `/flights?${query}#flight-offer-${encodeURIComponent(offer.id)}` };
    if (previous) group.routes[group.routes.indexOf(previous)] = route;
    else group.routes.push(route);
  }
  return { groups };
}

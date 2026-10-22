import { normalizeFlightText, type FlightCurrency, type FlightOffer, type FlightScope } from "./flights";
import type { TravelDirectory } from "./travel-discovery";

export type FlightPickRoute = { destination: string; currency: FlightCurrency; priority: number };
export type FlightPickGroup = { id: string; origin: string; scope: FlightScope; priority: number; image: string; code: string; subtitle: string; footer: string; enabled: boolean; routes: FlightPickRoute[] };
export type FlightPickSettings = { version: number; groups: FlightPickGroup[] };
export type HomeFlightPick = { destination: string; currency: FlightCurrency; amount?: number; date?: string; href?: string; offerId?: string; detail?: string };
export type HomeFlightPickGroup = Omit<FlightPickGroup, "routes" | "enabled"> & { routes: HomeFlightPick[] };
export type HomeFlightPicks = { groups: HomeFlightPickGroup[] };

const place = (value: string) => normalizeFlightText(value).replace(/\s+/g, "");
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
      if (!best) return { destination: route.destination, currency: route.currency };
      const months = best.plans.some(plan => plan.months === 6) ? 6 : best.months;
      const query = new URLSearchParams({ scope, origin: best.origin, destination: best.destination, departure: best.outbound.date, trip_type: best.tripType,
        adults: "1", children: "0", infants: "0", travelers: "1", months: String(months), results: "1", home_offer: best.id, ...(best.inbound ? { return_date: best.inbound.date } : {}) });
      return { destination: route.destination, currency: route.currency, amount: best.cashPrice!, date: best.outbound.date, offerId: best.id, href: `/flights?${query}#flight-offer-${encodeURIComponent(best.id)}` };
    }) };
  }) };
}

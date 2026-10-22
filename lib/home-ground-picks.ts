import type { Offer as TrainOffer } from "@/app/trains/train-model";
import type { BusOffer } from "@/app/buses/model";
import type { FlightScope, FlightCurrency } from "./flights";
import type { FlightPickSettings, HomeFlightPicks } from "./home-flight-picks";
import { normalizePlace, type TravelDirectory } from "./travel-discovery";

export type GroundService = "train" | "bus";
type Fare = {
  id: string; origin: string; destination: string; originId: string; destinationId: string;
  scope: FlightScope; currency: string; amount: number; date: string; instant: number;
  months: number; detail: string; quota?: string;
};
const priced = (value: number | undefined): value is number => Number.isSafeInteger(value) && value! > 0;

export function trainPickFares(offers: TrainOffer[], now = new Date()): Fare[] {
  return offers.flatMap(offer => {
    const quote = offer.adult_quotes?.["6"] || offer.adult_quote;
    const instant = Date.parse(`${offer.departure}T${offer.time}+03:30`);
    if (offer.availability !== "available" || !offer.capacity || offer.capacity < 1 || !priced(quote?.principal)
      || !Number.isFinite(instant) || instant <= now.getTime()) return [];
    const detail = [offer.vehicle.title, offer.vehicle.grade,
      offer.vehicle.wagon === "saloon" ? "سالنی" : offer.vehicle.beds ? `${offer.vehicle.beds.toLocaleString("fa-IR")} تخته` : ""].filter(Boolean).join(" · ");
    return [{ id: offer.id, origin: offer.origin.city, destination: offer.destination.city,
      originId: offer.origin.id, destinationId: offer.destination.id, scope: "domestic", currency: "IRT",
      amount: quote!.principal, date: offer.departure, instant, months: quote!.months, detail, quota: offer.quota }];
  });
}

export function busPickFares(offers: BusOffer[], now = new Date()): Fare[] {
  return offers.flatMap(offer => {
    const quote = offer.installment_quotes?.["6"] || offer.unit_quote;
    const instant = Date.parse(offer.departure);
    if (offer.availability !== "available" || !offer.capacity || offer.capacity < 1 || !priced(quote?.cash)
      || !Number.isFinite(instant) || instant <= now.getTime()
      || !offer.inventory_until || Date.parse(offer.inventory_until) <= now.getTime() || !Number.isFinite(Date.parse(offer.inventory_until))) return [];
    return [{ id: offer.id, origin: offer.origin.city, destination: offer.destination.city,
      originId: `terminal:${offer.origin.id}`, destinationId: `terminal:${offer.destination.id}`,
      scope: offer.scope, currency: offer.currency, amount: quote!.cash, date: offer.departure_date,
      instant, months: quote!.months, detail: `${offer.origin.title} ← ${offer.destination.title}` }];
  });
}

export function buildHomeGroundPicks(service: GroundService, settings: FlightPickSettings, fares: Fare[], scope: FlightScope, directory: TravelDirectory): HomeFlightPicks {
  return { groups: settings.groups.filter(group => group.enabled && group.scope === scope).sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id)).map(group => {
    const city = directory.cities.find(item => normalizePlace(item.name) === normalizePlace(group.origin));
    return { ...group, code: "", image: group.image ? `/api/catalog/media/${group.image}` : city?.image || "",
      routes: [...group.routes].sort((a, b) => a.priority - b.priority).map(route => {
        const best = fares.filter(fare => fare.scope === scope && fare.currency === route.currency
          && normalizePlace(fare.origin) === normalizePlace(group.origin) && normalizePlace(fare.destination) === normalizePlace(route.destination))
          .sort((a, b) => a.amount - b.amount || a.instant - b.instant || a.id.localeCompare(b.id))[0];
        if (!best) return { destination: route.destination, currency: route.currency };
        const query = new URLSearchParams({ scope, origin: best.originId, destination: best.destinationId, date: best.date,
          trip: service === "train" ? "one" : "one-way", months: String(best.months), results: "1", home_offer: best.id,
          ...(service === "train" ? { adults: "1", children: "0", infants: "0", infant_seats: "0", quota: best.quota || "general" } : { travelers: "1" }) });
        return { destination: route.destination, currency: best.currency as FlightCurrency, amount: best.amount, date: best.date,
          detail: best.detail, offerId: best.id, href: `/${service === "train" ? "trains" : "buses"}?${query}#${service}-offer-${encodeURIComponent(best.id)}` };
      }) };
  }) };
}

import type { Offer as TrainOffer } from "@/app/trains/train-model";
import type { BusOffer } from "@/app/buses/model";
import type { FlightScope } from "./flights";
import { homeRoutePicks, type FlightPickSettings, type HomeFlightPicks } from "./home-flight-picks";
import type { TravelDirectory } from "./travel-discovery";

export type GroundService = "train" | "bus";
type Fare = {
  id: string; origin: string; destination: string; originId: string; destinationId: string;
  scope: FlightScope; currency: string; amount: number; date: string; instant: number;
  months?: number; detail: string; quota?: string;
};
const priced = (value: number | undefined): value is number => Number.isSafeInteger(value) && value! > 0;

export function trainPickFares(offers: TrainOffer[], now = new Date()): Fare[] {
  return offers.flatMap(offer => {
    const quote = offer.adult_quotes?.["6"] || offer.adult_quote;
    const instant = offer.inquiry?.instant ?? Date.parse(`${offer.departure}T${offer.time}+03:30`);
    const amount = offer.inquiry?.amount ?? quote?.principal;
    if (!priced(amount) || !Number.isFinite(instant) || instant <= now.getTime()) return [];
    if (!offer.inquiry && (offer.availability !== "available" || !offer.capacity || offer.capacity < 1)) return [];
    const detail = [offer.vehicle.title, offer.vehicle.grade,
      offer.vehicle.wagon === "saloon" ? "سالنی" : offer.vehicle.beds ? `${offer.vehicle.beds.toLocaleString("fa-IR")} تخته` : ""].filter(Boolean).join(" · ");
    return [{ id: offer.id, origin: offer.origin.city, destination: offer.destination.city,
      originId: offer.origin.id, destinationId: offer.destination.id, scope: offer.scope ?? "domestic",
      currency: offer.inquiry?.currency ?? quote?.currency ?? "IRT", amount, date: offer.departure,
      instant, months: quote?.months, detail, quota: offer.quota }];
  });
}

export function busPickFares(offers: BusOffer[], now = new Date()): Fare[] {
  return offers.flatMap(offer => {
    const quote = offer.installment_quotes?.["6"] || offer.unit_quote;
    const instant = Date.parse(offer.departure);
    const amount = offer.inquiry?.amount ?? quote?.cash;
    if (!priced(amount) || !Number.isFinite(instant) || instant <= now.getTime()) return [];
    if (!offer.inquiry && (offer.availability !== "available" || !offer.capacity || offer.capacity < 1
      || !offer.inventory_until || !(Date.parse(offer.inventory_until) > now.getTime()))) return [];
    return [{ id: offer.id, origin: offer.origin.city, destination: offer.destination.city,
      originId: `terminal:${offer.origin.id}`, destinationId: `terminal:${offer.destination.id}`,
      scope: offer.scope, currency: offer.currency, amount, date: offer.departure_date,
      instant, months: quote?.months, detail: `${offer.origin.title} ← ${offer.destination.title}` }];
  });
}

export function buildHomeGroundPicks(service: GroundService, settings: FlightPickSettings, fares: Fare[], scope: FlightScope, directory: TravelDirectory): HomeFlightPicks {
  const result = homeRoutePicks(settings, fares, scope, directory, best => {
    const query = new URLSearchParams({ scope, origin: best.originId, destination: best.destinationId, date: best.date,
      trip: service === "train" ? "one" : "one-way", ...(best.months && { months: String(best.months) }), results: "1", home_offer: best.id,
      ...(service === "train" ? { adults: "1", children: "0", infants: "0", infant_seats: "0", quota: best.quota || "general" } : { travelers: "1" }) });
    return { destination: best.destination, currency: best.currency, amount: best.amount, date: best.date,
      detail: best.detail, offerId: best.id, href: `/${service === "train" ? "trains" : "buses"}?${query}#${service}-offer-${encodeURIComponent(best.id)}` };
  });
  return { groups: result.groups.map(group => ({ ...group, code: "" })) };
}

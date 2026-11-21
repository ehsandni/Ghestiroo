import "server-only";
import type { AvinaFlightLeg, AvinaFlightOffer } from "./flights";

type Airport = { name?: string; code?: string };
type CatalogLeg = {
  productId: string; offerId: string; origin: string; destination: string; originAirport: Airport;
  destinationAirport: Airport; carrier: string; logoHash: string | null; departure: string;
  arrival: string; number: string; cabin: string; baggage: string | null;
};
type CatalogFlight = {
  id: string; outbound: CatalogLeg; inbound: CatalogLeg | null;
  capacity: number; amount: string; currency: string; international: boolean;
};

const tehranClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const tehranDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
});
const cabinLabels: Record<string, string> = { ECONOMY: "اکونومی", BUSINESS: "بیزینس", FIRST: "فرست کلاس" };

function mapLeg(leg: CatalogLeg): AvinaFlightLeg {
  const departure = new Date(leg.departure);
  const arrival = new Date(leg.arrival);
  return {
    productId: leg.productId, offerId: leg.offerId, origin: leg.origin, destination: leg.destination,
    originCode: leg.originAirport.code || "", destinationCode: leg.destinationAirport.code || "",
    originAirport: leg.originAirport.name || "", destinationAirport: leg.destinationAirport.name || "",
    date: tehranDay.format(departure), arrivalDate: tehranDay.format(arrival),
    time: tehranClock.format(departure), arrival: tehranClock.format(arrival),
    number: leg.number, airline: leg.carrier, cabin: cabinLabels[leg.cabin] || "",
    logo: leg.logoHash ? `/api/v1/erp/airline-logos/${leg.logoHash}` : "",
    duration: Math.floor((arrival.getTime() - departure.getTime()) / 60_000),
    luggage: leg.baggage === null ? null : Number(leg.baggage),
  };
}

function mapOffer(item: CatalogFlight): AvinaFlightOffer {
  const outbound = mapLeg(item.outbound);
  return {
    id: item.id, source: "avina", title: `${outbound.origin} به ${outbound.destination}`,
    origin: outbound.origin, destination: outbound.destination, originCode: outbound.originCode,
    destinationCode: outbound.destinationCode, scope: item.international ? "international" : "domestic",
    tripType: item.inbound ? "round-trip" : "one-way", outbound, inbound: item.inbound ? mapLeg(item.inbound) : null,
    capacity: item.capacity, amount: item.amount, currency: item.currency, image: "",
  };
}

export async function readAvinaFlights(): Promise<AvinaFlightOffer[]> {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (process.env.AVINA_FLIGHT_SEARCH_ENABLED !== "true") return [];
  if (!origin) throw new Error("AVINA_FLIGHTS_UNAVAILABLE");
  const response = await fetch(new URL("/internal/avina/flights", origin), {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("AVINA_FLIGHTS_UNAVAILABLE");
  const { data } = await response.json() as { data: CatalogFlight[] };
  return data.map(mapOffer);
}

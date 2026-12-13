import "server-only";
import type { AvinaFlightLeg, AvinaFlightOffer } from "./flights";

import { mapLeg, type CatalogLeg } from "./avina-order-view";
type CatalogFlight = {
  id: string; outbound: CatalogLeg; inbound: CatalogLeg | null;
  capacity: number; amount: string; currency: string; international: boolean;
};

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

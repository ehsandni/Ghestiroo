import "server-only";
import { z } from "zod";
import type { AvinaFlightOffer } from "./flights";

import { mapLeg } from "./avina-order-view";

const name = z.string().trim().min(1);
const decimal = z.string().regex(/^\d{1,18}(?:\.\d{1,6})?$/);
const airport = z.object({ name: z.string().optional(), code: z.string().optional() }).nullish().transform(value => value ?? {});
const leg = z.object({
  productId: name, offerId: name, origin: name, destination: name, carrier: name,
  originAirport: airport, destinationAirport: airport, departure: name, arrival: name,
  number: z.string().catch(""), cabin: z.string().catch(""),
  logoHash: z.string().regex(/^[a-f0-9]{64}$/).nullable().catch(null), baggage: decimal.nullable().catch(null),
}).refine(value => Date.parse(value.arrival) > Date.parse(value.departure));
const catalogFlight = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/), outbound: leg, inbound: leg.nullable(),
  capacity: z.number().int().nonnegative(), amount: decimal, currency: z.string().regex(/^[A-Z]{3}$/), international: z.boolean(),
});
type CatalogFlight = z.infer<typeof catalogFlight>;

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
  const { data } = await response.json() as { data?: unknown };
  if (!Array.isArray(data)) throw new Error("AVINA_FLIGHTS_INVALID");
  const offers = new Map<string, AvinaFlightOffer>();
  for (const row of data) {
    const parsed = catalogFlight.safeParse(row);
    if (parsed.success && !offers.has(parsed.data.id)) offers.set(parsed.data.id, mapOffer(parsed.data));
  }
  if (data.length && !offers.size) throw new Error("AVINA_FLIGHTS_INVALID");
  return [...offers.values()];
}

import "server-only";
import { mergeTrainTickets, publishedGroundTickets } from "@/lib/ground-inventory";
import { flightToday } from "@/lib/flights";
import type { Catalog } from "./train-model";

async function schedules(): Promise<Catalog> {
  if (!process.env.ADMIN_API_ORIGIN)
    throw new Error("TRAIN_CATALOG_UNAVAILABLE");
  const response = await fetch(
    new URL("/internal/trains", process.env.ADMIN_API_ORIGIN),
    { cache: "no-store", signal: AbortSignal.timeout(8000) },
  );
  if (!response.ok) throw new Error("TRAIN_CATALOG_UNAVAILABLE");
  const data = await response.json() as Catalog;
  if (!Array.isArray(data?.offers)) throw new Error("TRAIN_CATALOG_INVALID");
  const offers = data.offers.filter(o => o?.id && o.origin?.city && o.destination?.city && o.carrier?.title
    && o.vehicle?.title && o.time && o.departure && Array.isArray(o.extras) && Array.isArray(o.stops));
  if (data.offers.length && !offers.length) throw new Error("TRAIN_CATALOG_INVALID");
  return { ...data, offers, content: Array.isArray(data.content) ? data.content : [] };
}

export async function readTrains(): Promise<Catalog> {
  const [catalog, tickets] = await Promise.all([
    schedules().catch(() => null), publishedGroundTickets("train").catch(() => null),
  ]);
  if (!catalog?.offers.length && !tickets?.length && (!catalog || !tickets)) throw new Error("TRAIN_CATALOG_UNAVAILABLE");
  const base = catalog ?? { offers: [], content: [], today: flightToday(), car_transport: false, default_months: 6 };
  return { ...base, offers: mergeTrainTickets(base.offers, tickets ?? []) };
}

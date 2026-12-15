import "server-only";
import { mergeBusTickets, publishedGroundTickets } from "@/lib/ground-inventory";
import { readEditorial } from "@/lib/editorial";
import type { BusCatalog, BusContent } from "./model";

async function schedules(): Promise<BusCatalog> {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) throw new Error("BUS_CATALOG_UNAVAILABLE");
  const response = await fetch(`${origin}/internal/buses/catalog`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("BUS_CATALOG_UNAVAILABLE");
  const data = await response.json() as BusCatalog;
  if (!Array.isArray(data?.offers)) throw new Error("BUS_CATALOG_INVALID");
  const offers = data.offers.filter(o => o?.id && o.origin?.city && o.destination?.city && o.company?.title
    && Number.isFinite(Date.parse(o.departure)) && Array.isArray(o.amenities) && Array.isArray(o.stops));
  if (data.offers.length && !offers.length) throw new Error("BUS_CATALOG_INVALID");
  return { offers, content: Array.isArray(data.content) ? data.content : [] };
}

export async function readBuses(): Promise<BusCatalog> {
  const [catalog, tickets, articles] = await Promise.all([
    schedules().catch(() => null), publishedGroundTickets("bus").catch(() => null), readEditorial("bus-content"),
  ]);
  if (!catalog?.offers.length && !tickets?.length && (!catalog || !tickets)) throw new Error("BUS_CATALOG_UNAVAILABLE");
  const content = new Map(catalog?.content.map(item => [item.id, item]));
  for (const { id, title, summary, body, alt, image } of articles) {
    if (!content.has(id)) content.set(id, { id, title, section: "guide", city: "", alt,
      image: image.split("/").pop() || "", body: [summary, body].filter(Boolean).join("\n") } satisfies BusContent);
  }
  return { offers: mergeBusTickets(catalog?.offers ?? [], tickets ?? []), content: [...content.values()] };
}

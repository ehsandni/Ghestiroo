import "server-only";
import type { BusCatalog } from "./model";
export async function readBuses(): Promise<BusCatalog> {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) throw new Error("BUS_CATALOG_UNAVAILABLE");
  const response = await fetch(`${origin}/internal/buses/catalog`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("BUS_CATALOG_UNAVAILABLE");
  return response.json() as Promise<BusCatalog>;
}

import "server-only";
import type { Catalog } from "./train-model";
export async function readTrains(): Promise<Catalog> {
  if (!process.env.ADMIN_API_ORIGIN)
    throw new Error("TRAIN_CATALOG_UNAVAILABLE");
  const response = await fetch(
    new URL("/internal/trains", process.env.ADMIN_API_ORIGIN),
    { cache: "no-store", signal: AbortSignal.timeout(8000) },
  );
  if (!response.ok) throw new Error("TRAIN_CATALOG_UNAVAILABLE");
  return response.json() as Promise<Catalog>;
}

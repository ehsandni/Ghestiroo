import "server-only";

export const publicCatalogKinds = ["hotels", "tours", "tickets", "visas", "destinations", "countries", "travel-regions", "airlines", "banners", "tour-content", "flight-content", "train-content", "bus-content", "hotel-content", "about", "articles", "guide", "faq", "terms", "links"] as const;
export type PublicCatalogKind = typeof publicCatalogKinds[number];
export type PublishedRecord = { id: string; version?: number; title: string; price: number; currency: string; details: Record<string, unknown> };
export type PublishedField = { key: string; label: string; type: string; options: [string, string][]; custom: boolean };
export type PublishedCatalog = { items: PublishedRecord[]; fields: PublishedField[]; flight_default_months?: number };

export async function readPublicCatalog(kind: PublicCatalogKind, scope = "", transport = "", view: "" | "listing" = "", recordId = "", relatedTo = ""): Promise<PublishedCatalog> {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) return { items: [], fields: [] };
  const url = new URL(`/internal/catalog/${kind}`, origin);
  if (scope) url.searchParams.set("scope", scope);
  if (transport) url.searchParams.set("transport", transport);
  if (view) url.searchParams.set("view", view);
  if (recordId) url.searchParams.set("record_id", recordId);
  if (relatedTo) url.searchParams.set("related_to", relatedTo);
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("CATALOG_UNAVAILABLE");
  return response.json() as Promise<PublishedCatalog>;
}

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
  const data = await response.json() as PublishedCatalog;
  if (!Array.isArray(data?.items)) throw new Error("CATALOG_INVALID");
  const items = new Map<string, PublishedRecord>();
  for (const row of data.items) {
    if (typeof row?.id !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(row.id) || items.has(row.id)
      || typeof row.title !== "string" || !row.title.trim()
      || !row.details || typeof row.details !== "object" || Array.isArray(row.details)) continue;
    // Decimal strings are allowed at integration boundaries. Never round an unsafe integer.
    const price = typeof row.price === "string" && /^\d+(?:\.\d+)?$/.test(row.price) ? Number(row.price) : row.price;
    items.set(row.id, {
      id: row.id, title: row.title.trim(), details: row.details, ...(Number.isSafeInteger(row.version) && { version: row.version }),
      price: Number.isFinite(price) && price >= 0 && price <= Number.MAX_SAFE_INTEGER ? price : 0,
      currency: typeof row.currency === "string" ? row.currency.trim().toUpperCase() : "",
    });
  }
  if (data.items.length && !items.size) throw new Error("CATALOG_INVALID");
  const fields: PublishedField[] = [];
  for (const field of Array.isArray(data.fields) ? data.fields : []) {
    if (!field || typeof field.key !== "string" || typeof field.label !== "string") continue;
    const options: [string, string][] = [];
    for (const option of Array.isArray(field.options) ? field.options : []) {
      if (Array.isArray(option) && (typeof option[0] === "string" || typeof option[0] === "number") && typeof option[1] === "string") {
        options.push([String(option[0]), option[1]]);
      }
    }
    fields.push({ key: field.key, label: field.label, type: typeof field.type === "string" ? field.type : "", custom: field.custom === true, options });
  }
  return { items: [...items.values()], fields, ...(Number.isInteger(data.flight_default_months) && { flight_default_months: data.flight_default_months }) };
}

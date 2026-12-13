import { partySchema } from "./dated-tour";
import { isReadableRecordPath } from "./readable-record-path";
import { tourApplicationPattern, tourPublicationPattern } from "./avina-tour-application";

const travelPaths = /^\/(?:home|contact|hotels(?:\/[a-zA-Z0-9-]{1,80})?|tours(?:\/[a-zA-Z0-9_-]{1,100})?|flights(?:\/[a-zA-Z0-9-]{1,80}\/passengers)?|trains(?:\/passengers)?|buses|visas|services|destinations|installments|dashboard\/requests|checkout\/[a-f0-9]{32}(?:\/(?:travelers|payment|guarantee|documents))?)$/;
const searchKeys = new Set([
  "scope", "query", "origin", "destination", "date", "departure", "return_date", "trip", "trip_type",
  "travelers", "adults", "children", "infants", "infant_seats", "quota", "private", "carrier", "airline",
  "wagon", "beds", "grade", "amenity", "departure_after", "arrival_before", "max_duration", "budget",
  "sort", "outbound", "legs", "featured", "hotel", "transport", "services", "max_monthly", "max_down_payment",
  "company", "terminalFrom", "terminalTo", "vehicle", "time", "availability", "service", "months", "return_service",
  "type", "currency", "page", "date_until", "nights", "stars", "board", "down_budget",
  "until", "downBudget", "available", "priced", "duration", "direct",
  "rooms", "room", "deposit_percent", "deposit_amount", "deposit_cash", "payment_mode",
]);

/** Retain travel choices, never credentials, personal fields or an external destination. */
export function safePurchaseReturn(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 4000 || !value.startsWith("/") || value.startsWith("//") || /[\u0000-\u0020\\]/.test(value)) return null;
  try {
    const url = new URL(value, "https://local.invalid");
    const application = url.pathname.startsWith("/tours/application/") && tourPublicationPattern.test(url.pathname.slice("/tours/application/".length));
    const applications = url.pathname === "/dashboard/avina-tours" || url.pathname.startsWith("/dashboard/avina-tours/") && tourApplicationPattern.test(url.pathname.slice("/dashboard/avina-tours/".length));
    const allowed = travelPaths.test(url.pathname) || application || applications || isReadableRecordPath(url.pathname, "hotels") || isReadableRecordPath(url.pathname, "tours");
    if (url.origin !== "https://local.invalid" || !allowed || url.pathname !== value.split(/[?#]/)[0].replace(/[^\x00-\x7F]+/gu, encodeURIComponent)) return null;
    const query = new URLSearchParams();
    for (const [key, val] of url.searchParams) if (searchKeys.has(key) && val.length <= 240) query.append(key, val);
    if (url.pathname.startsWith("/tours/")) {
      const party = url.searchParams.get("party");
      if (party && party.length <= 240) {
        try {
          const result = partySchema.safeParse(JSON.parse(party));
          if (result.success) query.set("party", JSON.stringify(result.data));
        } catch { /* Other choices still apply when the party is invalid. */ }
      }
    }
    if (url.pathname === "/dashboard/requests") {
      const id = url.searchParams.get("catalog_id") || "";
      const kind = url.searchParams.get("catalog_kind") || "";
      if (/^[a-f0-9]{32}$/.test(id) && ["visas", "tours", "hotels", "tickets"].includes(kind)) {
        query.set("catalog_id", id);
        query.set("catalog_kind", kind);
        const title = url.searchParams.get("title");
        if (title) query.set("title", title.slice(0, 200));
      }
    }
    const hash = /^#[a-zA-Z][a-zA-Z0-9_-]{0,79}$/.test(url.hash) ? url.hash : "";
    return `${url.pathname}${query.size ? `?${query}` : ""}${hash}`;
  } catch { return null; }
}

export function purchaseAccountHref(returnTo: unknown) {
  return `/account?returnTo=${encodeURIComponent(safePurchaseReturn(returnTo) || "/home")}`;
}

export function safeAuthReturn(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 8000 || /[\u0000-\u0020\\]/.test(value)) return null;
  if (["/dashboard", "/dashboard/security", "/account", "/agency-registration"].includes(value)) return value;
  if (value.startsWith("/account?")) {
    const url = new URL(value, "https://local.invalid");
    const returnTo = safePurchaseReturn(url.searchParams.get("returnTo"));
    return returnTo ? purchaseAccountHref(returnTo) : null;
  }
  return safePurchaseReturn(value);
}

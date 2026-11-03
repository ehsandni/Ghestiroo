export const gaMeasurementId = "G-RR64XKQB8X";
export const gaPreferenceKey = "ghestiroo:ga4-disabled";

const sections = new Set(["home", "tours", "hotels", "flights", "trains", "buses", "visas", "services", "contact", "about", "guide", "faq", "installments", "destinations", "articles", "terms", "privacy"]);

/** Only known public routes. Never send query strings, fragments or customer IDs. */
export function analyticsPage(path: string) {
  const clean = path.split(/[?#]/, 1)[0].replace(/\/$/, "") || "/";
  const parts = clean.split("/").filter(Boolean);
  if (clean === "/") return { path: "/home", section: "home" };
  if (parts.length === 1 && sections.has(parts[0])) return { path: clean, section: parts[0] };
  if (parts.length === 2 && ["tours", "hotels", "flights", "visas"].includes(parts[0]) && /^[a-f0-9]{32}$/.test(parts[1])) {
    return { path: clean, section: parts[0] };
  }
  return null;
}

export function analyticsHost(host: string) {
  return host === "ghestiroo.ir" || host === "www.ghestiroo.ir";
}

/** Referrals retain only the source origin, never search terms, tokens or private paths. */
export function analyticsReferrer(value: string) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !analyticsHost(url.hostname) ? url.origin + "/" : "";
  } catch { return ""; }
}

export function analyticsContact(href: string) {
  if (/^tel:/i.test(href)) return "phone";
  if (/^mailto:/i.test(href)) return "email";
  try {
    const url = new URL(href);
    if (url.protocol === "https:" && ["wa.me", "api.whatsapp.com", "www.whatsapp.com", "whatsapp.com"].includes(url.hostname)) return "whatsapp";
  } catch { /* Relative and other links are not contact events. */ }
  return null;
}

/** Existing UI events have free-form fields. Forward only explicit enum values. */
export function analyticsInteraction(detail: unknown) {
  if (!detail || typeof detail !== "object") return null;
  const input = detail as Record<string, unknown>;
  if (!["search_started", "search_submitted", "tour_card_opened", "installment_cta_clicked"].includes(String(input.event))) return null;
  const params: Record<string, string> = {};
  if (["tour", "hotel", "flight", "train", "bus", "visa", "smart"].includes(String(input.product))) params.product = String(input.product);
  if (["domestic", "international"].includes(String(input.scope))) params.travel_scope = String(input.scope);
  return { event: String(input.event), params };
}

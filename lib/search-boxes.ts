import schema from "@/services/admin/search_boxes_schema.json";

export const searchPages = schema.pages;
export const searchNames = schema.names;
export type SearchSurface = keyof typeof searchPages;
export type SearchService = keyof typeof searchNames;
export type SearchSettings = { enabled: boolean; hidden: string[]; version: number };
export type SearchControl = { id: string; label: string; kind: string; group: string };
export const defaultSearchSettings: SearchSettings = { enabled: true, hidden: [], version: 0 };
export const isSearchSurface = (value: string): value is SearchSurface => Object.hasOwn(searchPages, value);
export function searchControls(surface: SearchSurface): SearchControl[] {
  const controls: SearchControl[] = [];
  const services = searchPages[surface].services as SearchService[];
  if (surface === "home") {
    controls.push(...services.map(service => ({ id: `tab.${service}`, label: searchNames[service], group: "خدمات صفحه خانه", kind: "tab" })));
    controls.push(...(["international", "domestic"] as const).map(scope => ({ id: `scope.${scope}`, label: scope === "international" ? "خارجی" : "داخلی", group: "محدوده سفر", kind: "scope" })));
  }
  for (const service of services) for (const [key, label, kind] of schema.services[service]) {
    if (surface === "home" && (kind === "scope" || key === "heading")) continue;
    controls.push({ id: `${surface === "home" ? `${service}.` : ""}${key}`, label, kind, group: searchNames[service] });
  }
  return controls;
}
export function parseSearchSettings(surface: SearchSurface, value: unknown): SearchSettings {
  if (!value || typeof value !== "object") return { ...defaultSearchSettings };
  const data = value as Record<string, unknown>, allowed = new Set(searchControls(surface).map(control => control.id));
  return { enabled: data.enabled !== false, hidden: Array.isArray(data.hidden) ? [...new Set(data.hidden.filter((key): key is string => typeof key === "string" && allowed.has(key)))] : [], version: typeof data.version === "number" && Number.isSafeInteger(data.version) && data.version >= 0 ? data.version : 0 };
}
export const searchControlKey = (surface: SearchSurface, service: SearchService | "home", field: string) => surface === "home" && service !== "home" ? `${service}.${field}` : field;
export const searchFieldVisible = (settings: SearchSettings, surface: SearchSurface, service: SearchService | "home", field: string) => !settings.hidden.includes(searchControlKey(surface, service, field));

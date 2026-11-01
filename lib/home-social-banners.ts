import defaults from "@/services/admin/home_social_defaults.json";

export type HomeSocialBanner = { id: string; title: string; image: string; enabled: boolean; href: string };
export type HomeSocialBanners = { enabled: boolean; items: HomeSocialBanner[] };
const hosts: Record<string, string[]> = {
  telegram: ["t.me", "www.t.me", "telegram.me", "www.telegram.me"],
  whatsapp: ["wa.me", "api.whatsapp.com", "www.whatsapp.com", "whatsapp.com"],
  instagram: ["instagram.com", "www.instagram.com"],
};
function safeHref(value: unknown, id: string): string {
  if (typeof value !== "string" || value.length > 600 || /[\u0000-\u0020\u007f\\]/.test(value)) return "";
  if (id === "webapp" && value.startsWith("/") && !value.startsWith("//")) return value;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return "";
    if (hosts[id] && (!hosts[id].includes(url.hostname) || url.port || !url.pathname.replaceAll("/", ""))) return "";
    return value;
  } catch { return ""; }
}
export function parseHomeSocialBanners(input: unknown): HomeSocialBanners {
  const value = input && typeof input === "object" ? input as Record<string, unknown> : {};
  const items = Array.isArray(value.items) ? value.items : [];
  return { enabled: typeof value.enabled === "boolean" ? value.enabled : defaults.enabled,
    items: defaults.items.map(item => {
      const saved = items.find(candidate => candidate && typeof candidate === "object" && candidate.id === item.id);
      return { ...item, enabled: typeof saved?.enabled === "boolean" ? saved.enabled : item.enabled, href: safeHref(saved?.href ?? item.href, item.id) };
    }) };
}

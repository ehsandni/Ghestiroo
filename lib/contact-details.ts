import defaults from "@/services/admin/contact_defaults.json";

export type ContactSettings = typeof defaults;
export function parseContactSettings(input: unknown): ContactSettings {
  const result: ContactSettings = { ...defaults };
  if (!input || typeof input !== "object") return result;
  const source = input as Record<string, unknown>;
  for (const key of Object.keys(defaults) as (keyof ContactSettings)[]) {
    if (typeof source[key] === "string" && source[key].length <= 600) result[key] = source[key].trim();
  }
  if (!/^\+[1-9]\d{7,14}$/.test(result.phone)) result.phone = defaults.phone;
  if (result.whatsapp && !/^\+[1-9]\d{7,14}$/.test(result.whatsapp)) result.whatsapp = "";
  if (result.email && !/^[^\s@\r\n]+@[^\s@\r\n]+\.[^\s@\r\n]+$/.test(result.email)) result.email = "";
  if (result.instagram_handle && !/^[A-Za-z0-9._]{1,30}$/.test(result.instagram_handle)) result.instagram_handle = "";
  return result;
}

export function resolveContactDetails(settings: ContactSettings) {
  const lat = Number(settings.latitude), lng = Number(settings.longitude);
  const coordinates = settings.latitude && settings.longitude && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const query = encodeURIComponent(coordinates ? `${lat},${lng}` : settings.map_query || settings.address);
  const domestic = settings.phone.replace(/^\+98/, "0");
  const phoneDisplay = domestic.replace(/^(021)(\d{4})(\d{4})$/, "$1 $2 $3").replace(/\d/g, digit => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
  return {
    ...settings, officeName: settings.office_name, locationLabel: settings.location_label,
    phoneHref: `tel:${settings.phone}`, phoneDisplay,
    emailHref: settings.email ? `mailto:${encodeURIComponent(settings.email)}` : "",
    whatsappHref: settings.whatsapp ? `https://wa.me/${settings.whatsapp.slice(1)}` : "",
    instagram: settings.instagram_handle ? `https://www.instagram.com/${settings.instagram_handle}/` : "",
    instagramDisplay: settings.instagram_handle ? `@${settings.instagram_handle}` : "",
    mapHref: `https://www.google.com/maps/search/?api=1&query=${query}`,
    mapEmbed: `https://www.google.com/maps?q=${query}&output=embed`,
  };
}
export type ContactDetails = ReturnType<typeof resolveContactDetails>;
export const defaultContactDetails = resolveContactDetails(parseContactSettings(defaults));

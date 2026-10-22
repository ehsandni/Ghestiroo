import "server-only";
import { readPublicCatalog } from "@/lib/public-catalog";
import { hotelToday, type HotelCatalog, type HotelContent, type HotelSearch } from "./hotel-model";

export async function loadHotels(query: HotelSearch): Promise<HotelCatalog> {
  const empty: HotelCatalog = { items: [], today: hotelToday(), stay: { checkin: query.date || "", checkout: query.until || "", rooms: Number(query.rooms || 1), guests: Number(query.travelers || 2), nights: 1 } };
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) return { ...empty, unavailable: true };
  try {
    const url = new URL("/internal/hotels", origin);
    for (const [key, value] of Object.entries({ checkin: query.date, checkout: query.until, rooms: query.rooms, guests: query.travelers, partial_dates: query.partial_dates })) if (value) url.searchParams.set(key, value);
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!response.ok) {
      if (response.status === 400 || response.status === 422) {
        const body = await response.json();
        return { ...empty, error: typeof body.detail === "string" ? body.detail : "تاریخ، تعداد اتاق و مهمان را معتبر انتخاب کنید." };
      }
      throw new Error("HOTELS_UNAVAILABLE");
    }
    return await response.json() as HotelCatalog;
  } catch { return { ...empty, unavailable: true }; }
}
export async function loadHotelContent(): Promise<HotelContent[]> {
  try {
    const catalog = await readPublicCatalog("hotel-content");
    return catalog.items.map(item => ({ id: item.id, title: item.title, ...Object.fromEntries(["summary", "body", "scope", "placement", "image"].map(key => [key, typeof item.details[key] === "string" ? item.details[key] : ""])) } as HotelContent));
  } catch { return []; }
}
export function stringQuery(query: Record<string, string | string[] | undefined>): HotelSearch {
  return Object.fromEntries(Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

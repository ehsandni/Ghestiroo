import { readHotelRoomGuests } from "@/lib/hotel-room-guests";
import "server-only";
import { cache } from "react";
import { hotelListing } from "@/lib/hotel-listing";
import { readPublicCatalog } from "@/lib/public-catalog";
import { readAvinaHotel, readAvinaTours } from "../tours/avina-tour-data";
import type { AvinaHotel, AvinaTour } from "../tours/avina-tour-model";
import { hotelToday, type HotelCatalog, type HotelContent, type HotelSearch } from "./hotel-model";

function hotelFromProfile(id: string, profile: AvinaHotel, version: number): HotelCatalog["items"][number] {
  return {
    id, title: profile.title, version,
    latin_title: profile.latinTitle, scope: /^(?:IR|IRN|ایران)$/i.test(profile.countryCode || profile.country) ? "domestic" : "international",
    country: profile.country, province: "", city: profile.city, district: "", address: profile.address,
    stars: profile.stars, summary: profile.description, body: profile.description, rules: profile.rules,
    refund_rules: profile.refund, amenities: profile.amenities, image: profile.images[0] || "",
    alt: profile.title, gallery: profile.images.slice(1), check_in: "", check_out: "", local_charges: "",
    entry_requirements: "", passport_notes: "", reception_documents: "", rooms: [],
  };
}

export function publishedTourHotels(tours: AvinaTour[]) {
  const profiles = new Map<string, HotelCatalog["items"][number]>();
  for (const tour of tours) {
    const versions = tour.periods.filter(period => !period.preview).map(period => period.version);
    if (!versions.length) continue;
    const version = Math.max(...versions);
    for (const hotel of tour.hotels) {
      // Matched profiles already have their own hotel record. The other statuses
      // (ambiguous, incomplete or permission required) cannot publish a hotel.
      const id = hotel.profileId;
      if (hotel.profileStatus !== "published" || !id?.startsWith("avina-") || !hotel.city || !hotel.country) continue;
      if ((profiles.get(id)?.version ?? -1) < version) profiles.set(id, hotelFromProfile(id, hotel, version));
    }
  }
  return [...profiles.values()];
}

export async function loadHotels(query: HotelSearch, recordId = ""): Promise<HotelCatalog> {
  const [catalog, tours] = await Promise.all([
    loadHotelInventory(query, recordId), recordId ? [] : readAvinaTours().catch(() => null),
  ]);
  if (recordId || catalog.error) return catalog;
  const items = new Map(catalog.items.map(item => [item.id, item]));
  for (const hotel of publishedTourHotels(tours ?? [])) if (!items.has(hotel.id)) items.set(hotel.id, hotel);
  if (!items.size) return tours === null ? { ...catalog, unavailable: true } : catalog;
  return hotelListing({ ...catalog, unavailable: false, items: [...items.values()] });
}

async function loadHotelInventory(query: HotelSearch, recordId: string): Promise<HotelCatalog> {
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
    const catalog = await response.json() as HotelCatalog;
    if (!Array.isArray(catalog?.items)) throw new Error("HOTELS_INVALID");
    const rows = catalog.items;
    catalog.items = rows.filter(hotel => hotel?.id && typeof hotel.title === "string" && hotel.title.trim()
      && (hotel.scope === "domestic" || hotel.scope === "international")).map(hotel => ({
      ...hotel, city: hotel.city || "", country: hotel.country || "", province: hotel.province || "",
      district: hotel.district || "", latin_title: hotel.latin_title || "",
      ...(hotel.amenities == null ? {} : { amenities: typeof hotel.amenities === "string" ? hotel.amenities : "" }),
      stars: Number.isInteger(hotel.stars) && hotel.stars > 0 && hotel.stars <= 5 ? hotel.stars : 0,
      ...(hotel.extra_fields == null ? {} : { extra_fields: Array.isArray(hotel.extra_fields) ? hotel.extra_fields.filter(field => field?.key) : [] }),
      rooms: Array.isArray(hotel.rooms) ? hotel.rooms.filter(room => room?.currency && Array.isArray(room.plans)) : [],
    }));
    if (rows.length && !catalog.items.length) throw new Error("HOTELS_INVALID");
    catalog.stay.roomGuests = readHotelRoomGuests(query.room_guests,catalog.stay.rooms,catalog.stay.guests);
    return recordId
      ? { ...catalog, items: catalog.items.filter(hotel => hotel.id === recordId) }
      : catalog;
  } catch { return { ...empty, unavailable: true }; }
}
export const loadHotelProfile = cache(async (id: string) => {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) return undefined;
  if (id.startsWith("avina-")) return (await loadAvinaProfile(id))?.hotel;
  try {
    const response = await fetch(new URL(`/internal/hotels/${id}/profile`, origin), { cache: "no-store", signal: AbortSignal.timeout(8000) });
    return response.ok ? await response.json() as HotelCatalog["items"][number] : undefined;
  } catch { return undefined; }
});

export const loadAvinaProfile = cache(async (id: string) => {
  const item = await readAvinaHotel(id);
  if (!item) return undefined;
  const { profile, data } = item;
  const hotel = hotelFromProfile(id, profile, Math.max(1, ...data.flatMap(tour => tour.periods.map(period => period.version))));
  return { hotel, tours: [...new Map(data.map(({ id: tourId, title, englishName }) => [tourId, { id: tourId, title, englishName }])).values()] };
});
export async function loadHotelContent(): Promise<HotelContent[]> {
  try {
    const catalog = await readPublicCatalog("hotel-content");
    return catalog.items.map(item => ({ id: item.id, title: item.title, ...Object.fromEntries(["summary", "body", "scope", "placement", "image"].map(key => [key, typeof item.details[key] === "string" ? item.details[key] : ""])) } as HotelContent));
  } catch { return []; }
}
export function stringQuery(query: Record<string, string | string[] | undefined>): HotelSearch {
  return Object.fromEntries(Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

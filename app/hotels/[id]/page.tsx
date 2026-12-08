import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { TravelViewTracker } from "@/components/travel-view-tracker";
import { loadAvinaProfile, loadHotels, loadHotelProfile, stringQuery } from "../hotel-data";
import { hotelToday } from "../hotel-model";
import { detailMetadata, hasTransientQuery } from "@/lib/seo";
import { recordId, recordPath } from "@/lib/readable-record-path";
import { HotelDetail } from "../hotel-detail";
export const dynamic = "force-dynamic";

function redirectHotelAlias(
  segment: string,
  id: string,
  hotel: { title: string; latin_title?: string | null },
  raw: Record<string, string | string[] | undefined>,
) {
  const canonical = recordPath("hotels", id, hotel.title, hotel.latin_title);
  const canonicalSegment = decodeURIComponent(canonical.slice("/hotels/".length));
  const decoded = segment.includes("%") ? decodeURIComponent(segment) : segment;
  if (decoded === canonicalSegment) return;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    for (const entry of typeof value === "string" ? [value] : value ?? []) {
      query.append(key, entry);
    }
  }
  permanentRedirect(query.size ? `${canonical}?${query}` : canonical);
}

export async function generateMetadata({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const [{ id: segment }, query] = await Promise.all([params, searchParams]);
  const id = recordId(segment);
  if (!id) notFound();
  const hotel = await loadHotelProfile(id);
  return detailMetadata(recordPath("hotels", id, hotel?.title || "", hotel?.latin_title), hotel?.title || "اطلاعات هتل",
    hotel?.summary || "جزئیات هتل، اتاق‌ها، خدمات، شرایط اقامت و پرداخت را پیش از ثبت درخواست بررسی کنید.",
    Boolean(hotel) && !hasTransientQuery(query));
}
export default async function HotelPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id: segment }, raw] = await Promise.all([params, searchParams]);
  const id = recordId(segment);
  if (!id) notFound();
  const query = stringQuery(raw);
  if (id.startsWith("avina-")) {
    const profile = await loadAvinaProfile(id);
    if (!profile) notFound();
    redirectHotelAlias(segment, id, profile.hotel, raw);
    return <HotelDetail hotel={profile.hotel} initial={query} publishedTours={profile.tours}
      catalog={{ items: [profile.hotel], today: hotelToday(), stay: { checkin: "", checkout: "", rooms: 1, guests: 2, nights: 1 } }} />;
  }
  const profile = await loadHotelProfile(id);
  if (profile) redirectHotelAlias(segment, id, profile, raw);
  const catalog = await loadHotels(query, id);
  const hotel = catalog.items.find(item => item.id === id);
  if (!hotel && !catalog.unavailable && !catalog.error) notFound();
  return <>
    {hotel && <TravelViewTracker kind="hotel" itemId={hotel.id} />}
    <HotelDetail key={`${id}:${JSON.stringify(query)}`} hotel={hotel} catalog={catalog} initial={query} />
  </>;
}

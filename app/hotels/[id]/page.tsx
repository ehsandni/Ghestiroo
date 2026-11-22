import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TravelViewTracker } from "@/components/travel-view-tracker";
import { loadAvinaProfile, loadHotels, loadHotelProfile, stringQuery } from "../hotel-data";
import { hotelToday } from "../hotel-model";
import { detailMetadata, hasTransientQuery } from "@/lib/seo";
import { HotelDetail } from "../hotel-detail";
export const dynamic = "force-dynamic";
export async function generateMetadata({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const hotel = await loadHotelProfile(id);
  return detailMetadata(`/hotels/${encodeURIComponent(id)}`, hotel?.title || "اطلاعات هتل",
    hotel?.summary || "جزئیات هتل، اتاق‌ها، خدمات، شرایط اقامت و پرداخت را پیش از ثبت درخواست بررسی کنید.",
    Boolean(hotel) && !hasTransientQuery(query));
}
export default async function HotelPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, raw] = await Promise.all([params, searchParams]);
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) notFound();
  const query = stringQuery(raw);
  if (id.startsWith("avina-")) {
    const profile = await loadAvinaProfile(id);
    if (!profile) notFound();
    return <HotelDetail hotel={profile.hotel} initial={query} publishedTours={profile.tours}
      catalog={{ items: [profile.hotel], today: hotelToday(), stay: { checkin: "", checkout: "", rooms: 1, guests: 2, nights: 1 } }} />;
  }
  const catalog = await loadHotels(query, id);
  const hotel = catalog.items.find(item => item.id === id);
  if (!hotel && !catalog.unavailable && !catalog.error) notFound();
  return <>
    {hotel && <TravelViewTracker kind="hotel" itemId={hotel.id} />}
    <HotelDetail key={`${id}:${JSON.stringify(query)}`} hotel={hotel} catalog={catalog} initial={query} />
  </>;
}

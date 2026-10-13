import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TravelViewTracker } from "@/components/travel-view-tracker";
import { loadHotels, stringQuery } from "../hotel-data";
import { HotelDetail } from "../hotel-detail";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "اتاق‌ها و شرایط رزرو هتل" };
export default async function HotelPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, raw] = await Promise.all([params, searchParams]);
  const query = stringQuery(raw);
  const catalog = await loadHotels(query);
  const hotel = catalog.items.find(item => item.id === id);
  if (!hotel && !catalog.unavailable && !catalog.error) notFound();
  return <>
    {hotel && <TravelViewTracker kind="hotel" itemId={hotel.id} />}
    <HotelDetail key={`${id}:${JSON.stringify(query)}`} hotel={hotel} catalog={catalog} initial={query} />
  </>;
}

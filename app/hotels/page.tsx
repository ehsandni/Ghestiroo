import { travelMetadata } from "@/lib/travel-metadata";
import { loadHotels, loadHotelContent, stringQuery } from "./hotel-data";
import { HotelBrowser } from "./hotel-browser";
import { loadTravelDirectory } from "@/lib/travel-directory";
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) { return travelMetadata("hotels", await searchParams); }
export const dynamic = "force-dynamic";
export default async function HotelsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = stringQuery(await searchParams);
  const [catalog, content, directory] = await Promise.all([loadHotels(query), loadHotelContent(), loadTravelDirectory()]);
  return <HotelBrowser key={JSON.stringify(query)} directory={directory} catalog={catalog} content={content} initial={query} />;
}

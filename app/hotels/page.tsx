import { loadSearchSettings } from "@/lib/search-box-settings";
import { cleanSearchQuery } from "@/lib/search-box-filters";
import { SearchSettingsPage } from "@/components/search-settings-page";
import { travelMetadata } from "@/lib/travel-metadata";
import { loadHotels, loadHotelContent, stringQuery } from "./hotel-data";
import { HotelBrowser } from "./hotel-browser";
import { loadTravelDirectory } from "@/lib/travel-directory";
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) { return travelMetadata("hotels", await searchParams); }
export const dynamic = "force-dynamic";
export default async function HotelsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const settings = await loadSearchSettings("hotels");
  const query = cleanSearchQuery({ surface: "hotels", settings }, "hotel", stringQuery(await searchParams));
  const [catalog, content, directory] = await Promise.all([loadHotels(query), loadHotelContent(), loadTravelDirectory()]);
  return <SearchSettingsPage surface="hotels"><HotelBrowser key={JSON.stringify(query)} directory={directory} catalog={catalog} content={content} initial={query} /></SearchSettingsPage>;
}

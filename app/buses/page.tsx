import { loadSearchSettings } from "@/lib/search-box-settings";
import { cleanSearchQuery } from "@/lib/search-box-filters";
import { SearchSettingsPage } from "@/components/search-settings-page";
import { travelMetadata } from "@/lib/travel-metadata";
import { readBuses } from "./data";
import { BusBrowser } from "./bus-browser";
import { localDay } from "./model";
import { loadTravelDirectory } from "@/lib/travel-directory";
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) { return travelMetadata("buses", await searchParams); }
export const dynamic = "force-dynamic";
export default async function BusesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [query, catalog, directory] = await Promise.all([searchParams, readBuses().then(data => ({ ...data, failed: false })).catch(() => ({ offers: [], content: [], failed: true })), loadTravelDirectory()]);
  const initial = cleanSearchQuery({ surface: "buses", settings: await loadSearchSettings("buses") }, "bus", query);
  return <SearchSettingsPage surface="buses"><BusBrowser key={JSON.stringify(initial)} directory={directory} catalog={catalog} unavailable={catalog.failed} initial={initial} today={localDay(new Date().toISOString(), "Asia/Tehran")} /></SearchSettingsPage>;
}

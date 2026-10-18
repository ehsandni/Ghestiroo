import { travelMetadata } from "@/lib/travel-metadata";
import { readBuses } from "./data";
import { BusBrowser } from "./bus-browser";
import { localDay } from "./model";
import { loadTravelDirectory } from "@/lib/travel-directory";
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) { return travelMetadata("buses", await searchParams); }
export const dynamic = "force-dynamic";
export default async function BusesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [query, catalog, directory] = await Promise.all([searchParams, readBuses().then(data => ({ ...data, failed: false })).catch(() => ({ offers: [], content: [], failed: true })), loadTravelDirectory()]);
  const initial = Object.fromEntries(Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  return <BusBrowser key={JSON.stringify(initial)} directory={directory} catalog={catalog} unavailable={catalog.failed} initial={initial} today={localDay(new Date().toISOString(), "Asia/Tehran")} />;
}

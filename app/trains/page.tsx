import { loadSearchSettings } from "@/lib/search-box-settings";
import { cleanSearchQuery } from "@/lib/search-box-filters";
import { SearchSettingsPage } from "@/components/search-settings-page";
import { travelMetadata } from "@/lib/travel-metadata";
import { readTrains } from "./train-data";
import { TrainBrowser } from "./train-browser";
import { loadTravelDirectory } from "@/lib/travel-directory";
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) { return travelMetadata("trains", await searchParams); }
export const dynamic = "force-dynamic";
export default async function TrainsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, data, directory] = await Promise.all([
    searchParams,
    readTrains().catch(() => null),
    loadTravelDirectory(),
  ]);
  const initial = cleanSearchQuery({ surface: "trains", settings: await loadSearchSettings("trains") }, "train", params);
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return (
    <SearchSettingsPage surface="trains"><TrainBrowser
      key={JSON.stringify(initial)}
      directory={directory}
      catalog={data ?? { offers: [], content: [], today, car_transport: false, default_months: 6 }}
      initial={{ months: String(data?.default_months ?? 6), ...initial }}
      unavailable={!data}
    /></SearchSettingsPage>
  );
}

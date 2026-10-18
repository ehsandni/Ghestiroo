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
  const initial = Object.fromEntries(
    Object.entries(params).filter(
      (e): e is [string, string] => typeof e[1] === "string",
    ),
  );
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return (
    <TrainBrowser
      key={JSON.stringify(initial)}
      directory={directory}
      catalog={data ?? { offers: [], content: [], today, car_transport: false, default_months: 6 }}
      initial={{ months: String(data?.default_months ?? 6), ...initial }}
      unavailable={!data}
    />
  );
}

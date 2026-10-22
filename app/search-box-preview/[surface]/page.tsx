import { notFound } from "next/navigation";
import { loadHomeSearchData } from "@/lib/home-service-search-data";
import { loadSearchSettings } from "@/lib/search-box-settings";
import { isSearchSurface } from "@/lib/search-boxes";
import { SearchBoxPreview } from "@/components/search-box-preview";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function PreviewPage({ params, searchParams }: { params: Promise<{ surface: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ surface }, query] = await Promise.all([params, searchParams]);
  if (!isSearchSurface(surface)) notFound();
  const channel = typeof query.channel === "string" && /^[\w-]{12,80}$/.test(query.channel) ? query.channel : "";
  const [data, settings] = await Promise.all([loadHomeSearchData(), loadSearchSettings(surface)]);
  return <SearchBoxPreview surface={surface} channel={channel} editing={query.mode === "edit"} data={data} initial={settings} />;
}

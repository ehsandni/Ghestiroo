import { TravelServicePage } from "@/components/travel-service-page";
import { VisaSearch } from "@/components/visa-search";
import { SearchSettingsPage } from "@/components/search-settings-page";
import { loadSearchSettings } from "@/lib/search-box-settings";
import { cleanSearchQuery } from "@/lib/search-box-filters";
import { loadVisaSearch } from "@/lib/visa-search-data";
import { detailMetadata } from "@/lib/seo";
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  return detailMetadata("/visas", "خدمات ویزای سفر", "انواع خدمات ویزای سفر، مدارک، زمان بررسی و شرایط هر خدمت را پیش از ثبت درخواست در قسطی روو بررسی کنید.",
    !["country", "destination", "query", "visa_type"].some(key => Boolean(query[key])));
}
export const dynamic = "force-dynamic";
export default async function VisasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [params, settings, data] = await Promise.all([searchParams, loadSearchSettings("visas"), loadVisaSearch()]);
  const query = cleanSearchQuery({ surface: "visas", settings }, "visa", params);
  // Keep existing text destination links working while new selections use stable country IDs.
  const country = query.country || (data.countries.some(item => item.value === query.destination) ? query.destination : "");
  const term = query.query || (!country ? query.destination || "" : "");
  return <SearchSettingsPage surface="visas"><TravelServicePage title="خدمات ویزا" description="نوع ویزا، زمان بررسی و مشخصات خدمت را پیش از ثبت درخواست بررسی کنید." kind="visas" query={term} country={country} visaType={query.visa_type} search={<VisaSearch key={JSON.stringify(query)} data={data} initial={query} />} /></SearchSettingsPage>;
}

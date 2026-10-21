import { TravelServicePage } from "@/components/travel-service-page";
export const dynamic = "force-dynamic";
export default async function VisasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = typeof params.query === "string" ? params.query : typeof params.destination === "string" ? params.destination : "";
  return <TravelServicePage title="خدمات ویزا" description="نوع ویزا، زمان بررسی و مشخصات خدمت را پیش از ثبت درخواست بررسی کنید." kind="visas" query={query} />;
}

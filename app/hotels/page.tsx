import type { Metadata } from "next";
import { loadHotels, loadHotelContent, stringQuery } from "./hotel-data";
import { HotelBrowser } from "./hotel-browser";
export const metadata: Metadata = { title: "هتل‌های داخلی و خارجی با اقساط انتخابی", description: "مقصد، هتل و اتاق دلخواهت را انتخاب کن؛ قیمت کل اقامت را با پیش‌پرداخت و اقساط ۳، ۴، ۶، ۹ یا ۱۲ماهه مقایسه کن." };
export const dynamic = "force-dynamic";
export default async function HotelsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = stringQuery(await searchParams);
  const [catalog, content] = await Promise.all([loadHotels(query), loadHotelContent()]);
  return <HotelBrowser key={JSON.stringify(query)} catalog={catalog} content={content} initial={query} />;
}

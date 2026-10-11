import type { Metadata } from "next";
import { readBuses } from "./data";
import { BusBrowser } from "./bus-browser";
import { localDay } from "./model";
export const metadata: Metadata = { title: "بلیط اتوبوس داخلی و خارجی با اقساط ۳ تا ۹ ماهه", description: "سرویس‌های اتوبوس داخلی و خارجی را بر اساس مسیر، پایانه و زمان حرکت مقایسه کنید و درخواست سفر با پیش‌پرداخت و اقساط ۳، ۴، ۶ یا ۹ ماهه ثبت کنید." };
export const dynamic = "force-dynamic";
export default async function BusesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [query, catalog] = await Promise.all([searchParams, readBuses().then(data => ({ ...data, failed: false })).catch(() => ({ offers: [], content: [], failed: true }))]);
  const initial = Object.fromEntries(Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  return <BusBrowser catalog={catalog} unavailable={catalog.failed} initial={initial} today={localDay(new Date().toISOString(), "Asia/Tehran")} />;
}

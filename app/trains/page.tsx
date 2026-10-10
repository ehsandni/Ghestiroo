import type { Metadata } from "next";
import { readTrains } from "./train-data";
import { TrainBrowser } from "./train-browser";
export const metadata: Metadata = {
  title: "بلیط قطار با اقساط ۱۲ماهه",
  description:
    "مقایسه مسیرهای ریلی، انتخاب مسافران و بررسی پیش‌پرداخت و ۱۲ قسط ماهانه.",
};
export const dynamic = "force-dynamic";
export default async function TrainsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, data] = await Promise.all([
    searchParams,
    readTrains().catch(() => null),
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
      catalog={data ?? { offers: [], content: [], today, car_transport: false }}
      initial={initial}
      unavailable={!data}
    />
  );
}

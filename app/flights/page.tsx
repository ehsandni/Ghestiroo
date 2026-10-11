import type { Metadata } from "next";
import { readPublicCatalog } from "@/lib/public-catalog";
import { flightToday, mapFlightContent, mapFlightOffers, parseFlightMonths } from "@/lib/flights";
import { FlightBrowser } from "./flight-browser";
export const metadata: Metadata = { title: "بلیط هواپیما با اقساط انتخابی", description: "پروازهای داخلی و خارجی را بر اساس مسیر، ایرلاین و تاریخ مقایسه کنید؛ با پیش‌پرداخت و اقساط ۳، ۴، ۶ یا ۹ماهه." };
export const dynamic = "force-dynamic";

export default async function FlightsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [query, tickets, carriers, content] = await Promise.all([
    searchParams,
    readPublicCatalog("tickets", "", "flight").then(data => ({ data, failed: false })).catch(() => ({ data: { items: [], fields: [] }, failed: true })),
    readPublicCatalog("airlines").catch(() => ({ items: [], fields: [] })),
    readPublicCatalog("flight-content").catch(() => ({ items: [], fields: [] })),
  ]);
  const today = flightToday();
  const initial = Object.fromEntries(Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  return <FlightBrowser offers={mapFlightOffers(tickets.data, carriers.items, today)} content={mapFlightContent(content.items)} unavailable={tickets.failed} initial={initial} today={today} defaultMonths={parseFlightMonths("flight_default_months" in tickets.data ? tickets.data.flight_default_months : undefined)} />;
}

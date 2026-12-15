import { redirect } from "next/navigation";
import { loadSearchSettings } from "@/lib/search-box-settings";
import { cleanSearchQuery } from "@/lib/search-box-filters";
import { SearchSettingsPage } from "@/components/search-settings-page";
import { travelMetadata } from "@/lib/travel-metadata";
import { readPublicCatalog } from "@/lib/public-catalog";
import { mapFlightContent } from "@/lib/flights";
import { FlightBrowser } from "./flight-browser";
import { flightGeography, loadFlightCatalog } from "@/lib/flight-catalog";
import { loadTravelDirectory } from "@/lib/travel-directory";
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) { return travelMetadata("flights", await searchParams); }
export const dynamic = "force-dynamic";

export default async function FlightsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  if (query.preview === "AV9030") redirect(encodeURI("/flights?scope=international&results=1&origin=تهران&destination=دبی&departure=2026-11-30"));
  const [catalog, content, directory, settings] = await Promise.all([
    loadFlightCatalog(),
    readPublicCatalog("flight-content").catch(() => ({ items: [], fields: [] })),
    loadTravelDirectory(),
    loadSearchSettings("flights"),
  ]);
  const initial = cleanSearchQuery({ surface: "flights", settings }, "flight", query);
  return <SearchSettingsPage surface="flights"><FlightBrowser key={JSON.stringify(initial)} directory={directory}
    geography={flightGeography(catalog, directory)} offers={catalog.offers} content={mapFlightContent(content.items)}
    unavailable={catalog.unavailable} incomplete={catalog.incomplete} avinaOrders={process.env.AVINA_FLIGHT_ORDERS_ENABLED === "true"}
    initial={{ ...initial, ...(query.view === "all" ? { view: "all" } : {}) }} today={catalog.today} defaultMonths={catalog.defaultMonths} /></SearchSettingsPage>;
}

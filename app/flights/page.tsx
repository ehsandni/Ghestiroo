import { loadSearchSettings } from "@/lib/search-box-settings";
import { cleanSearchQuery } from "@/lib/search-box-filters";
import { SearchSettingsPage } from "@/components/search-settings-page";
import { travelMetadata } from "@/lib/travel-metadata";
import { readPublicCatalog } from "@/lib/public-catalog";
import { flightToday, mapFlightContent, mapFlightOffers, parseFlightMonths } from "@/lib/flights";
import { FlightBrowser } from "./flight-browser";
import { discoveryImage } from "@/lib/travel-discovery";
import { loadTravelDirectory } from "@/lib/travel-directory";
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) { return travelMetadata("flights", await searchParams); }
export const dynamic = "force-dynamic";

export default async function FlightsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [query, tickets, carriers, content, directory] = await Promise.all([
    searchParams,
    readPublicCatalog("tickets", "", "flight").then(data => ({ data, failed: false })).catch(() => ({ data: { items: [], fields: [] }, failed: true })),
    readPublicCatalog("airlines").catch(() => ({ items: [], fields: [] })),
    readPublicCatalog("flight-content").catch(() => ({ items: [], fields: [] })),
    loadTravelDirectory(),
  ]);
  const today = flightToday();
  const initial = cleanSearchQuery({ surface: "flights", settings: await loadSearchSettings("flights") }, "flight", query);
  const countries = new Map(directory.countries.map(country => [country.id, country.name]));
  const geography = tickets.data.items.map(item => ({ id: item.id, cardImage: discoveryImage(item.details.discovery_image), province: String(item.details.destination_province || ""), country: countries.get(String(item.details.destination_country)) || "", featured: item.details.featured === true }));
  return <SearchSettingsPage surface="flights"><FlightBrowser key={JSON.stringify(initial)} directory={directory} geography={geography} offers={mapFlightOffers(tickets.data, carriers.items, today)} content={mapFlightContent(content.items)} unavailable={tickets.failed} initial={initial} today={today} defaultMonths={parseFlightMonths("flight_default_months" in tickets.data ? tickets.data.flight_default_months : undefined)} /></SearchSettingsPage>;
}

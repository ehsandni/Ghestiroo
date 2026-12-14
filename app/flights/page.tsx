import { redirect } from "next/navigation";
import { loadSearchSettings } from "@/lib/search-box-settings";
import { cleanSearchQuery } from "@/lib/search-box-filters";
import { SearchSettingsPage } from "@/components/search-settings-page";
import { travelMetadata } from "@/lib/travel-metadata";
import { readPublicCatalog } from "@/lib/public-catalog";
import { flightToday, mapFlightContent, mapFlightOffers, parseFlightMonths } from "@/lib/flights";
import { FlightBrowser } from "./flight-browser";
import { discoveryImage } from "@/lib/travel-discovery";
import { loadTravelDirectory } from "@/lib/travel-directory";
import { readAvinaFlights } from "@/lib/avina-flights";
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) { return travelMetadata("flights", await searchParams); }
export const dynamic = "force-dynamic";

export default async function FlightsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  if (query.preview === "AV9030") redirect(encodeURI("/flights?scope=international&results=1&origin=تهران&destination=دبی&departure=2026-11-30"));
  const [tickets, carriers, content, directory, avina] = await Promise.all([
    readPublicCatalog("tickets", "", "flight").then(data => ({ data, failed: false })).catch(() => ({ data: { items: [], fields: [] }, failed: true })),
    readPublicCatalog("airlines").catch(() => ({ items: [], fields: [] })),
    readPublicCatalog("flight-content").catch(() => ({ items: [], fields: [] })),
    loadTravelDirectory(),
    readAvinaFlights().then(offers => ({ offers, failed: false })).catch(() => ({ offers: [], failed: true })),
  ]);
  const today = flightToday();
  const initial = cleanSearchQuery({ surface: "flights", settings: await loadSearchSettings("flights") }, "flight", query);
  const countries = new Map(directory.countries.map(country => [country.id, country.name]));
  const geography = tickets.data.items.map(item => ({ id: item.id, cardImage: discoveryImage(item.details.discovery_image), province: String(item.details.destination_province || ""), country: countries.get(String(item.details.destination_country)) || "", featured: item.details.featured === true }));
  const offers = [...mapFlightOffers(tickets.data, carriers.items, today), ...avina.offers];
  return <SearchSettingsPage surface="flights"><FlightBrowser key={JSON.stringify(initial)} directory={directory} geography={geography} offers={offers} content={mapFlightContent(content.items)} unavailable={tickets.failed} avinaUnavailable={avina.failed} avinaOrders={process.env.AVINA_FLIGHT_ORDERS_ENABLED === "true"} initial={{...initial,...(query.view==="all"?{view:"all"}:{})}} today={today} defaultMonths={parseFlightMonths("flight_default_months" in tickets.data ? tickets.data.flight_default_months : undefined)} /></SearchSettingsPage>;
}

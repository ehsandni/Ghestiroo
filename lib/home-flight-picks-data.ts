import "server-only";
import { readAvinaFlights } from "./avina-flights";
import { addErpHomeFlightPicks, buildHomeFlightPicks, type FlightPickSettings } from "./home-flight-picks";
import { readPublicCatalog } from "./public-catalog";
import { loadTravelDirectory } from "./travel-directory";
import { flightToday, mapFlightOffers, type FlightScope } from "./flights";

export async function loadHomeFlightPicks(scope: FlightScope) {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) throw new Error("CATALOG_UNAVAILABLE");
  const [response, tickets, carriers, directory, erp] = await Promise.all([
    fetch(new URL("/internal/home-flight-picks", origin), { cache: "no-store", signal: AbortSignal.timeout(8000) }),
    readPublicCatalog("tickets", "", "flight"), readPublicCatalog("airlines"), loadTravelDirectory(), readAvinaFlights(),
  ]);
  if (!response.ok) throw new Error("SETTINGS_UNAVAILABLE");
  const settings = await response.json() as FlightPickSettings;
  if (!settings || !Array.isArray(settings.groups)) throw new Error("SETTINGS_INVALID");
  return addErpHomeFlightPicks(buildHomeFlightPicks(settings, mapFlightOffers(tickets, carriers.items, flightToday()), scope, directory), erp, scope, directory);
}

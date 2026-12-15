import "server-only";
import { loadFlightCatalog } from "./flight-catalog";
import { buildHomeFlightPicks, type FlightPickSettings } from "./home-flight-picks";
import { loadTravelDirectory } from "./travel-directory";
import type { FlightScope } from "./flights";

export async function loadHomeFlightPicks(scope: FlightScope | "all") {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) throw new Error("CATALOG_UNAVAILABLE");
  const [response, catalog, directory] = await Promise.all([
    fetch(new URL("/internal/home-flight-picks", origin), { cache: "no-store", signal: AbortSignal.timeout(8000) }),
    loadFlightCatalog({ includeCarriers: false }), loadTravelDirectory(),
  ]);
  if (!response.ok) throw new Error("SETTINGS_UNAVAILABLE");
  const settings = await response.json() as FlightPickSettings;
  if (!settings || !Array.isArray(settings.groups)) throw new Error("SETTINGS_INVALID");
  if (catalog.unavailable) throw new Error("CATALOG_UNAVAILABLE");
  const picks = (area: FlightScope) =>
    buildHomeFlightPicks(settings, catalog.offers, area, directory);
  if (scope === "all") return { groups: [...picks("international").groups, ...picks("domestic").groups] };
  return picks(scope);
}

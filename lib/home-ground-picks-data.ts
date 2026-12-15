import "server-only";
import { readTrains } from "@/app/trains/train-data";
import { readBuses } from "@/app/buses/data";
import type { FlightScope } from "./flights";
import type { FlightPickSettings } from "./home-flight-picks";
import { buildHomeGroundPicks, trainPickFares, busPickFares, type GroundService } from "./home-ground-picks";
import { loadTravelDirectory } from "./travel-directory";

export async function loadHomeGroundPicks(service: GroundService, scope: FlightScope | "all") {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) throw new Error("CATALOG_UNAVAILABLE");
  const [response, fares, directory] = await Promise.all([
    fetch(new URL(`/internal/home-${service}-picks`, origin), { cache: "no-store", signal: AbortSignal.timeout(8000) }),
    service === "train" ? readTrains().then(data => trainPickFares(data.offers)) : readBuses().then(data => busPickFares(data.offers)),
    loadTravelDirectory(),
  ]);
  if (!response.ok) throw new Error("SETTINGS_UNAVAILABLE");
  const settings = await response.json() as FlightPickSettings;
  if (!settings || !Array.isArray(settings.groups)) throw new Error("SETTINGS_INVALID");
  const picks = (area: FlightScope) => buildHomeGroundPicks(service, settings, fares, area, directory);
  return scope === "all" ? { groups: [...picks("domestic").groups, ...picks("international").groups] } : picks(scope);
}

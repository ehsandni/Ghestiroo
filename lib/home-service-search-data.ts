import "server-only";
import { loadVisaSearch } from "./visa-search-data";
import { cache } from "react";
import { flightToday } from "./flights";
import { homeFlightRoutes } from "./home-flight-search";
import { flightCountries, loadFlightCatalog } from "./flight-catalog";
import { readTrains } from "@/app/trains/train-data";
import { readBuses } from "@/app/buses/data";
import { homeHotelSearchData, homeTourSearchData, type HomeHotelSearchCatalog, type HomeTourSearchItem } from "./home-stay-search";
import type { HomeServiceSearchData } from "./home-service-search";
import { homeServices, type HomeService } from "./home-discovery";
import { loadTravelDirectory } from "./travel-directory";

async function staySearch<T>(service: "tour" | "hotel"): Promise<T> {
  const origin = process.env.ADMIN_API_ORIGIN;
  if (!origin) throw new Error("CATALOG_UNAVAILABLE");
  const response = await fetch(new URL(`/internal/home-search/${service}`, origin), {
    cache: "no-store", signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("CATALOG_UNAVAILABLE");
  return response.json() as Promise<T>;
}

// Public home requests one service; tour/hotel controls only need scalar names.
export const loadHomeServiceSearchData = cache(async (service: HomeService): Promise<Partial<HomeServiceSearchData>> => {
  const today = flightToday();
  switch (service) {
    case "tour": {
      const data = await staySearch<{ items: HomeTourSearchItem[]; today: string }>("tour");
      return { tour: homeTourSearchData(data.items, data.today) };
    }
    case "hotel": return { hotel: homeHotelSearchData(await staySearch<HomeHotelSearchCatalog>("hotel")) };
    case "flight": {
      const catalog = await loadFlightCatalog({ includeCarriers: false });
      const countries = catalog.offers.some(item => item.scope === "international")
        ? flightCountries(catalog, await loadTravelDirectory()) : [];
      return { flight: { routes: homeFlightRoutes(catalog.offers), today: catalog.today, countries,
        defaultMonths: catalog.defaultMonths, unavailable: catalog.unavailable } };
    }
    case "visa": return { visa: await loadVisaSearch() };
    case "train": {
      const catalog = await readTrains().catch(() => null);
      return { train: { catalog: catalog ?? { offers: [], content: [], today, car_transport: false, default_months: 6 }, unavailable: !catalog } };
    }
    case "bus": {
      const catalog = await readBuses().catch(() => null);
      return { bus: { catalog: catalog ?? { offers: [], content: [] }, today, unavailable: !catalog } };
    }
  }
});

// The admin's complete control preview intentionally requests every control.
export const loadHomeSearchData = cache(async (): Promise<HomeServiceSearchData> => {
  const today = flightToday();
  const data = await Promise.all(homeServices.map(service => loadHomeServiceSearchData(service).catch(reason => {
    // The admin preview must still show its controls during an inventory outage.
    // Public per-service requests keep their retryable 503 response.
    if (service === "tour") return { tour: homeTourSearchData([], today, true) };
    if (service === "hotel") return { hotel: homeHotelSearchData({ items: [], today, unavailable: true,
      stay: { checkin: "", checkout: "", rooms: 1, guests: 2, nights: 1 } }) };
    throw reason;
  })));
  return Object.assign({}, ...data) as HomeServiceSearchData;
});

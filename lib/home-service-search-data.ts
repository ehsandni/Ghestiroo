import "server-only";
import { loadVisaSearch } from "./visa-search-data";
import { cache } from "react";
import { flightToday, mapFlightOffers, parseFlightMonths } from "./flights";
import { homeFlightRoutes } from "./home-flight-search";
import { readPublicCatalog } from "./public-catalog";
import { loadTours } from "@/app/tours/tour-data";
import { loadHotels } from "@/app/hotels/hotel-data";
import { readTrains } from "@/app/trains/train-data";
import { readBuses } from "@/app/buses/data";
import { homeHotelSearchData, homeTourSearchData } from "./home-stay-search";
import type { HomeServiceSearchData } from "./home-service-search";

export const loadHomeSearchData = cache(async (): Promise<HomeServiceSearchData> => {
  const [catalog, tours, hotels, trains, buses, visa] = await Promise.all([
    readPublicCatalog("tickets", "", "flight").catch(() => null), loadTours(), loadHotels({}), readTrains().catch(() => null), readBuses().catch(() => null), loadVisaSearch(),
  ]);
  const today = flightToday();
  return {
    visa,
    flight: { routes: catalog ? homeFlightRoutes(mapFlightOffers(catalog, [], today)) : [], today, defaultMonths: parseFlightMonths(catalog?.flight_default_months), unavailable: catalog === null },
    tour: homeTourSearchData(tours.items, today, tours.unavailable), hotel: homeHotelSearchData(hotels),
    train: { catalog: trains ?? { offers: [], content: [], today, car_transport: false, default_months: 6 }, unavailable: !trains },
    bus: { catalog: buses ?? { offers: [], content: [] }, today, unavailable: !buses },
  };
});

import { ConceptHome } from "@/components/concept-home";
import { flightToday, mapFlightOffers, parseFlightMonths } from "@/lib/flights";
import { homeFlightRoutes } from "@/lib/home-flight-search";
import { readPublicCatalog } from "@/lib/public-catalog";
import { loadTours } from "@/app/tours/tour-data";
import { loadHotels } from "@/app/hotels/hotel-data";
import { readTrains } from "@/app/trains/train-data";
import { readBuses } from "@/app/buses/data";
import { homeHotelSearchData, homeTourSearchData } from "@/lib/home-stay-search";
import type { HomeServiceSearchData } from "@/lib/home-service-search";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [catalog, tours, hotels, trains, buses] = await Promise.all([
    readPublicCatalog("tickets", "", "flight").catch(() => null),
    loadTours(), loadHotels({}), readTrains().catch(() => null), readBuses().catch(() => null)
  ]);
  const today = flightToday();
  const flightSearch = {
    routes: catalog ? homeFlightRoutes(mapFlightOffers(catalog, [], today)) : [],
    today,
    defaultMonths: parseFlightMonths(catalog?.flight_default_months),
    unavailable: catalog === null
  };
  const serviceSearch: HomeServiceSearchData = {
    flight: flightSearch,
    tour: homeTourSearchData(tours.items, today, tours.unavailable),
    hotel: homeHotelSearchData(hotels),
    train: { catalog: trains ?? { offers: [], content: [], today, car_transport: false, default_months: 6 }, unavailable: !trains },
    bus: { catalog: buses ?? { offers: [], content: [] }, today, unavailable: !buses }
  };
  return <ConceptHome preview={false} variant="luxury-minimal" serviceSearch={serviceSearch} />;
}

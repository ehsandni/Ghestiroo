import { hotelDestinations, type Hotel, type HotelCatalog, type HotelScope, type HotelStay } from "@/app/hotels/hotel-model";
import type { Scope, TourItem } from "@/app/tours/tour-model";
import type { TourSearchOptions } from "@/app/tours/tour-search";

export type HomeTourSearchData = {
  optionsByScope: Record<Scope, TourSearchOptions>;
  today: string;
  unavailable: boolean;
};
export type HotelDestinationOption = { value: string; name: string; count: number };
export type HotelSearchOptions = { regions: HotelDestinationOption[]; cities: HotelDestinationOption[] };
export type HomeHotelSearchData = {
  optionsByScope: Record<HotelScope, HotelSearchOptions>;
  stay: HotelStay;
  today: string;
  unavailable: boolean;
};

export type HomeTourSearchItem = Pick<TourItem, "scope" | "destination" | "origin" | "carrier">;
export type HomeHotelSearchCatalog = Pick<HotelCatalog, "today" | "stay" | "unavailable" | "error"> & {
  items: Pick<Hotel, "scope" | "city" | "province" | "country">[];
};

export function homeTourSearchData(items: HomeTourSearchItem[], today: string, unavailable = false): HomeTourSearchData {
  const options = (scope: Scope): TourSearchOptions => {
    const scoped = items.filter(item => item.scope === scope);
    const unique = (key: "destination" | "origin" | "carrier") => [...new Set(scoped.map(item => item[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fa"));
    return { destinations: unique("destination"), origins: unique("origin"), carriers: unique("carrier") };
  };
  return { optionsByScope: { domestic: options("domestic"), international: options("international") }, today, unavailable };
}

export function homeHotelSearchData(catalog: HomeHotelSearchCatalog): HomeHotelSearchData {
  const options = (scope: HotelScope): HotelSearchOptions => ({
    regions: hotelDestinations(catalog.items, scope, scope === "domestic" ? "province" : "country"),
    cities: hotelDestinations(catalog.items, scope, "city"),
  });
  return {
    optionsByScope: { domestic: options("domestic"), international: options("international") },
    stay: catalog.stay, today: catalog.today, unavailable: Boolean(catalog.unavailable || catalog.error),
  };
}

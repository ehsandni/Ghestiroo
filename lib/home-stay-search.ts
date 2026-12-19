import { hotelDestinations, type Hotel, type HotelCatalog, type HotelScope, type HotelStay } from "@/app/hotels/hotel-model";
import type { Scope, TourItem } from "@/app/tours/tour-model";
import type { TourSearchOptions } from "@/app/tours/tour-search";

export type HomeTourSearchData = {
  optionsByScope: Record<Scope, TourSearchOptions>;
  today: string;
  unavailable: boolean;
};
export type HotelDestinationOption = { value: string; name: string; count: number; scope?: HotelScope };
export type HotelSearchOptions = { regions: HotelDestinationOption[]; cities: HotelDestinationOption[] };
export function allHotelSearchOptions(options: Record<HotelScope, HotelSearchOptions>, preferred: HotelScope): HotelSearchOptions {
  const scopes: HotelScope[] = [preferred, preferred === "domestic" ? "international" : "domestic"];
  function combine(key: keyof HotelSearchOptions) {
    const choices = new Map<string, HotelDestinationOption>();
    for (const scope of scopes) for (const option of options[scope][key]) {
      if (!choices.has(option.value)) choices.set(option.value, { ...option, scope });
    }
    return [...choices.values()];
  }
  return { regions: combine("regions"), cities: combine("cities") };
}

export function hotelDestinationScope(options: HotelSearchOptions, destination: string): HotelScope | undefined {
  return [...options.regions, ...options.cities].find(option => option.value === destination)?.scope;
}
export type HomeHotelSearchData = {
  optionsByScope: Record<HotelScope, HotelSearchOptions>;
  stay: HotelStay;
  today: string;
  unavailable: boolean;
};

// Hotels have a single destination picker, with no separate scope switch.
export function homeHotelScope(data?: HomeHotelSearchData): HotelScope {
  const options = data?.optionsByScope;
  const hasPlaces = (items: HotelSearchOptions) => items.regions.length || items.cities.length;
  return options && !hasPlaces(options.international) && hasPlaces(options.domestic) ? "domestic" : "international";
}

export type HomeTourSearchItem = Pick<TourItem, "scope" | "destination" | "origin" | "carrier" | "avina">;
export type HomeHotelSearchCatalog = Pick<HotelCatalog, "today" | "stay" | "unavailable" | "error"> & {
  items: Pick<Hotel, "scope" | "city" | "province" | "country">[];
};

export function tourSearchOptions(items: HomeTourSearchItem[]): TourSearchOptions {
  const unique = (names: string[]) => [...new Set(names.filter(Boolean))].sort((a, b) => a.localeCompare(b, "fa"));
  const variants = items.flatMap(item => item.avina?.periods ?? []);
  return {
    destinations: unique(items.map(item => item.destination)),
    origins: unique([...items.map(item => item.origin), ...variants.map(period => period.origin)]),
    carriers: unique([...items.map(item => item.carrier), ...variants.flatMap(period => period.carriers)]),
  };
}

export function homeTourSearchData(items: HomeTourSearchItem[], today: string, unavailable = false): HomeTourSearchData {
  const options = (scope: Scope) => tourSearchOptions(items.filter(item => item.scope === scope));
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

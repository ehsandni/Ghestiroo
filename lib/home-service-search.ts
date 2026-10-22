import type { VisaSearchData } from "./visa-search";
import type { BusCatalog } from "@/app/buses/model";
import type { Catalog as TrainCatalog } from "@/app/trains/train-model";
import type { HomeFlightSearchData } from "./home-flight-search";
import type { HomeHotelSearchData, HomeTourSearchData } from "./home-stay-search";

export type HomeServiceSearchData = {
  flight: HomeFlightSearchData;
  visa: VisaSearchData;
  tour: HomeTourSearchData;
  hotel: HomeHotelSearchData;
  train: { catalog: TrainCatalog; unavailable: boolean };
  bus: { catalog: BusCatalog; today: string; unavailable: boolean };
};

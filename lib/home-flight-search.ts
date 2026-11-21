import { passengerQuery, type FlightPassengers } from "./flight-passengers";
import type { FlightMonths, FlightOffer, FlightScope } from "./flights";

export type HomeFlightRoute = Pick<FlightOffer, "scope" | "origin" | "destination" | "originCode" | "destinationCode">;
export type HomeFlightSearchData = {
  routes: HomeFlightRoute[];
  today: string;
  defaultMonths: FlightMonths;
  unavailable: boolean;
  countries?: { id: string; name: string; image: string; scope: FlightScope }[];
};
export type HomeFlightDraft = {
  origin: string;
  destination: string;
  departure: string;
  returnDate: string;
  tripType: "one-way" | "round-trip";
};

export const emptyHomeFlightDraft = (): HomeFlightDraft => ({
  origin: "", destination: "", departure: "", returnDate: "", tripType: "one-way"
});

export function homeFlightRoutes(offers: HomeFlightRoute[]): HomeFlightRoute[] {
  const routes = new Map<string, HomeFlightRoute>();
  for (const { scope, origin, destination, originCode, destinationCode } of offers) {
    routes.set(JSON.stringify([scope, origin, destination, originCode, destinationCode]), { scope, origin, destination, originCode, destinationCode });
  }
  return [...routes.values()];
}

export function homeFlightSearchHref(scope: FlightScope, draft: HomeFlightDraft, passengers: FlightPassengers, months: FlightMonths) {
  const query = new URLSearchParams(passengerQuery(passengers));
  query.set("scope", scope);
  query.set("trip_type", draft.tripType);
  query.set("months", String(months));
  for (const [key, value] of [
    ["origin", draft.origin], ["destination", draft.destination], ["departure", draft.departure],
    ["return_date", draft.tripType === "round-trip" ? draft.returnDate : ""]
  ]) {
    if (value) query.set(key, value);
  }
  return `/flights?${query}`;
}

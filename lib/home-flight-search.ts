import { passengerQuery, type FlightPassengers } from "./flight-passengers";
import type { FlightMonths, FlightOffer, FlightScope, SearchFlightOffer } from "./flights";

export type HomeFlightRoute = Pick<FlightOffer, "scope" | "origin" | "destination" | "originCode" | "destinationCode"> & {
  tripType?: FlightOffer["tripType"]; outboundDate?: string; inboundDate?: string; seats?: number;
};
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

export function homeFlightRoutes(offers: (HomeFlightRoute | SearchFlightOffer)[]): HomeFlightRoute[] {
  const routes = new Map<string, HomeFlightRoute>();
  for (const offer of offers) {
    const { scope, origin, destination, originCode, destinationCode } = offer;
    const route: HomeFlightRoute = { scope, origin, destination, originCode, destinationCode };
    if ("outbound" in offer) {
      route.tripType = offer.tripType;
      route.outboundDate = offer.outbound.date;
      route.inboundDate = offer.inbound?.date;
      route.seats = !offer.source && offer.availability === "on_request" ? 0 : offer.capacity || (offer.source ? 0 : 9);
    }
    routes.set(JSON.stringify(route), route);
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

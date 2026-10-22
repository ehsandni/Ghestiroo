import { describe, expect, it } from "vitest";
import { defaultSearchSettings, parseSearchSettings, searchControlKey, searchControls, searchFieldVisible, searchPages, type SearchSurface } from "@/lib/search-boxes";
import { cleanSearchQuery, cleanSearchHref, cleanFlightValues, cleanTrainValues, cleanBusValues, cleanHotelStay, shown, type SearchPolicy } from "@/lib/search-box-filters";
import { matchVisa } from "@/lib/visa-search";
import { searchError as busError, initialFilters as busFilters } from "@/app/buses/model";
import { filtersFrom as trainFilters, searchError as trainError } from "@/app/trains/train-model";
const policy = (surface: SearchSurface, hidden: string[]): SearchPolicy => ({ surface, settings: { enabled: true, hidden, version: 1 } });

describe("search box settings", () => {
  it("registers every actual search surface with unique controls", () => {
    expect(Object.keys(searchPages)).toEqual(["home", "tours", "flights", "trains", "buses", "hotels", "visas"]);
    for (const surface of Object.keys(searchPages) as SearchSurface[]) {
      const controls = searchControls(surface);
      expect(controls.length).toBeGreaterThan(0);
      expect(new Set(controls.map(item => item.id)).size).toBe(controls.length);
    }
  });
  it("namespaces embedded home fields independently of each service page", () => {
    expect(searchControlKey("home", "flight", "origin")).toBe("flight.origin");
    expect(searchControlKey("flights", "flight", "origin")).toBe("origin");
    const home = parseSearchSettings("home", { hidden: ["tab.flight", "flight.origin", "origin", "unknown"] });
    expect(home.hidden).toEqual(["tab.flight", "flight.origin"]);
    expect(searchFieldVisible(home, "home", "flight", "origin")).toBe(false);
    expect(searchFieldVisible(defaultSearchSettings, "flights", "flight", "origin")).toBe(true);
  });
  it("fails safely for malformed input without introducing arbitrary selectors", () => {
    expect(parseSearchSettings("home", null)).toEqual(defaultSearchSettings);
    expect(parseSearchSettings("flights", { hidden: ["origin", "origin", 3, "__proto__", "body"], version: -1, enabled: false })).toEqual({ enabled: false, hidden: ["origin"], version: 0 });
  });
});

describe("hidden search restrictions", () => {
  it("removes hidden fields and old region links before server filtering", () => {
    const result = cleanSearchQuery(policy("tours", ["origin", "destination", "dates", "advanced", "passengers"]), "tour", { origin: "تهران", destination: "کیش", region: "kish", date: "bad", until: "bad", stars: "5", board: "BB", available: "1", direct: "1", travelers: "9", results: "1" });
    expect(result).toEqual({ type: "all", results: "1" });
  });
  it("cleans home URLs independently without losing results and payment choices", () => {
    expect(cleanSearchHref(policy("home", ["flight.origin", "flight.passengers"]), "flight", "/flights?origin=old&destination=IST&adults=9&months=6&results=1#flight-results")).toBe("/flights?destination=IST&months=6&results=1&scope=domestic#flight-results");
  });
  it("falls back from a hidden scope or trip choice", () => {
    expect(cleanSearchQuery(policy("flights", ["scope.domestic", "trip.round"]), "flight", { scope: "domestic", trip_type: "round-trip", return_date: "2030-01-01" })).toEqual({ scope: "international", trip_type: "one-way" });
    expect(cleanSearchQuery(policy("home", ["scope.international"]), "tour", { type: "international" }).type).toBe("domestic");
  });
  it("drops stale flight route, dates and passenger counts", () => {
    const value = cleanFlightValues(policy("flights", ["origin", "departure", "return_date", "passengers"]), { scope: "international" as const, tripType: "round-trip" as const, origin: "old", destination: "IST", departure: "bad", returnDate: "bad", passengers: { adults: 7, children: 2, infants: 1 } });
    expect(value).toMatchObject({ origin: "", destination: "IST", departure: "", returnDate: "", passengers: { adults: 1, children: 0, infants: 0 } });
    expect(shown(policy("flights", ["origin"]), "flight", "swap")).toBe(false);
  });
  it("does not require a hidden bus route field and still validates visible fields", () => {
    const p = policy("buses", ["origin", "departure", "return_date"]);
    const value = cleanBusValues(p,busFilters({ origin: "old", destination: "city:ist", trip: "round", date: "2030-02-01", return_date: "2030-01-01" }));
    expect(busError(value,"2026-01-01",{ origin: true, departure: true, return_date: true })).toBe("");
    expect(busError(value,"2026-01-01")).not.toBe("");
    expect(value.origin).toBe("");
  });
  it("removes train quota/private/count restrictions and optional return validation", () => {
    const p = policy("trains", ["quota", "private", "passengers", "return_date"]);
    const value=cleanTrainValues(p,trainFilters({ quota:"women", private:"1", adults:"7", trip:"round", return_date:"bad" }));
    expect(value).toMatchObject({ quota:"", private:false, counts:{ adults:1,children:0,infants:0,infant_seats:0 }, return_date:"" });
    expect(trainError(value,"2026-01-01",{return_date:true})).toBe("");
    expect(trainFilters(cleanSearchQuery(p,"train",{quota:"women"})).quota).toBe("");
  });
  it("supports a single visible hotel date and neutral guest defaults", () => {
    const p=policy("hotels",["checkout","guests"]);
    expect(cleanHotelStay(p,{checkin:"2030-01-01",checkout:"old",rooms:4,guests:8,nights:9})).toEqual({checkin:"2030-01-01",checkout:"",rooms:1,guests:1,nights:1});
    expect(cleanSearchQuery(p,"hotel",{date:"2030-01-01",until:"old",travelers:"8",rooms:"4"})).toEqual({date:"2030-01-01",travelers:"1",rooms:"1",partial_dates:"1",scope:"domestic"});
  });
  it("matches visa country and type together and ignores hidden legacy filters", () => {
    const record={title:"ویزای توریستی ترکیه",details:{country:"TR",visa_type:"tourist"}};
    expect(matchVisa(record,{country:"TR",visa_type:"tourist",query:"ويزاي"})).toBe(true);
    expect(matchVisa(record,{country:"TR",visa_type:"business"})).toBe(false);
    expect(cleanSearchQuery(policy("visas",["country","visa_type"]),"visa",{country:"TR",destination:"old",visa_type:"business",query:"ویزای"})).toEqual({query:"ویزای"});
  });
});

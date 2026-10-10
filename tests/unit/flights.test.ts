import { describe, expect, it } from "vitest";
import { defaultFlightFilters, filterFlights, mapFlightOffers, mapFlightContent, flightMoney } from "@/lib/flights";
import type { PublishedRecord } from "@/lib/public-catalog";

const record = (details: Record<string, unknown> = {}, overrides: Partial<PublishedRecord> = {}): PublishedRecord => ({
  id: "flight-1", version: 3, title: "پرواز آزمون", currency: "IRT", price: 12_000_000,
  details: { scope: "domestic", transport: "flight", origin: "تهران", destination_text: "کیش", origin_airport: "THR", destination_airport: "KIH", departure: "2030-01-10", time: "08:00", arrival: "10:00", down_payment: 3_000_000, monthly_installment: 750_000, installment_months: 12, availability: "available", luggage: 25, ...details }, ...overrides,
});
const map = (items: PublishedRecord[]) => mapFlightOffers({ items, fields: [] }, [], "2026-10-10");

describe("published flight payment and filtering", () => {
  it("shows an exact deposit plus twelve equal payments in the original currency", () => {
    const [flight] = map([record()]);
    expect(flight.price).toBe(flight.downPayment + 12 * flight.monthly);
    expect(flight.version).toBe(3);
    expect(flightMoney(flight.monthly, flight.currency)).toContain("تومان");
    expect(map([record({ scope: "international" }, { currency: "EUR" })])[0].currency).toBe("EUR");
  });
  it.each([{ monthly_installment: 0 }, { down_payment: null }, { installment_months: 6 }, { departure: "2020-01-01" }, { price_valid_until: "2020-01-01" }, { availability: "sold_out" }, { availability: "closed" }, { scope: "" }, { transport: "train" }])("does not fabricate or publish an invalid offer: %j", details => {
    expect(map([record(details)])).toHaveLength(0);
  });
  it("rejects a mismatched total or foreign currency for domestic flights", () => {
    expect(map([record({}, { price: 1 }), record({}, { currency: "USD" })])).toHaveLength(0);
  });
  it("normalizes Persian route input and filters departure time and baggage", () => {
    const flights = map([record()]);
    expect(filterFlights(flights, { ...defaultFlightFilters(), destination: "كيش", period: "1" })).toHaveLength(1);
    expect(filterFlights(flights, { ...defaultFlightFilters(), luggage: 30 })).toHaveLength(0);
    expect(filterFlights(flights, { ...defaultFlightFilters(), period: "3" })).toHaveLength(0);
  });
  it("never compares unlike currencies numerically", () => {
    const flights = map([record({ scope: "international" }, { id: "usd", currency: "USD" }), record({ scope: "international", down_payment: 10, monthly_installment: 10 }, { id: "eur", currency: "EUR", price: 130 })]);
    expect(filterFlights(flights, { ...defaultFlightFilters("international"), sort: "monthly" }).map(flight => flight.id)).toEqual(["usd", "eur"]);
    expect(filterFlights(flights, { ...defaultFlightFilters("international"), maxMonthly: "9" })).toHaveLength(2);
    expect(filterFlights([flights[1]], { ...defaultFlightFilters("international"), maxMonthly: "9" })).toHaveLength(0);
  });
  it("filters round-trip return dates, both legs and available passenger capacity", () => {
    const flights = map([record({ trip_type: "round-trip", return_date: "2030-01-15", return_time: "15:00", return_stops: 1, return_luggage: 20, capacity: 2 })]);
    const filters = { ...defaultFlightFilters(), tripType: "round-trip" as const, returnDate: "2030-01-15" };
    expect(filterFlights(flights, filters)).toHaveLength(1);
    expect(filterFlights(flights, { ...filters, direct: true })).toHaveLength(1);
    const international = flights.map(flight => ({ ...flight, scope: "international" as const }));
    expect(filterFlights(international, { ...filters, scope: "international", direct: true })).toHaveLength(0);
    expect(filterFlights(flights, { ...filters, luggage: 25 })).toHaveLength(0);
    expect(filterFlights(flights, { ...filters, passengers: { adults: 3, children: 0, infants: 0 } })).toHaveLength(0);
    expect(filterFlights(flights, { ...filters, passengers: { adults: 1, children: 1, infants: 1 } })).toHaveLength(1);
  });
  it("maps only public custom fields and known content placements", () => {
    const flights = mapFlightOffers({ items: [record({ custom_public: "sea", custom_private: "secret" })], fields: [{ key: "custom_public", label: "نوع", type: "select", custom: true, options: [["sea", "دریا"]] }] }, [], "2026-10-10");
    expect(flights[0].custom).toEqual([{ label: "نوع", value: "دریا" }]);
    expect(JSON.stringify(flights)).not.toContain("secret");
    expect(mapFlightContent([record({ placement: "faq", scope: "" }), record({ placement: "unsupported" })])).toHaveLength(1);
  });
});

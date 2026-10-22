import { describe, expect, it } from "vitest";
import { defaultFlightFilters, filterFlights, mapFlightOffers, mapFlightContent, flightMoney, flightWithPlan, parseFlightMonths } from "@/lib/flights";
import type { PublishedRecord } from "@/lib/public-catalog";

const record = (details: Record<string, unknown> = {}, overrides: Partial<PublishedRecord> = {}): PublishedRecord => ({
  id: "flight-1", version: 3, title: "پرواز آزمون", currency: "IRT", price: 12_000_000,
  details: { scope: "domestic", transport: "flight", origin: "تهران", destination_text: "کیش", origin_airport: "THR", destination_airport: "KIH", departure: "2030-01-10", time: "08:00", arrival: "10:00", down_payment: 3_000_000, monthly_installment: 750_000, installment_months: 12, availability: "available", luggage: 25, ...details }, ...overrides,
});
const map = (items: PublishedRecord[]) => mapFlightOffers({ items, fields: [] }, [], "2026-10-10");

it("shows both flight trip types when both trip controls are hidden", () => {
  const offers=map([record(),record({trip_type:"round-trip",return_date:"2030-01-15",return_time:"12:00"},{id:"round"})]);
  expect(filterFlights(offers,defaultFlightFilters("domestic"),{allTripTypes:true}).map(item=>item.id)).toEqual(["flight-1","round"]);
  expect(filterFlights(offers,defaultFlightFilters("domestic"))).toHaveLength(1);
});

it("reuses current company names and logos for outbound and return flights", () => {
  const carrier = (id: string, title: string, image: string): PublishedRecord => ({ id, title, price: 0, currency: "IRT", details: { transport: "flight", image } });
  const ticket = record({ airline: "out-carrier", return_airline: "back-carrier", trip_type: "round-trip", return_date: "2030-01-15", return_time: "12:00" });
  const carriers = [carrier("out-carrier", "شرکت رفت", "a".repeat(32)), carrier("back-carrier", "شرکت برگشت", "b".repeat(32))];
  const [offer] = mapFlightOffers({ items: [ticket], fields: [] }, carriers, "2026-10-10");
  expect(offer.outbound.airline).toBe("شرکت رفت");
  expect(offer.outbound.logo).toBe(`/api/catalog/media/${"a".repeat(32)}`);
  expect(offer.inbound?.logo).toBe(`/api/catalog/media/${"b".repeat(32)}`);
  carriers[0].title = "نام جدید";
  carriers[0].details.image = "c".repeat(32);
  const [updated] = mapFlightOffers({ items: [ticket], fields: [] }, carriers, "2026-10-10");
  expect(updated.outbound.airline).toBe("نام جدید");
  expect(updated.outbound.logo).toContain("c".repeat(32));
  expect(ticket.details.image).toBeUndefined();
});

describe("published flight payment and filtering", () => {
  const plans = [
    { months: 3, price: 11259999, down_payment: 3000000, monthly_installment: 2753333 },
    { months: 4, price: 11680000, down_payment: 3000000, monthly_installment: 2170000 },
    { months: 6, price: 12520002, down_payment: 3000000, monthly_installment: 1586667 },
    { months: 9, price: 13780002, down_payment: 3000000, monthly_installment: 1197778 },
    { months: 12, price: 15039996, down_payment: 3000000, monthly_installment: 1003333 },
  ];
  const flexible = () => record({ cash_price: 10000000, installment_months: 6, down_payment: 3000000, monthly_installment: 1586667, installment_plans: plans }, { price: 12520002 });
  it("defaults to six months and selects server-approved prices before filtering and sorting", () => {
    const [flight] = map([flexible()]);
    expect(defaultFlightFilters().months).toBe(6);
    expect(parseFlightMonths("9")).toBe(9);
    expect(parseFlightMonths("12", 4)).toBe(12);
    expect(parseFlightMonths(["3"], 6)).toBe(6);
    for (const plan of plans) {
      const selected = flightWithPlan(flight, plan.months);
      expect(selected.price).toBe(selected.downPayment + plan.months * selected.monthly);
      expect(selected.monthly).toBe(plan.monthly_installment);
      expect(selected.downPayment).toBe(3000000);
      expect(selected.currency).toBe("IRT");
    }
    expect(filterFlights([flight], { ...defaultFlightFilters(), months: 3, maxMonthly: "2000000" })).toHaveLength(0);
    expect(filterFlights([flight], { ...defaultFlightFilters(), months: 9, maxMonthly: "2000000" })[0].months).toBe(9);
    expect(flight.months).toBe(6); // selecting does not mutate the base offer
    expect(flightWithPlan(map([record()])[0], 3).months).toBe(12);
  });
  it("rejects incomplete or inconsistent selectable plans instead of inventing prices", () => {
    const item = flexible();
    for (const bad of [plans.slice(1), [...plans, plans[0]], plans.map(p => ({ ...p, price: 1 })), plans.map(p => p.months === 12 ? { ...p, down_payment: p.down_payment + 1, price: p.price + 1 } : p)]) {
      expect(map([{ ...item, details: { ...item.details, installment_plans: bad } }])).toHaveLength(0);
    }
    expect(() => flightWithPlan(map([item])[0], 8)).toThrow("FLIGHT_PLAN_UNAVAILABLE");
  });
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

it("combines airline and time checkboxes with OR within each group",()=>{
 const [base]=map([record()]);
 const offers=["a","b","c"].map((airline,i)=>({...base,id:airline,outbound:{...base.outbound,airline,time:["08:00","15:00","22:00"][i]}}));
 expect(filterFlights(offers,{...defaultFlightFilters(),airline:'["a","b"]',period:'["1","2"]'}).map(o=>o.id)).toEqual(["a","b"]);
 expect(filterFlights(offers,{...defaultFlightFilters(),airline:'["a","b"]',period:"1"}).map(o=>o.id)).toEqual(["a"]);
});

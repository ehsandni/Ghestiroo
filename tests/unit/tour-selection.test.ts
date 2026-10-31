import { describe, expect, it } from "vitest";
import type { PublishedRecord } from "@/lib/public-catalog";
import type { TourConfiguration, TourHotel, TourTransport } from "@/lib/tour-configuration";
import { selectionFor, selectionQuery } from "@/app/tours/tour-selection";
import { paymentFor } from "@/app/tours/tour-model";
import { safeAuthReturn, safePurchaseReturn, purchaseAccountHref } from "@/lib/purchase-return";

const transport = (id: string, departure_id: string, mode: TourTransport["transport"] = "flight"): TourTransport => ({
  id, departure_id, transport: mode, title: `${id} رفت‌وبرگشت`, carrier: "شرکت سفر", return_carrier: "شرکت سفر",
  outbound_number: "100", outbound_time: "09:00", outbound_arrival_time: "11:00", return_number: "101", return_time: "18:00", return_arrival_time: "20:00",
  amount: 1_000_000, availability: "available", capacity: 9,
});
const hotel = (id: string, departure_id: string, transport_id = ""): TourHotel => ({
  id, departure_id, transport_id, hotel_id: `hotel-${id}`, title: `هتل ${id}`, image: "", stars: 4, room: "دوتخته", board: "BB", nights: 4,
  amount: 2_000_000, availability: "available", capacity: 9,
});
const configuration = (): TourConfiguration => ({
  id: "tour-1", title: "تور انتخابی", version: 1, mode: "configurable", scope: "domestic", currency: "IRT",
  default_months: 12, months: [3, 4, 6, 9, 12], price_basis: "هر نفر در اتاق دوتخته", valid_until: "2030-12-31",
  visa: { mode: "not_required", amount: 0 },
  departures: [
    { id: "D1", date: "2030-04-01", return_date: "2030-04-05", availability: "available", capacity: 9 },
    { id: "D2", date: "2030-05-01", return_date: "2030-05-05", availability: "available", capacity: 9 },
  ],
  transports: [transport("T1", "D1"), transport("T2", "D1", "train"), transport("T3", "D2", "bus")],
  hotels: [hotel("H1", "D1"), hotel("H2", "D1", "T2"), hotel("H3", "D2", "T3")],
});

describe("tour selection dependencies", () => {
  it("defaults to the first eligible date but requires a choice among multiple transports", () => {
    expect(selectionFor(configuration(), {})).toEqual({ departure: "D1", transport: "", hotel: "", months: 12, travelers: 1 });
  });
  it("selects fixed transport and hotel without requiring artificial choices", () => {
    expect(selectionFor(configuration(), { departure: "D2" })).toEqual({ departure: "D2", transport: "T3", hotel: "H3", months: 12, travelers: 1 });
  });
  it("keeps the searched departure date when entering details, with explicit choice taking priority", () => {
    expect(selectionFor(configuration(), { date: "2030-05-01" })).toMatchObject({ departure: "D2", transport: "T3", hotel: "H3" });
    expect(selectionFor(configuration(), { date: "2030-05-01", departure: "D1" })).toMatchObject({ departure: "D1" });
    expect(selectionFor(configuration(), { date: ["2030-05-01", "2030-04-01"] })).toMatchObject({ departure: "D1" });
    const config = configuration(); config.departures[1].capacity = 1;
    expect(selectionFor(config, { date: "2030-05-01", travelers: "2" })).toMatchObject({ departure: "D1", travelers: 2 });
  });
  it("preserves a valid complete bookmarked choice", () => {
    expect(selectionFor(configuration(), { departure: "D1", transport: "T2", hotel: "H2", months: "9", travelers: "3" }))
      .toEqual({ departure: "D1", transport: "T2", hotel: "H2", months: 9, travelers: 3 });
  });
  it("clears choices from another departure, then chooses only fixed downstream options", () => {
    expect(selectionFor(configuration(), { departure: "D2", transport: "T2", hotel: "H2" }))
      .toMatchObject({ departure: "D2", transport: "T3", hotel: "H3" });
    expect(selectionFor(configuration(), { departure: "D1", transport: "T3", hotel: "H3" }))
      .toMatchObject({ departure: "D1", transport: "", hotel: "" });
  });
  it("does not retain a hotel restricted to another transport", () => {
    expect(selectionFor(configuration(), { departure: "D1", transport: "T1", hotel: "H2" })).toMatchObject({ transport: "T1", hotel: "H1" });
    expect(selectionFor(configuration(), { departure: "D1", transport: "T2" })).toMatchObject({ transport: "T2", hotel: "" });
  });
  it("does not select a hotel until its transport is selected", () => {
    expect(selectionFor(configuration(), { departure: "D1", hotel: "H1" })).toMatchObject({ transport: "", hotel: "" });
  });
  it("rejects arrays and unknown choice IDs without sending them to the quote service", () => {
    expect(selectionFor(configuration(), { departure: ["D1", "D2"], transport: "unknown", hotel: ["H1", "H2"], months: ["3", "12"], travelers: ["2", "3"] }))
      .toEqual({ departure: "D1", transport: "", hotel: "", months: 12, travelers: 1 });
  });
  it.each(["3", "4", "6", "9", "12"])("preserves supported %s-month selection", months => {
    expect(selectionFor(configuration(), { months }).months).toBe(Number(months));
  });
  it("uses the configured default for unsupported months and ignores invalid traveler counts", () => {
    const config = { ...configuration(), default_months: 6 as const };
    for (const months of ["0", "1", "5", "24", "12.0", "bad"]) expect(selectionFor(config, { months }).months).toBe(6);
    for (const travelers of ["0", "10", "-1", "2.5", "Infinity", "many"]) expect(selectionFor(config, { travelers }).travelers).toBe(1);
  });
  it.each(["departures", "transports", "hotels"] as const)("enforces known capacity for on-request %s just like the quote backend", kind => {
    const config = configuration();
    const option = kind === "departures" ? config.departures[1] : kind === "transports" ? config.transports[2] : config.hotels[2];
    option.availability = "on_request"; option.capacity = 2;
    const selected = selectionFor(config, { departure: "D2", transport: "T3", hotel: "H3", travelers: "3" });
    if (kind === "departures") expect(selected.departure).not.toBe("D2");
    if (kind === "transports") expect(selected.transport).toBe("");
    if (kind === "hotels") expect(selected.hotel).toBe("");
  });
  it("keeps unknown capacity available for inquiry without inventing inventory", () => {
    const config = configuration();
    for (const option of [config.departures[1], config.transports[2], config.hotels[2]]) { option.availability = "on_request"; option.capacity = null; }
    expect(selectionFor(config, { departure: "D2", transport: "T3", hotel: "H3", travelers: "9" }))
      .toMatchObject({ departure: "D2", transport: "T3", hotel: "H3", travelers: 9 });
  });
  it("returns an incomplete selection when no eligible departure remains", () => {
    const config = configuration();
    config.departures.forEach(option => { option.capacity = 1; });
    expect(selectionFor(config, { departure: "D2", transport: "T3", hotel: "H3", travelers: "2" }))
      .toEqual({ departure: "", transport: "", hotel: "", months: 12, travelers: 2 });
  });
  it("preserves each installment period and a custom deposit across URL restoration", () => {
    const config = configuration();
    for (const months of config.months) for (const deposit_percent of [30, 50, 90]) {
      const selection = selectionFor(config, { departure: "D1", transport: "T1", hotel: "H1", months: String(months), deposit_percent: String(deposit_percent) });
      expect(selection.months).toBe(months);
      expect(selection.deposit_percent).toBe(deposit_percent);
      expect(selectionFor(config, Object.fromEntries(new URLSearchParams(selectionQuery(selection))))).toEqual(selection);
    }
    expect(selectionFor(config, { deposit_percent: "99" }).deposit_percent).toBeUndefined();
  });
  it("round-trips the complete selection and omits incomplete empty identifiers", () => {
    const config = configuration();
    const selection = selectionFor(config, { departure: "D1", transport: "T2", hotel: "H2", travelers: "4", months: "6" });
    expect(selectionFor(config, Object.fromEntries(new URLSearchParams(selectionQuery(selection))))).toEqual(selection);
    const partial = new URLSearchParams(selectionQuery(selectionFor(config, {})));
    expect(partial.has("transport")).toBe(false);
    expect(partial.has("hotel")).toBe(false);
    expect(partial.get("months")).toBe("12");
  });
  it("preserves underscore tour identifiers and choices through login without personal fields", () => {
    const selection = "/tours/tour_test?departure=D_1&transport=T_1&hotel=H_1&months=12&travelers=3";
    expect(safePurchaseReturn(selection)).toBe(selection);
    expect(safePurchaseReturn(`${selection}&nationalId=private&accepted_fingerprint=secret`)).toBe(selection);
    const account = purchaseAccountHref(selection);
    expect(new URL(account, "https://travel.test").searchParams.get("returnTo")).toBe(selection);
    expect(safeAuthReturn(account)).toBe(account);
  });
});

const pricedRecord = (details: Record<string, unknown> = {}, currency = "EUR"): PublishedRecord => ({
  id: "tour-1", title: "تور قیمت‌دار", price: 999, currency,
  details: { scope: "international", price_mode: "configurable", price_basis: "هر نفر در اتاق دوتخته", price_valid_until: "2030-12-31",
    starting_plan: { cash_price: 1000, down_payment: 300, monthly_installment: 100, price: 1500 }, ...details },
});

describe("configurable tour listing starting price", () => {
  it("uses the server's actual compatible 12-month starting plan, not a stale record total", () => {
    expect(paymentFor(pricedRecord(), "2030-01-01")).toEqual({ down: 300, monthly: 100, total: 1500, cashPrice: 1000, currency: "EUR", basis: "هر نفر در اتاق دوتخته", validUntil: "2030-12-31" });
    expect(paymentFor(pricedRecord({}, "USD"), "2030-01-01")?.currency).toBe("USD");
    expect(paymentFor(pricedRecord({ scope: "domestic" }, "IRT"), "2030-01-01")?.currency).toBe("IRT");
  });
  it("does not synthesize a starting price if there is no compatible priced combination", () => {
    for (const starting_plan of [undefined, null, [], {}, "1500", { cash_price: 1000 }])
      expect(paymentFor(pricedRecord({ starting_plan }), "2030-01-01")).toBeNull();
  });
  it("rejects malformed installments, unsafe amounts and a total from a different period", () => {
    for (const starting_plan of [
      { down_payment: 300, monthly_installment: 100, price: 1499 },
      { down_payment: 300, monthly_installment: 100, price: 900 },
      { down_payment: 0, monthly_installment: 100, price: 1200 },
      { down_payment: 300, monthly_installment: 0, price: 300 },
      { down_payment: 300, monthly_installment: 1.5, price: 318 },
      { down_payment: -300, monthly_installment: 100, price: 900 },
      { down_payment: "300", monthly_installment: 100, price: 1500 },
      { down_payment: 9_000_000_000_001, monthly_installment: 100, price: 9_000_000_001_201 },
    ]) expect(paymentFor(pricedRecord({ starting_plan }), "2030-01-01")).toBeNull();
  });
  it("requires a current real validity date and a stated pricing basis", () => {
    for (const details of [{ price_valid_until: "2029-12-31" }, { price_valid_until: "2030-02-31" }, { price_valid_until: "" }, { price_basis: "" }])
      expect(paymentFor(pricedRecord(details), "2030-01-01")).toBeNull();
  });
  it("never treats currencies as interchangeable", () => {
    expect(paymentFor(pricedRecord({}, "IRT"), "2030-01-01")).toBeNull();
    expect(paymentFor(pricedRecord({ scope: "domestic" }, "USD"), "2030-01-01")).toBeNull();
    expect(paymentFor(pricedRecord({}, "TRY"), "2030-01-01")).toBeNull();
  });
});

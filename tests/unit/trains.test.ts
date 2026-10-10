import { describe, expect, it } from "vitest";
import {
  dateValid,
  filterOffers,
  filtersFrom,
  normalize,
  parseCounts,
  queryFor,
  searchError,
  type Offer,
} from "@/app/trains/train-model";
import { safeTrainReturn } from "@/app/trains/train-return";
const station = (id: string) => ({ id, title: id, city: id, aliases: "" });
const offer = (patch: Partial<Offer> = {}): Offer => ({
  id: "out",
  version: 1,
  title: "test",
  origin: station("a"),
  destination: station("b"),
  carrier: { id: "c", title: "c" },
  vehicle: {
    id: "v",
    title: "v",
    number: "1",
    wagon: "compartment",
    beds: 4,
    grade: "g",
    amenities: "برق\nپذیرایی",
  },
  departure: "2030-01-10",
  time: "21:00",
  arrival_date: "2030-01-11",
  arrival: "08:00",
  duration_minutes: 660,
  days: 1,
  availability: "available",
  quota: "general",
  capacity: 12,
  private_compartment: true,
  policy: null,
  adult_quote: {
    principal: 1000000,
    upfront_extras: 0,
    down_payment: 300000,
    monthly_installment: 100333,
    months: 12,
    total: 1503996,
    currency: "IRT",
  },
  extras: [],
  stops: [],
  catering: "",
  luggage: "",
  documents: "",
  station_rules: "",
  refund_rules: "",
  change_rules: "",
  body: "",
  image: "",
  alt: "",
  price_valid_until: "2030-01-10",
  ...patch,
});
describe("rail search", () => {
  it("normalizes Persian/Arabic letters and spacing", () =>
    expect(normalize("ايستگاه شيراز كاشان")).toBe(
      normalize("ایستگاه‌ شیراز کاشان"),
    ));
  it("validates dates without shifting timezones", () => {
    expect(dateValid("2030-02-30")).toBe(false);
    expect(dateValid("2032-02-29")).toBe(true);
    expect(
      searchError(filtersFrom({ date: "2020-01-01" }), "2026-10-10"),
    ).toContain("تاریخ");
  });
  it("rejects same station and early return", () => {
    expect(
      searchError(filtersFrom({ origin: "a", destination: "a" }), "2026-10-10"),
    ).toContain("متفاوت");
    expect(
      searchError(
        filtersFrom({
          trip: "round",
          date: "2030-01-12",
          return_date: "2030-01-11",
        }),
        "2026-10-10",
      ),
    ).toContain("برگشت");
  });
  it("keeps rail counts independent of flight seat limits", () => {
    expect(
      parseCounts({
        adults: "10",
        infants: "2",
        children: "0",
        infant_seats: "1",
      }),
    ).not.toBeNull();
    expect(parseCounts({ adults: "-1" })).toBeNull();
    expect(parseCounts({ adults: "20", infants: "1" })).toBeNull();
  });
  it("roundtrips URL filters without identity data", () => {
    const f = filtersFrom({
      origin: "a",
      date: "2030-01-10",
      quota: "women",
      adults: "2",
      private: "1",
      carrier: "c",
      budget: "200000",
    });
    expect(filtersFrom(Object.fromEntries(queryFor(f)))).toEqual(f);
    expect(
      safeTrainReturn(
        "/trains/passengers?legs=a%2Cb&adults=2&document_number=secret",
      ),
    ).toBe("/trains/passengers?legs=a%2Cb&adults=2");
    expect(safeTrainReturn("//evil.example/trains")).toBeNull();
  });
  it("matches station IDs and filters rail features", () => {
    const items = [
      offer(),
      offer({
        id: "two",
        vehicle: { ...offer().vehicle, wagon: "saloon" },
        private_compartment: false,
      }),
    ];
    expect(
      filterOffers(
        items,
        filtersFrom({
          origin: "a",
          destination: "b",
          private: "1",
          amenity: "برق",
        }),
      ).map((o) => o.id),
    ).toEqual(["out"]);
    expect(filterOffers(items, filtersFrom({ origin: "missing" }))).toEqual([]);
  });
  it("selects a reverse leg only after outbound arrival", () => {
    const back = offer({
      id: "back",
      origin: station("b"),
      destination: station("a"),
      departure: "2030-01-11",
      time: "09:00",
    });
    const tooEarly = { ...back, id: "early", time: "07:00" };
    expect(
      filterOffers(
        [offer(), back, tooEarly],
        filtersFrom({
          origin: "a",
          destination: "b",
          trip: "round",
          return_date: "2030-01-11",
          outbound: "out",
        }),
      ).map((o) => o.id),
    ).toEqual(["back"]);
  });
  it("keeps inquiry separate from cheapest priced offers", () => {
    const items = [offer({ id: "inquiry", adult_quote: null }), offer()];
    expect(
      filterOffers(items, filtersFrom({ sort: "monthly" })).map((o) => o.id),
    ).toEqual(["out", "inquiry"]);
    expect(
      filterOffers(items, filtersFrom({ budget: "110000" })).map((o) => o.id),
    ).toEqual(["out"]);
  });
});

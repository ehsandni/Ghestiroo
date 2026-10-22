import { describe, expect, it } from "vitest";
import {
  dateValid,
  filterOffers,
  filtersFrom,
  normalize,
  parseCounts,
  parseMonths,
  offerForMonths,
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
    months: 6,
    total: 1503996,
    currency: "IRT",
  },
  extras: [],
  fare_available: { adults: true, children: true, infants: true, infant_seats: true },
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

it("keeps the chosen outbound route authoritative when return search fields are hidden", () => {
  const out=offer();
  const back=offer({id:"back",origin:station("b"),destination:station("a"),departure:"2030-01-12",arrival_date:"2030-01-13"});
  const wrong=offer({id:"wrong",origin:station("c"),destination:station("a"),departure:"2030-01-12",arrival_date:"2030-01-13"});
  expect(filterOffers([out,back,wrong],filtersFrom({trip:"round",outbound:"out",quota:""})).map(item=>item.id)).toEqual(["back"]);
});
describe("rail search", () => {
  it("defaults to six months and preserves the selected period in navigation", () => {
    expect(filtersFrom({}).months).toBe(6);
    expect(filtersFrom({}, 9).months).toBe(9);
    for (const months of [3,4,6,9,12]) {
      const f = filtersFrom({months: String(months)});
      expect(filtersFrom(Object.fromEntries(queryFor(f))).months).toBe(months);
      expect(safeTrainReturn(`/trains/passengers?legs=out&months=${months}`)).toContain(`months=${months}`);
    }
    expect(parseMonths("5")).toBe(6);
  });
  it("uses server period quotes for prices, budgets and sorting", () => {
    const base = offer().adult_quote!;
    const a = offer({adult_quotes: {"3": {...base, months:3, monthly_installment:300000}, "6": base}});
    const b = offer({id:"two", adult_quotes: {"3": {...base, months:3, monthly_installment:200000}, "6": {...base, monthly_installment:150000}}});
    expect(offerForMonths(a,3).adult_quote?.months).toBe(3);
    expect(filterOffers([a,b],filtersFrom({months:"3",sort:"monthly"})).map(o=>o.id)).toEqual(["two","out"]);
    expect(filterOffers([a,b],filtersFrom({months:"6",sort:"monthly"})).map(o=>o.id)).toEqual(["out","two"]);
    expect(filterOffers([a,b],filtersFrom({months:"3",budget:"250000"})).map(o=>o.id)).toEqual(["two"]);
    expect(offerForMonths(a,9).adult_quote).toBeNull();
  });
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
  it("shows adult-only offers as available and requires only selected fares", () => {
    const o = offer({ fare_available: { adults: true, children: false, infants: false, infant_seats: false } });
    expect(filterOffers([o], filtersFrom({}))[0].availability).toBe("available");
    for (const group of ["children", "infants", "infant_seats"]) {
      const selected = filterOffers([o], filtersFrom({ [group]: "1" }))[0];
      expect(selected.availability).toBe("on_request");
      expect(selected.adult_quote).toBeNull();
    }
    expect(filterOffers([o], filtersFrom({ children: "1", budget: "110000" }))).toEqual([]);
    expect(o.availability).toBe("available");
  });
  it("checks the mandatory infant seat fare for private compartments", () => {
    const o = offer({
      policy: { private_infant_seat: true } as NonNullable<Offer["policy"]>,
      fare_available: { adults: true, children: false, infants: false, infant_seats: true },
    });
    expect(filterOffers([o], filtersFrom({ infants: "1" }))[0].availability).toBe("on_request");
    expect(filterOffers([o], filtersFrom({ infants: "1", private: "1" }))[0].availability).toBe("available");
    const noSeat = { ...o, fare_available: { ...o.fare_available, infants: true, infant_seats: false } };
    expect(filterOffers([noSeat], filtersFrom({ infants: "1", private: "1" }))[0].availability).toBe("on_request");
  });
  it("preserves explicit inquiry, sold out and closed states", () => {
    for (const availability of ["on_request", "sold_out", "closed"] as const) {
      expect(filterOffers([offer({ availability })], filtersFrom({}))[0].availability).toBe(availability);
    }
  });
});

it("combines carrier and compartment checkboxes and restores them from URLs",()=>{
 const base=offer();
 const offers=["a","b","c"].map((id,i)=>({...base,id,carrier:{id,title:id},vehicle:{...base.vehicle,beds:[4,6,8][i]}}));
 const filters=filtersFrom({carrier:'["a","b"]',beds:'["4","6"]'});
 expect(filterOffers(offers,filters).map(o=>o.id)).toEqual(["a","b"]);
 expect(filtersFrom(Object.fromEntries(queryFor(filters))).beds).toBe(filters.beds);
});

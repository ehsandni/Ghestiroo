import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BusBrowser } from "@/app/buses/bus-browser";
import { compatibleReturn, returnFilters, searchError, passengerCount, busSearchHref, comparisonCurrency, contentForScope, filterOffers, initialFilters, installmentMonths, quoteForMonths, money, localDay, matchesPlace, normalize, placeOptions, restoreFilters, switchScope, validDate, type BusContent, type BusOffer, type Money } from "@/app/buses/model";
// These tests render static scope/filter markup without the app layout. Real
// eligibility and purchase interactions are covered by the purchase browser suite.
vi.mock("@/components/purchase-guard", () => ({
  usePurchaseGuard: () => ({ pending: false, run: () => { throw new Error("Static markup tests must not initiate purchases"); } }),
}));
function service(id="one", change:Partial<BusOffer>={}):BusOffer {
  return { id, revision:"v1",title:id,scope:"domestic",company:{id:"company",title:"آزمون"},vehicle:null,origin:{id:"west",title:"غرب",city_id:"tehran",city:"تهران",address:"آزمایشی",timezone:"Asia/Tehran",country:"IR"},destination:{id:"kaveh",title:"کاوه",city_id:"isfahan",city:"اصفهان",address:"آزمایشی",timezone:"Asia/Tehran",country:"IR"},boarding:null,alighting:null,departure:"2030-01-10T20:00:00Z",departure_date:"2030-01-10",arrival:"2030-01-11T02:00:00Z",arrival_approximate:true,duration_minutes:360,availability:"on_request",capacity:null,inventory_mode:"manual",inventory_updated:null,inventory_until:null,layout:null,seat_states:[],max_passengers:6,policy:null,currency:"IRT",unit_quote:null,extras:[],amenities:["تهویه"],terms:{},stops:[],...change };
}
describe("bus routes and filters",()=>{
  it("keeps city and terminal identities separate and covers multiple terminals",()=>{
    const one=service(),two=service("two",{origin:{...one.origin,id:"south",title:"جنوب"}});
    expect(placeOptions([one,two],"origin")).toHaveLength(3);
    expect(filterOffers([one,two],initialFilters({origin:"city:tehran"}))).toHaveLength(2);
    expect(filterOffers([one,two],initialFilters({origin:"terminal:west"}))).toHaveLength(1);
    expect(matchesPlace(one.origin,"تهران")).toBe(false);
  });
  it("normalizes Persian/Arabic characters and validates calendar dates",()=>{
    expect(normalize("پايانه‌ كاوه")).toBe(normalize("پایانه کاوه"));
    expect(validDate("2030-02-30")).toBe(false);expect(validDate("2030-01-10")).toBe(true);
  });
  it("distinguishes missing service, sold out and unknown capacity",()=>{
    const one=service(),full=service("full",{availability:"sold_out",capacity:0});
    expect(filterOffers([one,full],initialFilters({date:"2030-01-11"}))).toEqual([]);
    expect(filterOffers([one,full],initialFilters({availability:"sold_out"}))).toEqual([full]);
    expect(one.capacity).toBeNull();
  });
  it("does not compare foreign currencies and puts unknown durations last",()=>{
    const usd=service("usd",{currency:"USD",duration_minutes:null}),eur=service("eur",{currency:"EUR",duration_minutes:100});
    expect(comparisonCurrency([usd,eur])).toBeNull();
    expect(filterOffers([usd,eur],initialFilters({sort:"duration"})).map(o=>o.id)).toEqual(["eur","usd"]);
    expect(filterOffers([usd,eur],initialFilters({budget:"1"}))).toHaveLength(2);
  });
  it("uses local date at midnight and preserves incoming passenger count",()=>{
    expect(localDay("2030-01-10T21:00:00Z","Asia/Tehran")).toBe("2030-01-11");
    expect(initialFilters({travelers:"4"}).travelers).toBe("4");
  });
});

describe("bus installment selection", () => {
  const price = (months: number, monthly: number): Money => ({ cash: 1000000, down_payment: 300000, monthly_installment: monthly, months, upfront_extra: 0, total: 300000 + months * monthly });
  const offers = [
    service("one", { unit_quote: price(6, 158667), installment_quotes: { "3": price(3, 275333), "6": price(6, 158667) } }),
    service("two", { unit_quote: price(6, 180000), installment_quotes: { "3": price(3, 270000), "6": price(6, 180000) } })
  ];
  it("defaults to six months and validates incoming periods", () => {
    expect(initialFilters().months).toBe("6");
    expect(installmentMonths("۹")).toBe(9);
    for (const invalid of ["12", "5", "-3", "NaN", "0", "6.1"]) expect(initialFilters({ months: invalid }).months).toBe("6");
    const filters = initialFilters({ months: "9", date: "2030-01-10", travelers: "3" });
    expect(switchScope(filters, "international").months).toBe("9");
    expect(restoreFilters(Object.fromEntries(new URLSearchParams(filters)), offers).months).toBe("9");
  });
  it("uses the selected server quote for sorting and monthly budget filtering", () => {
    expect(filterOffers(offers, initialFilters({ months: "3", sort: "monthly" })).map(o => o.id)).toEqual(["two", "one"]);
    expect(filterOffers(offers, initialFilters({ months: "6", sort: "monthly" })).map(o => o.id)).toEqual(["one", "two"]);
    expect(filterOffers(offers, initialFilters({ months: "3", budget: "200000" }))).toEqual([]);
    expect(filterOffers(offers, initialFilters({ months: "6", budget: "160000" })).map(o => o.id)).toEqual(["one"]);
    expect(quoteForMonths(offers[0], 9)).toBeNull();
    expect(quoteForMonths(service("legacy", { unit_quote: price(12, 100333) }), 6)).toBeNull();
  });
  it.each([3, 6])("renders the selected %i-month button and does not invent a missing interest rate", months => {
    const html = renderToStaticMarkup(createElement(BusBrowser, { catalog: { offers: [offers[0]], content: [] }, initial: { results: "1", months: String(months) }, today: "2026-10-11", unavailable: false }));
    expect(html).toContain("خرید اقساطی");
    expect(html).toContain(`aria-pressed="true"><b>${months.toLocaleString("fa-IR")}</b><small>ماه</small>`);
    expect(html).toContain("شرایط این پیشنهاد نیازمند تأیید کارشناس است.");
    expect(html).toContain('data-ticket-payment="true"');
    expect(html).toContain('type="checkbox"');
  });
});

describe("domestic and international bus journeys", () => {
  const domestic = service();
  const international = service("foreign", { scope: "international", currency: "USD", destination: { ...domestic.destination, id: "istanbul-terminal", city_id: "istanbul", city: "استانبول", title: "پایانه آزمایشی", country: "TR", timezone: "Europe/Istanbul" } });
  const offers = [domestic, international];

  it.each([{ offers: [] }, { offers: [domestic] }])("always renders both scope choices, including when no foreign service is published (%j)", ({ offers: available }) => {
    const html = renderToStaticMarkup(createElement(BusBrowser, { catalog: { offers: available, content: [] }, initial: { results: "1", scope: "international" }, today: "2026-10-10", unavailable: false }));
    expect(html).toMatch(/aria-pressed="false"[^>]*>اتوبوس داخلی<\/button>/);
    expect(html).toMatch(/aria-pressed="true"[^>]*>اتوبوس خارجی<\/button>/);
    expect(html).toContain("هنوز سرویس اتوبوس خارجی منتشر نشده است");
    expect(html).not.toContain('aria-label="one"');
  });

  it("keeps the requested scope and query in a retry after a catalog failure", () => {
    const html = renderToStaticMarkup(createElement(BusBrowser, { catalog: { offers: [], content: [] }, initial: { results: "1", scope: "international", travelers: "3", destinationText: "استانبول" }, today: "2026-10-10", unavailable: true }));
    expect(html).toContain("دریافت سرویس‌ها کامل نشد");
    expect(html).toMatch(/aria-pressed="true"[^>]*>اتوبوس خارجی<\/button>/);
    const retry = html.match(/href="(\/buses\?[^\"]+)"[^>]*>تلاش دوباره/);
    expect(retry).not.toBeNull();
    const query = new URL(retry![1].replaceAll("&amp;", "&"), "https://example.invalid").searchParams;
    expect(query.get("scope")).toBe("international");
    expect(query.get("travelers")).toBe("3");
    expect(query.get("months")).toBe("6");
    expect(html).not.toContain("هنوز سرویس اتوبوس خارجی منتشر نشده است");
  });

  it("clears incompatible route, company and currency filters while keeping date and group size", () => {
    const previous = initialFilters({ scope: "international", destination: "city:istanbul", date: "2030-01-10", travelers: "4", company: "foreign-company", budget: "100", sort: "monthly", terminalTo: "istanbul-terminal" });
    expect(switchScope(previous, "international")).toBe(previous);
    expect(switchScope(previous, "domestic")).toEqual(initialFilters({ scope: "domestic", date: "2030-01-10", travelers: "4" }));
    const restored = restoreFilters(Object.fromEntries(new URLSearchParams(previous)), offers);
    expect(restored).toEqual(previous);
    expect(filterOffers(offers, initialFilters({ scope: "international" }))).toEqual([international]);
    expect(filterOffers(offers, initialFilters({ scope: "domestic", destination: "city:istanbul" }))).toEqual([]);
  });

  it("passes home choices as text and resolves only a unique place in the chosen scope", () => {
    const url = new URL(busSearchHref("international", "  استانبول  ", 3), "https://example.invalid");
    expect(url.pathname).toBe("/buses");
    expect(Object.fromEntries(url.searchParams)).toEqual({ scope: "international", destinationText: "استانبول", travelers: "3" });
    const filters = restoreFilters(Object.fromEntries(url.searchParams), offers);
    expect(filters.destination).toBe("city:istanbul");
    expect(filters.destinationText).toBe("");
    expect(filterOffers(offers, filters)).toEqual([international]);
    const otherScope = restoreFilters({ scope: "domestic", destinationText: "استانبول" }, offers);
    expect(otherScope.destination).toBe("");
    expect(filterOffers(offers, otherScope)).toEqual([]);
    expect(restoreFilters({ destinationText: "اصفهان، كاوه" }, offers).destination).toBe("terminal:kaveh");
  });

  it("does not invent a destination for missing or ambiguous city names", () => {
    const otherCity = service("other", { destination: { ...domestic.destination, city_id: "another-isfahan", id: "another-terminal" } });
    const filters = restoreFilters({ destinationText: "اصفهان" }, [domestic, otherCity]);
    expect(filters.destination).toBe("");
    expect(filterOffers([domestic, otherCity], filters)).toHaveLength(2);
    expect(filterOffers(offers, restoreFilters({ scope: "international", destinationText: "ناموجود" }, offers))).toEqual([]);
    expect(new URL(busSearchHref("international", "", 2), "https://example.invalid").searchParams.has("destinationText")).toBe(false);
  });

  it("keeps legacy shared content and selects the matching scope's intro and guides", () => {
    const content = (id: string, scope?: BusContent["scope"], section: BusContent["section"] = "intro"): BusContent => ({ id, title: id, scope, section, body: "", city: "", image: "", alt: "" });
    const entries = [content("shared"), content("domestic-only", "domestic"), content("international-only", "international"), content("common-faq", "all", "faq")];
    expect(contentForScope(entries, "international").map(c => c.id)).toEqual(["shared", "international-only", "common-faq"]);
    const html = renderToStaticMarkup(createElement(BusBrowser, { catalog: { offers: [], content: entries }, initial: { results: "1", scope: "international" }, today: "2026-10-10", unavailable: false }));
    expect(html).toMatch(/<h1[^>]*>international-only<\/h1>/);
    expect(html).not.toContain("domestic-only");
  });
});


describe("bus round trips and passenger selection", () => {
  const first=service();
  const back=service("back", {origin:first.destination,destination:first.origin,departure:"2030-01-12T08:00:00Z",departure_date:"2030-01-12"});
  it("validates a reverse route after arrival, including same-day and foreign journeys", () => {
    expect(compatibleReturn(first,back)).toBe(true);
    expect(compatibleReturn(first,service("same"))).toBe(false);
    expect(compatibleReturn(first,{...back,departure:first.arrival!})).toBe(false);
    expect(compatibleReturn(first,{...back,scope:"international"})).toBe(false);
    expect(compatibleReturn({...first,scope:"international"},{...back,scope:"international"})).toBe(true);
  });
  it("requires valid dates and keeps the selected outbound when filtering the return", () => {
    const filters=initialFilters({trip:"round",origin:"city:tehran",destination:"city:isfahan",date:"2030-01-10",return_date:"2030-01-12",outbound:first.id,months:"9",travelers:"20"});
    expect(searchError(filters,"2026-10-11")).toBe("");
    expect(searchError({...filters,return_date:"2030-01-09"},"2026-10-11")).not.toBe("");
    expect(searchError({...filters,return_date:""},"2026-10-11")).not.toBe("");
    expect(filterOffers([first,back],returnFilters(filters,first)).map(o=>o.id)).toEqual(["back"]);
    expect(switchScope(filters,"international")).toMatchObject({trip:"round",return_date:"2030-01-12",months:"9",travelers:"20",outbound:""});
    expect(initialFilters({trip:"one-way",return_date:"2030-01-12",outbound:first.id})).toMatchObject({return_date:"",outbound:""});
  });
  it("caps all query values at twenty and exposes popup triggers without age categories", () => {
    expect(passengerCount("۲۱")).toBe(20); expect(passengerCount("0")).toBe(1); expect(passengerCount("1.5")).toBe(1);
    const html=renderToStaticMarkup(createElement(BusBrowser,{catalog:{offers:[first,back],content:[]},initial:{trip:"round",travelers:"99"},today:"2026-10-11",unavailable:false}));
    expect(html).toContain("۲۰ مسافر");expect(html).toContain("رفت‌وبرگشت");expect(html).toContain("تاریخ برگشت");
    expect(html).toContain('aria-label="تعداد مسافران: ۲۰ نفر"');
    expect(html.match(/aria-haspopup="dialog"/g)).toHaveLength(5);
    expect(html).toContain('aria-haspopup="dialog"');expect(html).not.toContain("ترکیب هم‌سفرها");
  });
});

it("combines company and amenities checkboxes without breaking old filter URLs",()=>{
 const offers=["a","b","c"].map(id=>service(id,{company:{id,title:id},amenities:id==="c"?["other"]:["تهویه"]}));
 expect(filterOffers(offers,initialFilters({company:'["a","b"]',amenity:'["تهویه","برق"]'})).map(o=>o.id)).toEqual(["a","b"]);
 expect(filterOffers(offers,initialFilters({company:"b"})).map(o=>o.id)).toEqual(["b"]);
});

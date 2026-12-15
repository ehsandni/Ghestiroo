import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { ListingRow } from "@/app/tours/country-tours";
import { TourCard } from "@/app/tours/tour-sections";
import { PhoneTourIntro } from "@/app/tours/phone-tour-story";
import { loadTours } from "@/app/tours/tour-data";
import { HotelCard } from "@/app/hotels/hotel-browser";
import { loadHotels, loadAvinaProfile } from "@/app/hotels/hotel-data";
import { initialHotelFilters } from "@/app/hotels/hotel-model";
import { PhoneHotelResults } from "@/app/hotels/phone-hotel-results";
import { FlightCard } from "@/app/flights/flight-browser";
import { FlightDetails } from "@/app/flights/flight-details";
import { FlightGuide, PhoneTicket } from "@/app/flights/phone-results";
import { PhoneHotelGuide } from "@/app/hotels/phone-hotel-guide";
import { PhoneDestinations } from "@/components/phone-home-results";
import { PublishedCatalog } from "@/components/published-catalog";
import VisaProfilePage from "@/app/visas/[id]/page";
import { loadVisaCatalog } from "@/lib/visa-catalog";
import { loadFlightCatalog, flightCountries } from "@/lib/flight-catalog";
import { homeMoney } from "@/lib/home-discovery";
import { loadHomeDiscovery } from "@/lib/home-discovery-data";
import { buildHomeFlightPicks } from "@/lib/home-flight-picks";
import { editorialItems } from "@/lib/editorial";
import { publishedArticle, publishedArticles } from "@/lib/magazine";
import { matchesFaq, publishedFaq, faqCategories } from "@/app/faq/faq-content";
import { flightSegment, flightWithPlan } from "@/lib/flights";
import { emptyTravelDirectory } from "@/lib/travel-discovery";
import { readPublicCatalog, type PublishedRecord } from "@/lib/public-catalog";

vi.mock("next/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/tours" }));
vi.mock("@/components/purchase-guard", () => ({
  usePurchaseGuard: () => ({ pending: false, run: () => { throw Error("No purchase in presentation tests"); } }),
}));
const noop = () => {};
const country = { id: "c".repeat(32), title: "فرانسه", price: 0, currency: "", details: { english_name: "France", flag: "FR" } };
const city = { ...country, id: "d".repeat(32), title: "پاریس", details: { english_name: "Paris", country: country.id } };
const ticket = { id: "1".repeat(32), title: "پرواز تهران به پاریس", price: 150, currency: "EUR", details: {
  transport: "flight", scope: "international", origin: "تهران", destination_text: "پاریس", destination_country: country.id,
  departure: "2099-12-10", time: "09:00", arrival: "11:30", duration_minutes: 150, trip_type: "round-trip",
  return_date: "2099-12-16", return_time: "19:00", return_arrival: "21:30", return_duration_minutes: 150,
  origin_airport: "IKA", destination_airport: "CDG", capacity: 9, availability: "available", airline: "air",
  installment_months: 12, down_payment: 30, monthly_installment: 10, luggage: 20,
} };
const leg = {
  productId: "p", offerId: "f", origin: "تهران", destination: "Paris", carrier: "پرواز آزمایشی",
  originAirport: { name: "امام خمینی", code: "IKA" }, destinationAirport: { name: "شارل دوگل", code: "CDG" },
  departure: "2099-12-10T05:30:00Z", arrival: "2099-12-10T08:00:00Z", number: "100", cabin: "ECONOMY", baggage: "20",
};
const flight = {
  id: "avina-" + "2".repeat(32), international: true, capacity: 9, amount: "10250000", currency: "IRR",
  outbound: leg, inbound: { ...leg, origin: "Paris", destination: "تهران", originAirport: { name: "اورلی", code: "ORY" },
    destinationAirport: leg.originAirport, departure: "2099-12-16T15:30:00Z", arrival: "2099-12-16T18:00:00Z" },
};
const visa = { ...ticket, id: "3".repeat(32), title: "مجوز ورود تجاری", details: { country: country.id, visa_type: "business", processing: "سه هفته" } };
const topic: PublishedRecord = { ...country, id: "4".repeat(32), title: "مدارک سفر", details: { body: "مدارک شناسایی\nگذرنامه", summary: "راهنمای مدارک", image: "a".repeat(32) } };
const catalog = (items: unknown[]) => ({ items, fields: [] });
const property = { id: "9".repeat(32), version: 1, title: "هتل شهر", scope: "international", stars: 4, city: "پاریس", country: "فرانسه", rooms: [] };
const profile = {
  id: "new", profileId: "avina-new", profileStatus: "published", title: "هتل باغ", city: "پاریس", country: "فرانسه", countryCode: "FR",
  stars: 5, board: "BB", images: ["/api/v1/erp/tour-images/" + "d".repeat(64)],
};
function packageData() {
  const local = { ...ticket, title: "تور ساحل", details: {
    scope: "international", country: country.id, destination: city.id, origin: "شیراز", summary: "تور خانوادگی",
    nights: 6, duration: 7, departures: [{ departure: "2099-12-10", return_date: "2099-12-16", availability: "on_request" }],
    price_mode: "dated", dated_starting_price: [{ amount: "2150", currency: "EUR" }],
  } };
  const common = { id: "avina-paris", title: "تور پاریس", kind: "tour", summary: "اقامت در باغ", hotels: [
    profile, { ...profile, id: "old", profileId: property.id, profileStatus: "matched" },
    { ...profile, id: "hidden", title: "hidden-profile", profileId: "avina-hidden", profileStatus: "profile_permission_required" },
  ], periods: [
    { id: "bad", start: "invalid" },
    { id: "period", publicationId: "published-1", resourceId: "p", version: 1, preview: false, stopped: false, capacity: 7,
      nights: 6, start: "2099-12-10", end: "2099-12-16",
      outbound: { originName: "تهران", destinationName: "پاریس", carrierName: leg.carrier }, returning: null,
      options: [{ id: "suite", stays: [{ hotelId: profile.id }], rates: [{ id: "rate", group: "double", total: [{ currency: "EUR", amount: "2230" }] }] }] },
  ] };
  return {
    "catalog/tours": catalog([local]), "catalog/hotels": catalog([]), "avina/tours": { data: [null, common] },
    hotels: { items: [null, property], today: "2099-01-02", stay: { checkin: "", checkout: "", rooms: 1, guests: 2, nights: 1 } },
    "avina/hotels/avina-new": { profile, data: [common] },
  };
}

function upstream(overrides: Record<string, unknown> = {}) {
  vi.stubEnv("ADMIN_API_ORIGIN", "http://admin.test");
  vi.stubEnv("AVINA_FLIGHT_SEARCH_ENABLED", "true");
  const routes: Record<string, unknown> = {
    "catalog/tickets": catalog([ticket]), "catalog/airlines": catalog([{ ...country, id: "air", title: leg.carrier }]),
    "catalog/countries": catalog([country]), "catalog/destinations": catalog([city]), "catalog/visas": catalog([visa]),
    "catalog/travel-regions": catalog([]), "avina/flights": { data: [flight] }, ...overrides,
  };
  vi.stubGlobal("fetch", vi.fn(async (value: URL) => {
    const data = routes[value.pathname.slice("/internal/".length)];
    return data instanceof Error ? Response.json({}, { status: 503 }) : data ? Response.json(data) : Response.json({}, { status: 404 });
  }));
}
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("same presentation slots for published inventory", () => {
  it("uses the same journey, trip details and mobile inquiry for each flight feed", async () => {
    upstream();
    const { offers } = await loadFlightCatalog();
    expect(offers).toHaveLength(2);
    for (const offer of offers) {
      const mobile = render(h(PhoneTicket, { offer, onDetails: noop }));
      const desktop = render(h(FlightCard, { offer, canOrder: false, highlighted: false, onDetails: noop, onSelect: noop }));
      const details = render(h(FlightDetails, { offer, onClose: noop }));
      for (const html of [mobile, desktop]) {
        expect(html).toContain("flight-offer-" + offer.id);
        expect(html).toContain("پرواز رفت");
        expect(html).toContain("پرواز برگشت");
        expect(html).toContain(leg.carrier);
        expect(html).not.toMatch(/NaN|undefined|\[object Object\]/);
      }
      expect(mobile.match(/aria-expanded="false"/g)).toHaveLength(2);
      expect(mobile).toContain("تماس برای استعلام پرواز");
      expect(mobile).toContain('href="tel:');
      expect(mobile).not.toContain("صندلی");
      expect(desktop).toContain("data-ticket-journey");
      expect(details).toContain("مسیر رفت");
      expect(details).toContain("مسیر برگشت");
      expect(details).toContain("۲۰ کیلوگرم");
      if ("plans" in offer) {
        expect(mobile).toContain("۱۵۰ یورو");
        expect(details).toContain("برنامهٔ پرداخت هر مسافر");
      } else {
        expect(mobile).toContain("۱۰٬۲۵۰٬۰۰۰ ریال");
        expect(mobile).toContain("ORY");
        expect(details).toContain("اورلی");
        expect(details).not.toContain("برنامهٔ پرداخت هر مسافر");
      }
      expect(flightSegment(offer)?.stopsText).toBe("");
    }
  });

  it("keeps the published cash rate visible when a different installment period is selected", async () => {
    const installment_plans = [[3, 1689000, 413000], [4, 1752000, 325500], [6, 1878000, 238000],
      [9, 2067003, 179667], [12, 2256000, 150500]].map(([months, price, monthly_installment]) =>
      ({ months, price, monthly_installment, down_payment: 450000 }));
    const record = { ...ticket, price: 1878000, currency: "IRT", details: { ...ticket.details,
      cash_price: 1500000, monthly_interest_percent: 6, installment_months: 6, installment_plans,
      down_payment: 450000, monthly_installment: 238000 } };
    upstream({ "catalog/tickets": catalog([record]), "avina/flights": { data: [] } });
    const { offers: [offer] } = await loadFlightCatalog();
    if (!offer || !("plans" in offer)) throw Error("Missing installment fare");
    for (const [months, total] of [[6, "۱٬۸۷۸٬۰۰۰"], [3, "۱٬۶۸۹٬۰۰۰"]] as const) {
      const selected = flightWithPlan(offer, months);
      const mobile = render(h(PhoneTicket, { offer: selected, onDetails: noop }));
      const desktop = render(h(FlightCard, { offer: selected, canOrder: false, highlighted: false, onDetails: noop, onSelect: noop }));
      expect(mobile).toContain("نرخ نقدی هر نفر");
      expect(mobile).toContain(`کل اقساطی ${months.toLocaleString("fa-IR")} ماهه`);
      expect(mobile).toContain(total + " تومان");
      for (const html of [mobile, desktop]) expect(html).toContain("۱٬۵۰۰٬۰۰۰ تومان");
    }
  });

  it("keeps the active feed, ignores malformed entries, preserves prices and round-trip links", async () => {
    upstream({ "catalog/tickets": new Error(), "avina/flights": { data: [
      null, { ...flight, id: "x", amount: "invalid" }, { ...flight, id: "y", outbound: { ...leg, departure: "" } }, flight, flight,
    ] } });
    const data = await loadFlightCatalog();
    expect(data).toMatchObject({ unavailable: false, incomplete: true, offers: [{ id: flight.id }] });
    const result = await loadHomeDiscovery("flight", "international", { trip_type: "round-trip" }, true);
    expect(result.total).toBe(1);
    expect(result.destinations[0].name).toBe(country.title);
    expect(homeMoney(result.cards[0].amounts[0])).toBe("۱۰٬۲۵۰٬۰۰۰ ریال");
    expect(result.cards[0]).not.toHaveProperty("monthly");
    const link = new URL(result.cards[0].href, "https://site.test");
    expect(link.searchParams.get("return_date")).toBe("2099-12-16");
    expect(link.hash).toBe("#flight-offer-" + flight.id);
    const picks = buildHomeFlightPicks({ version: 1, groups: [] }, data.offers, "international", emptyTravelDirectory);
    expect(picks.groups[0].routes[0]).toMatchObject({ amount: 1025000, currency: "IRT", offerId: flight.id });
    upstream({ "avina/flights": new Error() });
    expect(await loadFlightCatalog()).toMatchObject({ incomplete: true, unavailable: false, offers: [{ id: ticket.id }] });
    upstream({ "avina/flights": new Error(), "catalog/tickets": new Error() });
    expect(await loadFlightCatalog()).toMatchObject({ unavailable: true, offers: [] });
  });

  it("uses published directory aliases and keeps both flights in the same country", async () => {
    upstream();
    const data = await loadFlightCatalog();
    const countries = flightCountries(data, { regions: [], authoritative: true,
      cities: [{ id: city.id, name: city.title, englishName: "Paris", country: country.id, province: "", image: "" }],
      countries: [{ id: country.id, name: country.title, englishName: "France", code: "FR", image: "" }],
    });
    expect(countries.map(country => country.name)).toEqual(["فرانسه"]);
    const discovery = await loadHomeDiscovery("flight", "international", {}, true);
    expect(discovery.destinations).toHaveLength(1);
    expect(discovery.destinations[0].count).toBe(2);
  });

  it("shows a non-tourist visa by default and matches both country identifiers and text", async () => {
    upstream();
    const queries: Record<string, string>[] = [{ country: country.id }, { destination: country.id }, { destination: country.title }, { destination: "France" }];
    for (const query of queries) {
      const result = await loadHomeDiscovery("visa", "international", { ...query, visa_type: "business" }, true);
      expect(result.cards[0]).toMatchObject({ title: visa.title, country: country.title });
    }
    const result = await loadHomeDiscovery("visa", "international", { view: "visas" }, false);
    const html = render(h(PhoneDestinations, { service: "visa", scope: "international", result, error: "", retry: noop }));
    expect(html).toContain(country.title);
    expect(html).toContain("سه هفته");
    expect(html).not.toContain(country.id);
    expect((await loadHomeDiscovery("visa", "international", { visa_type: "tourist" }, true)).total).toBe(0);
    upstream({ "catalog/countries": catalog([]) });
    expect((await loadHomeDiscovery("visa", "international", {}, true)).cards).toEqual([]);
  });

  it("resolves identical visa links, filters and details for a country ID, name, flag code or alias", async () => {
    for (const reference of [country.id, country.title, "fr", "France"]) {
      upstream({ "catalog/visas": {
        items: [{ ...visa, details: { ...visa.details, country: reference } }],
        fields: [{ key: "title", label: "عنوان", type: "text" }],
      } });
      const list = render(await PublishedCatalog({ kind: "visas", country: country.id, visaType: "business", query: country.title }));
      const profile = render(await VisaProfilePage({ params: Promise.resolve({ id: visa.id }) }));
      expect(list).toContain(visa.title);
      expect(list).toContain("--" + visa.id);
      expect(profile).toContain(country.title);
      expect(profile).toContain("سه هفته");
      expect(profile).not.toContain(country.id);
      expect((await loadHomeDiscovery("visa", "international", { country: "France" }, true)).total).toBe(1);
    }
    upstream({ "catalog/countries": catalog([]) });
    expect((await loadVisaCatalog(visa.id)).items).toHaveLength(0);
    expect(render(await PublishedCatalog({ kind: "visas" }))).not.toContain(visa.title);
  });

  it("contains managed content in the existing guide and FAQ templates", () => {
    const items = editorialItems([topic, topic, { ...topic, id: "bad", details: {} }]);
    expect(items).toHaveLength(1);
    const guide = { ...items[0], placement: "guide" as const, scope: "" as const };
    const flightHtml = render(h(FlightGuide, { items: [guide] }));
    const hotelHtml = render(h(PhoneHotelGuide, { items: [guide] }));
    expect(flightHtml).toContain("راهنمای انتخاب پرواز");
    expect(flightHtml).not.toContain("زمان و فرودگاه را بررسی کن");
    expect(hotelHtml).toContain("راهنمای انتخاب هتل");
    expect(hotelHtml).not.toContain("موقعیت هتل را بسنج");
    for (const html of [flightHtml, hotelHtml]) expect(html).toContain("گذرنامه");
    expect(publishedFaq([])).toBe(faqCategories);
    const first = faqCategories[0].questions[0];
    const faq = publishedFaq([...items, { ...items[0], id: "update", title: first.question }]);
    expect(faq[0].questions[0].id).toBe(first.id);
    expect(faq[0].questions[0].answer).toEqual(["مدارک شناسایی", "گذرنامه"]);
    expect(matchesFaq(faq.at(-1)!.questions[0], "گذرنامه")).toBe(true);
    expect(first.answer).not.toContain("گذرنامه");
  });

  it("opens published articles with the same model and keeps the existing magazine slug authoritative", async () => {
    const current = { slug: "city", title: "شهر", updatedAt: "2030-01-02", summary: "شهر من" };
    upstream({ "catalog/articles": catalog([topic]), "public-magazine": { items: [current], nextCursor: null } });
    const entries = await publishedArticles();
    expect(entries.map(item => item.slug)).toEqual(["city", "catalog-" + topic.id]);
    expect(entries[1]).not.toHaveProperty("body");
    expect(await publishedArticle(entries[1].slug)).toMatchObject({ title: topic.title, body: topic.details.body, links: [] });
    expect(await publishedArticle("catalog-missing")).toBeNull();
    upstream({ "catalog/articles": catalog([topic]), "public-magazine": { items: [{ ...current, slug: entries[1].slug }], nextCursor: null } });
    expect((await publishedArticles()).map(item => item.title)).toEqual([current.title]);
  });

  it("uses the same tour templates, dates and destination suggestions for both catalogs", async () => {
    upstream(packageData());
    const loaded = await loadTours({ includeContent: false });
    expect(loaded.items).toHaveLength(2);
    expect(loaded.items.map(item => item.destination)).toEqual(["پاریس", "پاریس"]);
    vi.mocked(fetch).mockClear();
    const home = await loadHomeDiscovery("tour", "international", {}, false);
    const paths = vi.mocked(fetch).mock.calls.map(([url]) => String(url).split("?")[0]);
    expect(paths.filter(path => path.endsWith("/catalog/destinations"))).toHaveLength(1);
    expect(paths.filter(path => path.endsWith("/catalog/countries"))).toHaveLength(1);
    expect(paths.some(path => path.endsWith("/catalog/hotels") || path.endsWith("/hotels"))).toBe(false);
    expect(home.destinations).toHaveLength(1);
    expect(home.destinations[0]).toMatchObject({ name: "فرانسه", count: 2 });
    expect(home.searchOptions?.tour?.optionsByScope.international.origins).toEqual(expect.arrayContaining(["تهران", "شیراز"]));
    expect(home.searchOptions?.tour?.optionsByScope.international.carriers).toContain(leg.carrier);
    expect(JSON.stringify(home.searchOptions)).not.toContain("publicationId");
    for (const item of loaded.items) {
      const row = render(h(ListingRow, { item, travelers: 2, first: true, ageQuery: "adults=2" }));
      const intro = render(h(PhoneTourIntro, { tour: item }));
      const desktop = render(h(TourCard, { item, travelers: 2 }));
      const fare = item.id === "avina-paris" ? "€۲٬۲۳۰" : "€۲٬۱۵۰";
      expect(row).toContain(item.title);
      expect(row).toContain(fare);
      expect(desktop).toContain(item.title);
      expect(desktop).toContain(item.id);
      expect(desktop).toContain(fare);
      expect(intro).toContain("معرفی تور");
      expect(intro).toContain(item.summary);
      expect(row + desktop + intro).not.toMatch(/NaN|undefined|invalid date/iu);
    }
    upstream({ ...packageData(), "catalog/tours": new Error("offline") });
    expect(await loadTours({ includeContent: false })).toMatchObject({
      incomplete: true, unavailable: false, items: [{ id: "avina-paris" }],
    });
  });

  it("shows a tour hotel only when its profile can be opened, using normal city and hotel cards", async () => {
    upstream(packageData());
    const hotels = await loadHotels({});
    const filters = initialHotelFilters({ scope: "international" });
    expect(hotels.items.map(item => item.id)).toEqual([property.id, profile.profileId]);
    const home = await loadHomeDiscovery("hotel", "international", {}, false);
    expect(home.destinations[0]).toMatchObject({ name: "فرانسه", count: 2 });
    expect(home.searchOptions?.hotel?.optionsByScope.international.cities[0].count).toBe(2);
    const phone = render(h(PhoneHotelResults, { hotels: hotels.items, filters, stay: hotels.stay }));
    expect(phone).toContain("هتل‌های پاریس");
    for (const hotel of hotels.items) {
      const desktop = render(h(HotelCard, { hotel, filters, stay: hotels.stay }));
      for (const markup of [phone, desktop]) {
        expect(markup).toContain(hotel.id);
        expect(markup).toContain(hotel.title);
        expect(markup).toContain("ستاره");
        expect(markup).not.toMatch(/NaN|undefined|invalid date/iu);
      }
    }
    expect(phone).toContain(encodeURIComponent(profile.images[0]));
    expect(phone).not.toContain("hidden-profile");
    const detail = await loadAvinaProfile(profile.profileId);
    expect(detail?.hotel).toMatchObject({ title: profile.title, city: "پاریس", rooms: [] });
    expect(detail?.tours).toHaveLength(1);
    upstream({ ...packageData(), "avina/hotels/avina-new": { profile: { ...profile, profileStatus: "ambiguous" }, data: [] } });
    expect(await loadAvinaProfile(profile.profileId)).toBeUndefined();
  });

  it("distinguishes no hotels from an unavailable feed and keeps the remaining published hotels", async () => {
    const records = packageData();
    const empty = { ...records.hotels, items: [] };
    upstream({ hotels: empty, "avina/tours": { data: [] } });
    expect((await loadHotels({})).unavailable).toBeFalsy();
    upstream({ hotels: empty, "avina/tours": new Error("offline") });
    expect(await loadHotels({})).toMatchObject({ unavailable: true, items: [] });
    upstream({ hotels: records.hotels, "avina/tours": new Error("offline") });
    expect(await loadHotels({})).toMatchObject({ unavailable: false, items: [{ id: property.id }] });
    upstream({ hotels: new Error("offline"), "avina/tours": records["avina/tours"] });
    expect(await loadHotels({})).toMatchObject({ unavailable: false, items: [{ id: profile.profileId }] });
  });

  it("normalizes the public envelope once, keeping valid siblings and excluding opaque metadata", async () => {
    upstream({ "catalog/tours": {
      items: [null, { ...topic, title: "" }, { ...topic, id: "invalid/id" }, { ...topic, price: "14500", currency: " irr ", private: true }, topic],
      fields: [null, { key: "stars", label: "ستاره", custom: true, options: [[5, "پنج"], [null], ["a", {}]], color: "#000" }],
    } });
    const rows = await readPublicCatalog("tours");
    expect(rows.items).toHaveLength(1);
    expect(rows.items[0]).toMatchObject({ price: 14500, currency: "IRR" });
    expect(rows.items[0]).not.toHaveProperty("private");
    expect(rows.fields).toEqual([{ key: "stars", label: "ستاره", custom: true, type: "", options: [["5", "پنج"]] }]);
  });
});

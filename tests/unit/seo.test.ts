import { afterEach, describe, expect, it, vi } from "vitest";
import { siteOrigin, publicPageMetadata, hasTransientQuery, detailMetadata } from "@/lib/seo";
import { hotelListing } from "@/lib/hotel-listing";
import { filterHotels, initialHotelFilters, startingRoom, type Hotel, type HotelCatalog } from "@/app/hotels/hotel-model";
import { loadHotels } from "@/app/hotels/hotel-data";
import { travelMetadata } from "@/lib/travel-metadata";
import robots from "@/app/robots";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("search index boundaries", () => {
  it("uses the secure primary domain while preserving local origins for local builds", () => {
    expect(siteOrigin("http://www.ghestiroo.ir/path")).toBe("https://ghestiroo.ir");
    expect(siteOrigin("http://localhost:3030/")).toBe("http://localhost:3030");
    expect(publicPageMetadata("home").alternates?.canonical).toBe("/home");
    expect(detailMetadata("/hotels/one", "name", "description", false).robots).toEqual({ index: false, follow: true });
  });
  it("keeps crawlable images and noindex pages accessible to crawlers", () => {
    const result = robots();
    expect(result.rules).toEqual({ userAgent: "*", allow: ["/", "/api/catalog/media/"], disallow: ["/api/", "/admin/"] });
    expect(String(result.sitemap)).toMatch(/\/sitemap.xml$/);
  });
  it("excludes passenger, price and date combinations without treating campaign tags as filters", async () => {
    for (const key of ["months", "rooms", "travelers", "date", "until", "room", "max_monthly"]) {
      expect(hasTransientQuery({ [key]: "1" })).toBe(true);
      expect((await travelMetadata("hotels", { [key]: "1" })).robots).toEqual({ index: false, follow: true });
    }
    expect(hasTransientQuery({ utm_source: "campaign", scope: "international" })).toBe(false);
    expect((await travelMetadata("hotels", {})).alternates?.canonical).toBe("/hotels");
    expect((await travelMetadata("hotels", { scope: "domestic" })).alternates?.canonical).toBe("/hotels");
    expect((await travelMetadata("hotels", { scope: "international" })).alternates?.canonical).toBe("/hotels?scope=international");
  });
});

describe("hotel response size regression", () => {
  const hotel = {
    id: "one", version: 7, title: "هتل کیش", latin_title: "Kish", scope: "domestic",
    city: "کیش", province: "هرمزگان", country: "ایران", district: "", address: "", stars: 5,
    summary: "معرفی هتل", image: "photo", alt: "هتل", body: "تفصیل".repeat(1000),
    tour_rates: [{ payload: "linked-rates".repeat(10000) }],
    rooms: [{ external_id: "room", currency: "IRT", plans: [{ months: 6, total: 100, monthly_installment: 10 }] }],
  } as unknown as Hotel;
  const catalog = { items: [hotel], stay: { checkin: "", checkout: "", rooms: 1, guests: 2, nights: 1 }, today: "2030-01-01" } satisfies HotelCatalog;
  it("preserves filtering and price calculations while removing unused linked rate data", () => {
    const compact = hotelListing(catalog);
    const filters = initialHotelFilters({ destination: "city:کیش", currency: "IRT" });
    expect(filterHotels(compact.items, filters).map(h => h.id)).toEqual(["one"]);
    expect(startingRoom(compact.items[0], filters)).toEqual(hotel.rooms[0]);
    expect(JSON.stringify(compact).length).toBeLessThan(JSON.stringify(catalog).length / 20);
    expect(compact.items[0].tour_rates).toBeUndefined();
    expect(hotel.tour_rates).toHaveLength(1);
  });
  it("retains full details for only the selected hotel and does not change upstream availability errors", async () => {
    vi.stubEnv("ADMIN_API_ORIGIN", "http://catalog.test");
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(Response.json(catalog)));
    vi.stubGlobal("fetch", fetchMock);
    expect((await loadHotels({})).items[0].tour_rates).toBeUndefined();
    expect((await loadHotels({}, "one")).items).toEqual([hotel]);
    expect((await loadHotels({}, "missing")).items).toEqual([]);
    fetchMock.mockResolvedValueOnce(Response.json({ detail: "invalid dates" }, { status: 422 }));
    expect((await loadHotels({ date: "bad" })).error).toBe("invalid dates");
  });
});

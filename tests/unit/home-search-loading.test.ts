import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/public-catalog", () => ({ readPublicCatalog: vi.fn() }));
vi.mock("@/app/trains/train-data", () => ({ readTrains: vi.fn() }));
vi.mock("@/app/buses/data", () => ({ readBuses: vi.fn() }));
vi.mock("@/lib/visa-search-data", () => ({ loadVisaSearch: vi.fn() }));

import { homeHotelScope } from "@/lib/home-stay-search";
import { readPublicCatalog } from "@/lib/public-catalog";
import { readTrains } from "@/app/trains/train-data";
import { readBuses } from "@/app/buses/data";
import { loadVisaSearch } from "@/lib/visa-search-data";
import { loadHomeSearchData, loadHomeServiceSearchData } from "@/lib/home-service-search-data";
import { GET } from "@/app/api/home/search/route";

const fetcher = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ADMIN_API_ORIGIN", "http://admin.test:8040");
  vi.stubGlobal("fetch", fetcher);
});

describe("home requests only the selected service", () => {
  it("uses tour names without loading complete tariffs or other services", async () => {
    fetcher.mockResolvedValue(Response.json({ today: "2030-01-10", items: [
      { scope: "international", destination: "استانبول", origin: "تهران", carrier: "شرکت" },
      { scope: "international", destination: "استانبول", origin: "تهران", carrier: "شرکت" },
    ] }));
    const data = await loadHomeServiceSearchData("tour");
    expect(Object.keys(data)).toEqual(["tour"]);
    expect(data.tour?.optionsByScope.international).toEqual({ destinations: ["استانبول"], origins: ["تهران"], carriers: ["شرکت"] });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(String(fetcher.mock.calls[0][0])).toBe("http://admin.test:8040/internal/home-search/tour");
    for (const loader of [readPublicCatalog, readTrains, readBuses, loadVisaSearch]) expect(loader).not.toHaveBeenCalled();
  });

  it("preserves hotel destination counts and stay defaults using metadata", async () => {
    const stay = { checkin: "", checkout: "", rooms: 1, guests: 2, nights: 1 };
    fetcher.mockResolvedValue(Response.json({ today: "2030-01-10", stay, items: [
      { scope: "domestic", city: "مشهد", province: "خراسان رضوی", country: "" },
      { scope: "domestic", city: "مشهد", province: "خراسان رضوی", country: "" },
    ] }));
    const data = await loadHomeServiceSearchData("hotel");
    expect(data.hotel?.optionsByScope.domestic.cities).toEqual([{ name: "مشهد", value: "city:مشهد", count: 2 }]);
    expect(data.hotel?.stay).toEqual(stay);
    expect(homeHotelScope(data.hotel)).toBe("domestic");
    expect(homeHotelScope()).toBe("international");
    const domestic = data.hotel!.optionsByScope.domestic;
    expect(homeHotelScope({ ...data.hotel!, optionsByScope: { domestic, international: { regions: [], cities: [
      { name: "پاریس", value: "city:پاریس", count: 1 },
    ] } } })).toBe("international");
    expect(Object.keys(data)).toEqual(["hotel"]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("loads only flight inventory for the flight tab", async () => {
    vi.mocked(readPublicCatalog).mockResolvedValue({ items: [], fields: [] });
    expect(Object.keys(await loadHomeServiceSearchData("flight"))).toEqual(["flight"]);
    expect(readPublicCatalog).toHaveBeenCalledExactlyOnceWith("tickets", "", "flight");
    expect(fetcher).not.toHaveBeenCalled();
    expect(readTrains).not.toHaveBeenCalled();
  });

  it("returns a retryable error instead of a false empty inventory", async () => {
    fetcher.mockResolvedValue(Response.json({}, { status: 500 }));
    const response = await GET(new Request("http://site.test/api/home/search?service=tour"));
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("rejects unknown services without backend requests", async () => {
    const response = await GET(new Request("http://site.test/api/home/search?service=suppliers"));
    expect(response.status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("keeps the admin's complete control preview usable during an outage", async () => {
    fetcher.mockResolvedValue(Response.json({}, { status: 503 }));
    vi.mocked(readPublicCatalog).mockRejectedValue(new Error("unavailable"));
    vi.mocked(readTrains).mockRejectedValue(new Error("unavailable"));
    vi.mocked(readBuses).mockRejectedValue(new Error("unavailable"));
    vi.mocked(loadVisaSearch).mockResolvedValue({ countries: [], types: [] });
    const preview = await loadHomeSearchData();
    expect(Object.keys(preview).sort()).toEqual(["bus", "flight", "hotel", "tour", "train", "visa"]);
    expect(preview.hotel.unavailable).toBe(true);
    expect(preview.tour.unavailable).toBe(true);
  });
});

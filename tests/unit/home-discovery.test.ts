import { beforeEach, describe, expect, it, vi } from "vitest";
import { homeDestinations, type HomeOffer } from "@/lib/home-discovery";
import { emptyTravelDirectory } from "@/lib/travel-discovery";
import { toursPreview } from "@/lib/tours-preview";
import type { Hotel } from "@/app/hotels/hotel-model";
import type { BusOffer } from "@/app/buses/model";

const mocks = vi.hoisted(() => ({ tours: vi.fn(), hotels: vi.fn(), trains: vi.fn(), buses: vi.fn(), catalog: vi.fn(), directory: vi.fn() }));
vi.mock("@/lib/public-catalog", () => ({ readPublicCatalog: mocks.catalog }));
vi.mock("@/app/tours/tour-data", () => ({ loadTours: mocks.tours }));
vi.mock("@/app/hotels/hotel-data", () => ({ loadHotels: mocks.hotels }));
vi.mock("@/app/trains/train-data", () => ({ readTrains: mocks.trains }));
vi.mock("@/app/buses/data", () => ({ readBuses: mocks.buses }));
vi.mock("@/lib/travel-directory", () => ({ loadTravelDirectory: mocks.directory }));
import { loadHomeDiscovery } from "@/lib/home-discovery-data";
import { GET } from "@/app/api/home/discovery/route";

const items = toursPreview.map(item => ({ ...item, sample: false, departures: [{ date: "2030-01-10", returnDate: "2030-01-15", availability: "available", capacity: 3 }] }));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.directory.mockResolvedValue({ cities: [], countries: [], regions: [] });
  mocks.tours.mockResolvedValue({ items, preview: false, unavailable: false });
  mocks.hotels.mockResolvedValue({ items: [], today: "2030-01-01", stay: { nights: 1, rooms: 1, guests: 2, checkin: "", checkout: "" } });
  mocks.trains.mockResolvedValue({ offers: [], today: "2030-01-01", default_months: 6 });
  mocks.buses.mockResolvedValue({ offers: [], content: [] });
  mocks.catalog.mockResolvedValue({ items: [], fields: [] });
});

describe("home destination inventory", () => {
  it("starts only the selected inventory before a slow directory finishes", async () => {
    let release!: (value: typeof emptyTravelDirectory) => void;
    const discoveryDirectory = new Promise<typeof emptyTravelDirectory>(resolve => { release = resolve; });
    mocks.directory.mockReturnValue(discoveryDirectory);
    const result = loadHomeDiscovery("tour", "international", {}, false);
    expect(mocks.tours).toHaveBeenCalledExactlyOnceWith({ includeContent: false, discoveryDirectory });
    expect(mocks.directory).toHaveBeenCalledTimes(1);
    expect(mocks.hotels).not.toHaveBeenCalled();
    expect(mocks.trains).not.toHaveBeenCalled();
    expect(mocks.buses).not.toHaveBeenCalled();
    release(emptyTravelDirectory);
    expect((await result).inventory).toBeGreaterThan(0);
  });

  it("does not fetch inventory or the directory for unsupported service scopes", async () => {
    await loadHomeDiscovery("visa", "domestic", {}, false);
    expect(mocks.directory).not.toHaveBeenCalled();
    expect(mocks.trains).not.toHaveBeenCalled();
    expect(mocks.catalog).not.toHaveBeenCalled();
  });
  it("groups all published countries, preserves currency boundaries and ignores the other scope", () => {
    const base: HomeOffer = { id: "a", title: "A", city: "استانبول", country: "ترکیه", scope: "international", href: "/tours/a", amounts: [{ amount: 400, currency: "USD" }] };
    const groups = homeDestinations([base,
      { ...base, id: "b", city: "آنتالیا", amounts: [{ amount: 500, currency: "EUR" }] },
      { ...base, id: "c", amounts: [{ amount: 300, currency: "USD" }] },
      { ...base, id: "mixed", amounts: [{ amount: 1, currency: "USD" }, { amount: 1, currency: "IRT" }] },
      { ...base, id: "iran", scope: "domestic", country: "ایران", city: "کیش" },
      { ...base, id: "thailand", country: "تایلند", city: "پوکت" }], emptyTravelDirectory, "international");
    expect(groups).toHaveLength(2);
    expect(groups.find(group => group.name === "ترکیه")).toMatchObject({ count: 4, starting: [{ currency: "USD", amount: 300 }, { currency: "EUR", amount: 500 }] });
  });

  it("does not expose preview fixtures as live inventory", async () => {
    mocks.tours.mockResolvedValue({ items, preview: true, unavailable: false });
    expect(await loadHomeDiscovery("tour", "international", {}, false)).toMatchObject({ inventory: 0, destinations: [], cards: [] });
  });

  it("returns country cards initially, then applies origin, destination, dates and capacity together", async () => {
    const initial = await loadHomeDiscovery("tour", "international", {}, false);
    expect(initial.destinations).toHaveLength(1); expect(initial.cards).toEqual([]);
    const query = { destination: "استانبول", origin: "تهران", date: "2030-01-10", until: "2030-01-11", travelers: "3" };
    const result = await loadHomeDiscovery("tour", "international", query, true);
    expect(result.cards.map(card => card.city)).toEqual(["استانبول"]);
    expect(result.cards[0].href).toContain("travelers=3");
    expect((await loadHomeDiscovery("tour", "international", { ...query, travelers: "4" }, true)).cards).toEqual([]);
    expect((await loadHomeDiscovery("tour", "international", { ...query, origin: "شیراز" }, true)).cards).toEqual([]);
  });

  it("opens all cities of a selected country and fails closed for an unknown region", async () => {
    const initial = await loadHomeDiscovery("tour", "international", {}, false);
    expect((await loadHomeDiscovery("tour", "international", { region: initial.destinations[0].id }, true)).cards).toHaveLength(2);
    expect((await loadHomeDiscovery("tour", "international", { region: "country:missing" }, true)).cards).toEqual([]);
  });

  it("paginates every matching offer without truncating destination counts", async () => {
    mocks.tours.mockResolvedValue({ items: Array.from({ length: 22 }, (_, n) => ({ ...items[0], id: `tour-${n}` })), preview: false, unavailable: false });
    const result = await loadHomeDiscovery("tour", "international", { page: "999" }, true);
    expect(result).toMatchObject({ total: 22, page: 3, pages: 3 }); expect(result.cards).toHaveLength(4); expect(result.destinations[0].count).toBe(22);
  });

  it("uses hotel destination matching and passes the requested stay to the shared catalog loader", async () => {
    const hotel: Hotel = { id: "hotel-a", version: 1, title: "هتل استانبول", latin_title: "", city: "استانبول", country: "ترکیه", province: "", district: "", scope: "international", stars: 5, rooms: [], image: "", address: "", summary: "", body: "", rules: "", refund_rules: "", amenities: "", alt: "", gallery: [], check_in: "", check_out: "", local_charges: "", entry_requirements: "", passport_notes: "", reception_documents: "" };
    mocks.hotels.mockResolvedValue({ items: [hotel, { ...hotel, id: "hotel-b", city: "دبی", country: "امارات" }], today: "2030-01-01", stay: {} });
    const result = await loadHomeDiscovery("hotel", "international", { destination: "city:استانبول", date: "2030-01-10", until: "2030-01-13", travelers: "4", rooms: "2" }, true);
    expect(result.cards.map(card => card.id)).toEqual(["hotel-a"]);
    expect(result.cards[0].amounts).toEqual([]);
    expect(mocks.hotels).toHaveBeenCalledWith(expect.objectContaining({ date: "2030-01-10", until: "2030-01-13", travelers: "4", rooms: "2", scope: "international" }));
  });

  it("keeps domestic-only trains out of international ticket results", async () => {
    mocks.trains.mockResolvedValue({ offers: [{ id: "local", availability: "available" }], today: "2030-01-01", default_months: 6 });
    expect(await loadHomeDiscovery("train", "international", {}, false)).toMatchObject({ inventory: 0, cards: [], destinations: [] });
  });

  it("browses bus destination cards without demanding a complete route and validates submitted routes", async () => {
    const place = { id: "t", title: "پایانه", city_id: "tehran", city: "تهران", address: "", timezone: "Asia/Tehran", country: "IR" };
    const bus: BusOffer = { id: "bus-a", revision: "1", title: "تهران اصفهان", scope: "domestic", company: { id: "company", title: "شرکت" }, vehicle: null, origin: place, destination: { ...place, id: "i", city_id: "isfahan", city: "اصفهان" }, boarding: null, alighting: null, departure: "2030-01-10T20:00:00Z", departure_date: "2030-01-10", arrival: "2030-01-11T02:00:00Z", arrival_approximate: true, duration_minutes: 360, availability: "on_request", capacity: null, inventory_mode: "manual", inventory_updated: null, inventory_until: null, layout: null, seat_states: [], max_passengers: 6, policy: null, currency: "IRT", unit_quote: null, extras: [], amenities: [], terms: {}, stops: [] };
    mocks.buses.mockResolvedValue({ offers: [bus, { ...bus, id: "closed", availability: "closed" }], content: [] });
    const initial = await loadHomeDiscovery("bus", "domestic", {}, false);
    expect(initial.destinations[0]).toMatchObject({ name: "اصفهان", count: 1 });
    const selected = await loadHomeDiscovery("bus", "domestic", { region: initial.destinations[0].id }, true);
    expect(selected.error).toBeUndefined(); expect(selected.cards.map(card => card.id)).toEqual(["bus-a"]);
    expect((await loadHomeDiscovery("bus", "domestic", { destination: "city:isfahan" }, true)).error).toContain("مبدأ");
    expect((await loadHomeDiscovery("bus", "international", {}, false)).inventory).toBe(0);
  });

  it("uses published flight dates and scopes, and maps visa countries with real prices", async () => {
    const flight = { id: "flight-a", title: "پرواز آزمون", currency: "IRT", price: 12_000_000, details: { scope: "domestic", transport: "flight", origin: "تهران", destination_text: "کیش", origin_airport: "THR", destination_airport: "KIH", departure: "2030-01-10", time: "08:00", arrival: "10:00", down_payment: 3_000_000, monthly_installment: 750_000, installment_months: 12, availability: "available", luggage: 25 } };
    mocks.catalog.mockImplementation(async kind => ({ fields: [], items: kind === "tickets" ? [flight] : kind === "visas" ? [{ id: "visa-a", title: "ویزای ترکیه", price: 100, currency: "USD", details: { country: "ترکیه" } }] : [] }));
    const found = await loadHomeDiscovery("flight", "domestic", { departure: "2030-01-10", destination: "کیش" }, true);
    expect(found.cards.map(card => card.id)).toEqual(["flight-a"]);
    expect((await loadHomeDiscovery("flight", "domestic", { departure: "2030-01-12" }, true)).cards).toEqual([]);
    expect((await loadHomeDiscovery("flight", "international", {}, false)).inventory).toBe(0);
    expect((await loadHomeDiscovery("visa", "international", {}, false)).destinations[0]).toMatchObject({ name: "ترکیه", starting: [{ amount: 100, currency: "USD" }] });
    expect((await loadHomeDiscovery("visa", "domestic", {}, false)).inventory).toBe(0);
  });

  it("returns all visa types and processing details only for the visa carousel, keeping search paginated", async () => {
    const visas = Array.from({ length: 10 }, (_, index) => ({
      id: `visa-${index}`, title: "ویزای سنگاپور", price: index ? 100 : 0, currency: "USD",
      details: { country: "سنگاپور", processing: "۱۰ روز کاری", visa_type: index ? "tourist" : "business" }
    }));
    mocks.catalog.mockResolvedValue({ items: visas, fields: [] });
    const cards = await loadHomeDiscovery("visa", "international", { view: "visas" }, false);
    expect(cards.cards).toHaveLength(10);
    expect(cards.cards[0]).toMatchObject({ visaType: "business", description: "۱۰ روز کاری", amounts: [] });
    expect(cards.cards[9]).toMatchObject({ visaType: "tourist", amounts: [{ amount: 100, currency: "USD" }] });
    expect((await loadHomeDiscovery("visa", "international", {}, false)).cards).toEqual([]);
    expect((await loadHomeDiscovery("visa", "international", { view: "visas" }, true)).cards).toHaveLength(9);
  });

  it("keeps missing inventory distinct from an upstream error", async () => {
    const empty = await GET(new Request("http://localhost/api/home/discovery?service=bus&scope=domestic"));
    expect(empty.status).toBe(200); expect(await empty.json()).toMatchObject({ inventory: 0 });
    mocks.buses.mockRejectedValue(new Error("private upstream detail"));
    const failed = await GET(new Request("http://localhost/api/home/discovery?service=bus&scope=domestic"));
    expect(failed.status).toBe(503); expect(JSON.stringify(await failed.json())).not.toContain("private upstream detail");
    expect((await GET(new Request("http://localhost/api/home/discovery?service=unknown"))).status).toBe(400);
  });
});

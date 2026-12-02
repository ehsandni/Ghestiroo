import { afterEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ tours: vi.fn(), catalog: vi.fn() }));
vi.mock("@/lib/magazine", () => ({ publishedArticles: async () => process.env.ADMIN_API_ORIGIN
  ? [{ slug: "safar", title: "راهنمای سفر", summary: "", updatedAt: "2026-12-01T10:00:00Z" }] : [] }));
vi.mock("@/app/tours/tour-data", () => ({ loadTours: mocks.tours }));
vi.mock("@/lib/public-catalog", () => ({ readPublicCatalog: mocks.catalog }));
import sitemap from "@/app/sitemap";

afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });
describe("published sitemap", () => {
  it("contains only public canonical pages and omits preview fixtures without a live catalogue", async () => {
    vi.stubEnv("ADMIN_API_ORIGIN", "");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://ghestiroo.ir");
    const entries = await sitemap();
    expect(entries.map(item => item.url)).toContain("https://ghestiroo.ir/home");
    expect(entries.some(item => /login|privacy|concept|checkout|dashboard|localhost/.test(item.url))).toBe(false);
    expect(entries.every(item => !item.lastModified)).toBe(true);
    expect(mocks.catalog).not.toHaveBeenCalled();
  });
  it("lists readable canonical pages without sample tours or invalid hotel paths", async () => {
    vi.stubEnv("ADMIN_API_ORIGIN", "http://catalog.test");
    mocks.tours.mockResolvedValue({ unavailable: false, preview: false, items: [{ id: "tour-real", title: "Antalya Tour" }, { id: "sample", sample: true }] });
    mocks.catalog.mockImplementation(async kind => ({ items: kind === "hotels" ? [
      { id: "hotel-real", title: "نمونه", details: { scope: "international", latin_title: "Sample Hotel" } },
      { id: "../private", details: { scope: "domestic" } },
    ] : [{ id: `${kind}-real`, title: "Example", details: {} }] }));
    const urls = (await sitemap()).map(item => item.url);
    expect(urls).toContain("https://ghestiroo.ir/articles/safar");
    expect(urls.some(url => url.endsWith("/tours/antalya-tour--tour-real"))).toBe(true);
    expect(urls.some(url => url.endsWith("/hotels/sample-hotel--hotel-real"))).toBe(true);
    expect(urls.some(url => url.endsWith("/visas/example--visas-real"))).toBe(true);
    expect(urls.some(url => url.endsWith("/destinations/countries/example--countries-real"))).toBe(true);
    expect(urls.some(url => url.endsWith("/destinations/cities/example--destinations-real"))).toBe(true);
    expect(urls.some(url => /tours\/sample|private/.test(url))).toBe(false);
  });
  it("fails visibly on a catalogue outage instead of returning a misleading complete sitemap", async () => {
    vi.stubEnv("ADMIN_API_ORIGIN", "http://catalog.test");
    mocks.tours.mockResolvedValue({ unavailable: true, preview: false, items: [] });
    mocks.catalog.mockResolvedValue({ items: [] });
    await expect(sitemap()).rejects.toThrow("SITEMAP_CATALOG_UNAVAILABLE");
  });
});

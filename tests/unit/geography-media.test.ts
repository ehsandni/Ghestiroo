import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as publishGeography } from "@/app/api/v1/erp/geography-profile/route";
import { POST as publishHotel } from "@/app/api/v1/erp/hotel-profile/route";
import Destinations from "@/app/destinations/page";
import Destination from "@/app/destinations/[kind]/[id]/page";

const catalog = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/lib/public-catalog", () => ({ readPublicCatalog: catalog }));

const country = "a".repeat(32);
const city = "b".repeat(32);
const cover = "1".repeat(32);
const photo = "2".repeat(32);
const flag = "3".repeat(32);

function publication(body: string) {
  return new Request("http://local/api/v1/erp/geography-profile", {
    method: "POST", body,
    headers: { "x-erp-timestamp": `${Math.floor(Date.now() / 1000)}`, "x-erp-signature": "0".repeat(64) },
  });
}

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetAllMocks(); });

describe("Avina destination media", () => {
  it("forwards the original signed body beyond the old limit only for geography", async () => {
    vi.stubEnv("ADMIN_API_ORIGIN", "http://admin-api:8040");
    const fetch = vi.fn().mockResolvedValue(Response.json({ slug: country }));
    vi.stubGlobal("fetch", fetch);
    const body = JSON.stringify({ galleryImages: ["a".repeat(450_000), "b".repeat(450_000)] });
    expect((await publishGeography(publication(body))).status).toBe(200);
    const [url, options] = fetch.mock.calls[0];
    expect(String(url)).toBe("http://admin-api:8040/internal/avina/geography-profile");
    expect(options.body.toString()).toBe(body);
    expect(options.headers["x-erp-signature"]).toBe("0".repeat(64));
    expect((await publishHotel(publication(body))).status).toBe(413);
    expect((await publishGeography(publication("x".repeat(4_100_001)))).status).toBe(413);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("renders published country and city covers and only distinct managed gallery photos", async () => {
    const details = { image: cover, gallery: [photo, photo, cover, "https://outside.test/remote.webp"] };
    catalog.mockImplementation(async kind => ({ items: kind === "countries"
      ? [{ id: country, title: "ترکیه", details: { ...details, flag_image: flag } }]
      : kind === "destinations" ? [{ id: city, title: "آنتالیا", details: { ...details, country } }] : [] }));

    const listing = renderToStaticMarkup(await Destinations());
    expect(listing).toContain(`/api/catalog/media/${flag}`);
    expect(listing).toContain(`/api/catalog/media/${cover}?w=1600`);
    expect(listing).toContain(`/api/catalog/media/${cover}?w=640`);

    for (const [kind, id] of [["countries", country], ["cities", city]]) {
      const detail = renderToStaticMarkup(await Destination({ params: Promise.resolve({ kind, id }) }));
      expect(detail).toContain("گالری تصاویر");
      expect(detail).toContain(`/api/catalog/media/${cover}?w=1600`);
      expect(detail.split(`href="/api/catalog/media/${photo}"`)).toHaveLength(2);
      expect(detail).not.toContain(`href="/api/catalog/media/${cover}"`);
      expect(detail).not.toContain("outside.test");
    }
  });
});

import { describe, expect, it } from "vitest";
import { buildTravelRegions, discoveryHref, emptyTravelDirectory, hasTravelSearch, regionDisplayName, type DiscoveryOffer, type TravelDirectory } from "@/lib/travel-discovery";

const offer = (id: string, city: string, extra: Partial<DiscoveryOffer> = {}): DiscoveryOffer => ({ id, city, title: id, href: "/flights", scope: "domestic", ...extra });

describe("destination discovery", () => {
  it("groups multiple cities by province and deduplicates inventory ids", () => {
    const groups = buildTravelRegions([offer("a", "کیش"), offer("b", "قشم"), offer("a", "کیش"), offer("c", "مشهد")], emptyTravelDirectory);
    expect(groups.find(group => group.name === "هرمزگان")?.offerIds).toEqual(["a", "b"]);
    expect(groups.find(group => group.name === "خراسان رضوی")?.cities).toEqual(["مشهد"]);
  });
  it("prefers explicit CMS geography and image over defaults", () => {
    const directory: TravelDirectory = { ...emptyTravelDirectory, regions: [{ id: "region", name: "استان سفارشی", scope: "domestic", cities: ["كيش", "قشم"], image: "/photo.webp", summary: "معرفی", body: "راهنما" }] };
    const groups = buildTravelRegions([offer("a", "کیش"), offer("b", "قشم")], directory);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ id: "region", name: "استان سفارشی", image: "/photo.webp", body: "راهنما", offerIds: ["a", "b"] });
    expect(regionDisplayName("region", directory)).toBe("استان سفارشی");
  });
  it("joins countries by id or ISO code and never mixes scopes", () => {
    const directory = { ...emptyTravelDirectory, countries: [{ id: "tr", name: "ترکیه", code: "TR", image: "/turkey.webp" }] };
    const groups = buildTravelRegions([offer("a", "استانبول", { scope: "international", country: "tr" }), offer("b", "آنکارا", { scope: "international", country: "TR" }), offer("c", "کیش")], directory);
    expect(groups.find(group => group.name === "ترکیه")).toMatchObject({ scope: "international", kind: "country", offerIds: ["a", "b"], image: "/turkey.webp" });
    expect(groups.find(group => group.name === "هرمزگان")?.offerIds).toEqual(["c"]);
  });
  it("does not invent a province or country for unclassified destinations", () => {
    expect(buildTravelRegions([offer("x", "شهر ناشناخته", { scope: "international", country: "ZZ" })], emptyTravelDirectory)[0]).toMatchObject({ kind: "city", name: "شهر ناشناخته" });
    expect(buildTravelRegions([], emptyTravelDirectory)).toEqual([]);
  });
  it("honors CMS order and only creates cards with real services", () => {
    const region = (id: string, cities: string[]) => ({ id, name: id, cities, scope: "domestic" as const, image: "", summary: "", body: "" });
    const groups = buildTravelRegions([offer("a", "کیش"), offer("b", "مشهد")], { ...emptyTravelDirectory, regions: [region("mashhad", ["مشهد"]), region("kish", ["کیش"]), region("empty", ["تبریز"])] });
    expect(groups.map(group => group.id)).toEqual(["mashhad", "kish"]);
  });
  it("distinguishes a landing tab from an actual search, including restored default URL params", () => {
    expect(hasTravelSearch({ scope: "domestic", months: "6", travelers: "1", trip_type: "one-way" })).toBe(false);
    for (const query of [{ region: "r" }, { results: "1" }, { destination: "کیش" }, { trip_type: "round-trip" }]) expect(hasTravelSearch(query)).toBe(true);
    const href = discoveryHref("tours", "international", "کشور:ترکیه");
    const url = new URL(href, "https://example.test");
    expect(url.searchParams.get("type")).toBe("international");
    expect(url.searchParams.get("region")).toBe("کشور:ترکیه");
    expect(url.hash).toBe("#tour-results");
  });
  it("uses country and city priorities from the published directory, with configured alt text", () => {
    const directory: TravelDirectory = { regions: [], countries: [
      { id: "jp", name: "ژاپن", code: "JP", image: "", imageAlt: "سفر به ژاپن", flagImage: "/jp.webp" },
      { id: "tr", name: "ترکیه", code: "TR", image: "/tr.webp" },
    ], cities: [
      { id: "b", name: "شهر ب", country: "", province: "", image: "", imageAlt: "نمای شهر ب", summary: "معرفی شهر", body: "متن کامل" },
      { id: "a", name: "شهر الف", country: "", province: "", image: "" },
    ] };
    const groups = buildTravelRegions([offer("1", "استانبول", { scope: "international", country: "TR" }), offer("2", "توکیو", { scope: "international", country: "JP", image: "/unrelated.webp" }), offer("3", "شهر الف"), offer("4", "شهر ب")], directory);
    expect(groups.map(region => region.name)).toEqual(["ژاپن", "ترکیه", "شهر ب", "شهر الف"]);
    expect(groups[0]).toMatchObject({ image: "", imageAlt: "سفر به ژاپن", flagImage: "/jp.webp" });
    expect(groups[2]).toMatchObject({ summary: "معرفی شهر", body: "متن کامل", imageAlt: "نمای شهر ب" });
  });
  it("does not reconstruct hidden country cards from separately published services", () => {
    const offers = [offer("a", "استانبول", { scope: "international", country: "TR" }), offer("b", "دبی", { scope: "international", country: "AE" })];
    expect(buildTravelRegions(offers, { ...emptyTravelDirectory, authoritative: true, countries: [{ id: "tr", name: "ترکیه", code: "TR", image: "" }] }).map(region => region.name)).toEqual(["ترکیه"]);
  });
});

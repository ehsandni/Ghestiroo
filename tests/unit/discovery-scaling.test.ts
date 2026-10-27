import { describe, expect, it } from "vitest";
import { buildTravelRegions, emptyTravelDirectory, type DiscoveryOffer, type TravelDirectory } from "@/lib/travel-discovery";
import { homeDestinations, type HomeOffer } from "@/lib/home-discovery";
import { hotelDestinations, type Hotel } from "@/app/hotels/hotel-model";

describe("discovery scaling and directory priorities", () => {
  it("retains first-match city priority when ID and name match different rows", () => {
    const cities = [
      { id: "first", name: "شهر مشترک", province: "استان اول", country: "", image: "" },
      { id: "wanted", name: "نام دوم", province: "استان دوم", country: "", image: "" },
    ];
    const offer: DiscoveryOffer = { id: "offer", title: "Offer", city: "شهر مشترک", cityId: "wanted", scope: "domestic", href: "/" };
    const directory: TravelDirectory = { ...emptyTravelDirectory, cities };
    expect(buildTravelRegions([offer], directory)[0].name).toBe("استان اول");
    directory.regions = [
      { id: "priority", name: "اولویت اول", scope: "domestic", cities: ["wanted"], image: "", summary: "", body: "" },
      { id: "next", name: "اولویت دوم", scope: "domestic", cities: ["شهر مشترک"], image: "", summary: "", body: "" },
    ];
    expect(buildTravelRegions([offer], directory)[0].id).toBe("priority");
  });

  it("groups 3000 offers without repeatedly scanning 300 directory entries", () => {
    let reads = 0;
    const size = 3000, cityCount = 300;
    const cities = Array.from({ length: cityCount }, (_, index) => ({
      id: `city-${index}`, get name() { reads++; return `Place ${index}`; },
      province: "", country: "", image: "",
    }));
    const offers: HomeOffer[] = Array.from({ length: size }, (_, index) => ({
      get id() { reads++; return `offer-${index}`; }, title: "Offer", city: `Place ${index % cityCount}`,
      scope: "domestic", href: "/", amounts: [{ amount: 100, currency: "IRT" }],
    }));
    const result = homeDestinations(offers, { ...emptyTravelDirectory, cities }, "domestic");
    expect(result).toHaveLength(cityCount);
    expect(result.every(group => group.count === 10 && group.starting[0].amount === 100)).toBe(true);
    console.log("discovery field reads (3000 offers, 300 cities):", reads);
    expect(reads).toBeLessThan(20 * (size + cityCount));
  });

  it("counts hotel destinations in one pass per grouping", () => {
    let reads = 0;
    const hotels: Pick<Hotel, "scope" | "city" | "province" | "country">[] = Array.from({ length: 3000 }, (_, index) => ({
      scope: "domestic", get city() { reads++; return `City ${index % 300}`; }, province: "", country: "",
    }));
    const result = hotelDestinations(hotels, "domestic", "city");
    expect(result).toHaveLength(300);
    expect(result.every(option => option.count === 10)).toBe(true);
    expect(reads).toBeLessThan(3000 * 5);
  });
});

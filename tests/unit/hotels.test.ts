import { describe, expect, it } from "vitest";
import { destinationMatch, filterHotels, hotelDestinations, hotelMonths, hotelQuery, initialHotelFilters, startingRoom, type Hotel, type HotelRoom } from "@/app/hotels/hotel-model";
import { safePurchaseReturn } from "@/lib/purchase-return";
const room = (currency: string, amount: number) => ({ currency, plans: [{ months: 6, total: amount, monthly_installment: amount / 10 }] } as HotelRoom);
const hotel = (changes: Partial<Hotel> = {}) => ({ id: "one", title: "هتل کیش", latin_title: "Kish", scope: "domestic", city: "کیش", province: "هرمزگان", country: "", district: "ساحل", stars: 5, rooms: [room("IRT", 1000)], ...changes } as Hotel);
describe("hotel discovery and payment display", () => {
  it("groups only the published hotels in the chosen scope", () => {
    const hotels = [hotel(), hotel({ id: "two", scope: "international", city: "استانبول", country: "ترکیه" })];
    expect(hotelDestinations(hotels, "domestic", "province")).toEqual([{ name: "هرمزگان", value: "province:هرمزگان", count: 1 }]);
    expect(filterHotels(hotels, initialHotelFilters({ scope: "international" }))).toHaveLength(1);
  });
  it("normalizes Persian letters without mixing province, city or country", () => {
    expect(destinationMatch(hotel(), "city:كيش")).toBe(true);
    expect(destinationMatch(hotel(), "province:کیش")).toBe(false);
    expect(filterHotels([hotel()], initialHotelFilters({ query: "كيش" }))).toHaveLength(1);
  });
  it("never compares amounts across currencies", () => {
    const mixed = hotel({ scope: "international", rooms: [room("IRT", 100000), room("USD", 100)] });
    expect(startingRoom(mixed, initialHotelFilters({}))).toBeUndefined();
    expect(startingRoom(mixed, initialHotelFilters({ currency: "USD" }))?.currency).toBe("USD");
  });
  it("uses the chosen currency for budget and sort", () => {
    const items = [hotel({ id: "expensive", rooms: [room("USD", 200)] }), hotel({ id: "cheap", rooms: [room("USD", 100)] })];
    expect(filterHotels(items, initialHotelFilters({ currency: "USD", max_monthly: "15", sort: "total" })).map(item => item.id)).toEqual(["cheap"]);
  });
  it("retains only hotel selection in the safe account return path", () => {
    const query = hotelQuery(initialHotelFilters({ months: "9" }), { checkin: "2030-01-10", checkout: "2030-01-13", rooms: 2, guests: 4, nights: 3 }, "double");
    expect(safePurchaseReturn(`/hotels/hotel-one?${query}&password=secret#rooms`)).toBe(`/hotels/hotel-one?${query}#rooms`);
    expect(safePurchaseReturn("/hotels/../../admin")).toBeNull();
  });
  it("accepts all five periods and defaults invalid values to six", () => {
    for (const value of [3,4,6,9,12]) expect(hotelMonths(String(value))).toBe(value);
    expect(hotelMonths("0")).toBe(6);
  });
});

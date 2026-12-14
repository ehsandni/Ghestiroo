import type { Page } from "@playwright/test";
import { homeHotelSearchData, homeTourSearchData } from "../../../lib/home-stay-search";
import { flightToday } from "../../../lib/flights";

// The public browser suite runs without an admin backend. Supply its search metadata
// explicitly so controls load through the same HTTP contract as the public site.
export async function mockHomeStaySearch(page: Page) {
  const today = flightToday();
  await page.route("**/api/home/search?service=tour", route => route.fulfill({
    json: { tour: homeTourSearchData([], today) },
  }));
  await page.route("**/api/home/search?service=hotel", route => route.fulfill({
    json: { hotel: homeHotelSearchData({ items: [], today,
      stay: { checkin: "", checkout: "", rooms: 1, guests: 2, nights: 1 } }) },
  }));
}

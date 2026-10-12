import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { SearchBoxPage } from "./search-box.page";

for (const width of [1440, 390]) test(`hotel search matches the flight surface with hotel content at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 1000 });
  const flight = new SearchBoxPage(page, "flights");
  await flight.open();
  const reference = await flight.appearance();
  const hotel = new SearchBoxPage(page, "hotels");
  await hotel.open();
  await hotel.expectAppearance(reference);
  await hotel.expectHotelContent();
  if (width === 390) await hotel.expectMobileSubmit();
  const accessibility = await new AxeBuilder({ page }).include('section[aria-label="انتخاب مقصد و اقامت"]').withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(accessibility.violations).toEqual([]);
  await hotel.screenshot(testInfo.outputPath("hotel-search.png"));
});

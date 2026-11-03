import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { SearchBoxPage } from "./search-box.page";

for (const width of [1440, 390]) test(`flight and hotel search controls remain usable at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 1000 });
  const flight = new SearchBoxPage(page, "flights");
  await flight.open();
  await flight.expectUsableGeometry();
  const hotel = new SearchBoxPage(page, "hotels");
  await hotel.open();
  // The current hotel layout has its own content width and colors; test usability rather than equality of brand styling.
  await hotel.expectUsableGeometry();
  await hotel.expectHotelContent();
  if (width === 390) await hotel.expectMobileSubmit();
  const accessibility = await new AxeBuilder({ page }).include('section[aria-label="انتخاب مقصد و اقامت"]').withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(accessibility.violations).toEqual([]);
  await hotel.screenshot(testInfo.outputPath("hotel-search.png"));
});

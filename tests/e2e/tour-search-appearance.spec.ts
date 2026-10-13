import { test } from "@playwright/test";
import { TourSearchPage } from "./tour-search.page";

test.describe("Tour search matches the flight search design", () => {
  for (const width of [1440, 768, 390, 360]) {
    test(`preserves flight shell, controls and focus outline at ${width}px`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 1000 });
      const search = new TourSearchPage(page);
      const reference = await search.flightAppearance();
      for (const scope of ["domestic", "international"] as const) {
        await search.open(scope);
        await search.expectFlightAppearance(reference);
        await search.screenshot(testInfo.outputPath(`tour-search-${scope}-${width}.png`));
        await search.expectDatePopoverContained();
      }
    });
  }
});

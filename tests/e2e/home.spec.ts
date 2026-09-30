import { expect, test } from "@playwright/test";
import { HomePage } from "./pages/home.page";
import { ToursPage } from "./pages/tours.page";

test("home search keeps the selected service and destination", async ({ page }) => {
  const home = new HomePage(page);
  await home.open();
  await home.searchHotels("استانبول");

  await expect(page).toHaveURL(/\/hotels\?/);
  const url = new URL(page.url());
  expect(url.searchParams.get("product")).toBe("hotel");
  expect(url.searchParams.get("destination")).toBe("استانبول");
});

test("tour list opens a real tour detail page", async ({ page }) => {
  const tours = new ToursPage(page);
  await tours.openFirstTour();
  await expect(page).toHaveURL(/\/tours\/[^/]+$/);
  await tours.expectDetail();
});

test("mobile visitors can search for a hotel", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const home = new HomePage(page);
  await home.open();
  await home.searchHotels("کیش");

  await expect(page).toHaveURL(/\/hotels\?/);
  expect(new URL(page.url()).searchParams.get("destination")).toBe("کیش");
});

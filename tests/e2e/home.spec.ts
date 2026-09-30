import { expect, test } from "@playwright/test";
import { HomePage } from "./pages/home.page";
import { ToursPage } from "./pages/tours.page";

test("/home renders the current home page", async ({ page }) => {
  await page.goto("/home");

  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("سفر خوب را انتخاب کن");
});

test("the root permanently redirects to /home", async ({ page, request }) => {
  const response = await request.get("/", { maxRedirects: 0 });

  expect(response.status()).toBe(308);
  expect(response.headers().location).toBe("/home");

  await page.goto("/");
  await expect(page).toHaveURL(/\/home$/);
});

test("home navigation and featured offers use the canonical route", async ({ page }) => {
  await page.goto("/tours");
  await page.getByRole("link", { name: "قسطی روو، صفحه خانه" }).click();
  await expect(page).toHaveURL(/\/home$/);

  const navigation = page.getByRole("navigation", { name: "ناوبری اصلی" });
  await expect(navigation.getByRole("link", { name: "خانه" })).toHaveAttribute("href", "/home");
  await navigation.getByRole("link", { name: "پیشنهادهای ویژه" }).click();

  await expect(page).toHaveURL(/\/home#featured-tours$/);
  await expect(page.locator("#featured-tours")).toBeInViewport();
});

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

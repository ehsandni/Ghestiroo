import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("destination mosaic precedes service countries and selections open their service pages", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/home");
  const results = page.locator("#home-service-results");
  const mosaic = page.locator("[data-home-destination-mosaic]");
  await expect(results.getByRole("button", { name: /ترکیه.*تور منتشرشده/ })).toBeVisible();
  expect(await mosaic.evaluate(el => el.getBoundingClientRect().top)).toBeLessThan(await results.evaluate(el => el.getBoundingClientRect().top));
  expect((await new AxeBuilder({ page }).include("#home-service-results").withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  await results.getByRole("button", { name: /ترکیه.*تور منتشرشده/ }).click();
  await expect(page).toHaveURL(url => url.pathname === "/tours" && !!url.searchParams.get("region"));
  await page.goto("/home");
  await page.getByRole("tab", { name: "هتل", exact: true }).click();
  await results.getByRole("button", { name: /ترکیه.*هتل منتشرشده/ }).click();
  await expect(page).toHaveURL(url => url.pathname === "/hotels" && !!url.searchParams.get("region"));
});

test("rapid service changes discard stale responses; empty, retry and mobile keyboard work", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  let flightFails = true;
  await page.route("**/api/home/discovery?**", async route => {
    const q = new URL(route.request().url()).searchParams;
    const service = q.get("service");
    if (service === "tour") await new Promise(resolve => setTimeout(resolve, 900));
    const empty = { inventory: 0, total: 0, destinations: [], cards: [], page: 1, pages: 1 };
    await route.fulfill({ json: service === "hotel" ? { ...empty, inventory: 1, destinations: [{ id: "country:test", name: "مقصد آزمایشی هتل", count: 1, cities: [], image: "/home-tours/hotel-antalya.webp", starting: [{ amount: 500, currency: "EUR" }] }] } : empty }).catch(() => {});
  });
  await page.route("**/api/home/flight-picks?**", route => route.fulfill(flightFails ? { status: 503, json: { error: "خطای آزمایشی" } } : { json: { groups: [] } }));
  await page.goto("/home");
  await page.getByRole("tab", { name: "هتل", exact: true }).click();
  const results = page.locator("#home-service-results");
  await expect(results).toContainText("مقصد آزمایشی هتل");
  await page.waitForTimeout(1100);
  await expect(results).toContainText("مقصد آزمایشی هتل");
  await page.getByRole("tab", { name: "اتوبوس", exact: true }).click();
  await expect(results).toContainText("هنوز گزینه‌ای در این بخش ثبت نشده است");
  await page.getByRole("tab", { name: "پرواز", exact: true }).click();
  await expect(results.getByRole("alert")).toContainText("پروازها موقتاً در دسترس نیستند");
  flightFails = false;
  await results.getByRole("button", { name: "تلاش دوباره" }).click();
  await expect(results).toContainText("هنوز مسیر منتخبی در این بخش تعریف نشده است");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("tab", { name: "هتل", exact: true }).click();
  const card = results.getByRole("button", { name: /مقصد آزمایشی هتل/ });
  await card.focus(); await expect(card).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(url => url.pathname === "/hotels" && url.searchParams.get("region") === "country:test");
});


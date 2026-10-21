import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("published country cards open real tour and hotel catalogs inline", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.goto("/home");
  const results = page.locator("#home-service-results");
  await expect(results.getByRole("heading", { name: "تورهای کشورهای جهان" })).toBeVisible();
  await expect(results.getByRole("button", { name: /ترکیه.*تور منتشرشده/ })).toBeVisible();
  await results.scrollIntoViewIfNeeded();
  await expect.poll(() => results.locator("img").first().evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  await results.screenshot({ path: testInfo.outputPath("home-countries-desktop.png") });
  await results.getByRole("button", { name: /ترکیه.*تور منتشرشده/ }).click();
  await expect(results.getByRole("heading", { name: "تورهای ترکیه" })).toBeVisible();
  await expect(results.locator("article")).not.toHaveCount(0);
  await expect(results).not.toContainText("پوکت");
  await expect(results.locator("article").first().getByRole("link", { name: "مشاهدهٔ جزئیات" })).toHaveAttribute("href", /\/tours\/tour-/);
  await expect.poll(() => results.locator("img").first().evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  await results.screenshot({ path: testInfo.outputPath("home-tour-results-desktop.png") });
  expect((await new AxeBuilder({ page }).include("#home-service-results").withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
  await expect(page).toHaveURL(/\/home$/);
  const mosaic = page.getByText("کجا می‌خواهی بروی؟", { exact: true });
  expect(await results.evaluate(el => el.getBoundingClientRect().top)).toBeLessThan(await mosaic.evaluate(el => el.getBoundingClientRect().top));
  await page.getByRole("tab", { name: "هتل", exact: true }).click();
  await expect(results).toHaveAttribute("data-home-results", "hotel");
  await results.getByRole("button", { name: /ترکیه.*هتل منتشرشده/ }).click();
  await expect(results.locator("article")).toHaveCount(2);
  await expect(results.locator("article").first().getByRole("link", { name: "مشاهدهٔ جزئیات" })).toHaveAttribute("href", /\/hotels\/hotel-antalya/);
  await page.setViewportSize({ width: 390, height: 844 });
  await results.locator("article").first().scrollIntoViewIfNeeded();
  await expect.poll(() => results.locator("img").first().evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await results.screenshot({ path: testInfo.outputPath("home-hotel-results-mobile.png") });
});

test("rapid service changes discard stale responses; empty, retry and mobile keyboard work", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  let flightFails = true;
  await page.route("**/api/home/discovery?**", async route => {
    const q = new URL(route.request().url()).searchParams;
    const service = q.get("service");
    if (service === "tour") await new Promise(resolve => setTimeout(resolve, 900));
    if (service === "flight" && flightFails) { await route.fulfill({ status: 503, json: { error: "خطای آزمایشی" } }).catch(() => {}); return; }
    const empty = { inventory: 0, total: 0, destinations: [], cards: [], page: 1, pages: 1 };
    await route.fulfill({ json: service === "hotel" ? { ...empty, inventory: 1, destinations: [{ id: "country:test", name: "مقصد آزمایشی هتل", count: 1, cities: [], image: "/home-tours/hotel-antalya.webp", starting: [{ amount: 500, currency: "EUR" }] }] } : empty }).catch(() => {});
  });
  await page.goto("/home");
  await page.getByRole("tab", { name: "هتل", exact: true }).click();
  const results = page.locator("#home-service-results");
  await expect(results).toContainText("مقصد آزمایشی هتل");
  await page.waitForTimeout(1100);
  await expect(results).toContainText("مقصد آزمایشی هتل");
  await page.getByRole("tab", { name: "اتوبوس", exact: true }).click();
  await expect(results).toContainText("هنوز گزینه‌ای در این بخش ثبت نشده است");
  await page.getByRole("tab", { name: "پرواز", exact: true }).click();
  await expect(results.getByRole("alert")).toContainText("اطلاعات موقتاً در دسترس نیست");
  flightFails = false;
  await results.getByRole("button", { name: "تلاش دوباره" }).click();
  await expect(results).toContainText("هنوز گزینه‌ای در این بخش ثبت نشده است");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("tab", { name: "هتل", exact: true }).click();
  const card = results.getByRole("button", { name: /مقصد آزمایشی هتل/ });
  await card.focus(); await expect(card).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const next = page.waitForRequest(r => r.url().includes("/api/home/discovery?") && new URL(r.url()).searchParams.has("region"));
  await page.keyboard.press("Enter"); await next;
  await expect(results).toBeFocused();
  await expect(page).toHaveURL(/\/home$/);
});


import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("published catalog renders real filters, scope, dates, 12 payments and pagination", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/tours?results=1");
  const cards = page.locator("#tour-results article");
  await expect(cards).toHaveCount(9);
  await cards.first().scrollIntoViewIfNeeded();
  await expect(cards.first().locator("img")).toBeVisible();
  await expect.poll(() => cards.first().locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator("header").filter({has:page.locator("h1#country-tours-title")})).toContainText("۱۳ تور");
  await page.getByRole("navigation", { name: "صفحه‌بندی تورها" }).getByRole("link", { name: "بعدی", exact: true }).click();
  await expect(cards).toHaveCount(4);
  await page.goto("/tours?type=domestic&results=1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("تورهای داخلی");
  await expect(cards).toHaveCount(3);
  await expect(cards.first()).toContainText("۳۰٬۰۰۰٬۰۰۰ تومان");
  await page.goto("/tours?type=international&currency=EUR&budget=80");
  // The selectable EUR package has no fixed payment before a hotel/transport is chosen.
  await expect(cards).toHaveCount(3);
  await expect(cards.first()).toContainText("۱٬۳۶۰ یورو");
  await cards.first().getByRole("button", { name: /^بازه‌های سفر/ }).click();
  const periods=page.getByRole("dialog");
  await expect(periods).toBeVisible();
  await expect(periods.getByRole("link").first()).toHaveAttribute("href",/\/tours\//);
  await expect(periods).not.toContainText("TEST-ONLY-PRIVATE");
});

test("group size matches the CMS capacity of the selected departure", async ({ page }) => {
  const catalog = await (await page.request.get("/api/catalog/tours")).json();
  const departure = catalog.items.find((item: { id: string }) => item.id === "tour-0").details.departures[0].departure;
  await page.goto(`/tours?currency=EUR&travelers=3&date=${departure}&until=${departure}&available=1`);
  await expect(page.locator("#tour-results article")).toHaveCount(0);
  await page.goto(`/tours?currency=EUR&travelers=2&date=${departure}&until=${departure}&available=1`);
  await expect(page.locator("#tour-results article")).toHaveCount(1);
  expect(new URL(page.url()).searchParams.get("date")).toBe(departure);
  expect(new URL(page.url()).searchParams.get("until")).toBe(departure);
});

test("saving tour payment and page content in admin updates the public page", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("http://127.0.0.1:3151/admin/login");
  await page.getByLabel("نام کاربری").fill("tourtest");
  await page.getByLabel("رمز عبور", { exact: true }).fill("Tour-test-only-Password-4689");
  await page.getByRole("button", { name: /ورود/ }).click();
  await expect(page).toHaveURL(/\/admin(?:\?|$)/);
  await page.goto("http://127.0.0.1:3151/admin/catalog/tours?edit=tour-0");
  await page.getByLabel("پیش‌پرداخت هر نفر").fill("500");
  await page.getByLabel("مبلغ هر یک از ۱۲ قسط").fill("90");
  await expect(page.getByRole("textbox", { name: "جمع کل پیشنهاد پایه", exact: true })).toHaveValue("1,580");
  await Promise.all([
    page.waitForURL(url => url.pathname === "/admin/catalog/tours" && url.searchParams.has("notice")),
    page.getByRole("button", { name: "ذخیره محتوا", exact: true }).click(),
  ]);
  await page.goto("http://127.0.0.1:3151/admin/catalog/tour-content?edit=content-hero-domestic");
  await page.getByLabel("تیتر یا عنوان بخش").fill("تور داخلی با عنوان ویرایش‌شده در پنل");
  await Promise.all([
    page.waitForURL(url => url.pathname === "/admin/catalog/tour-content" && url.searchParams.has("notice")),
    page.getByRole("button", { name: "ذخیره محتوا", exact: true }).click(),
  ]);
  await page.goto("/tours?type=domestic");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("تور داخلی با عنوان ویرایش‌شده در پنل");
  await page.goto("/tours?currency=EUR");
  await expect(page.locator("#tour-results article").first()).toContainText("۱٬۵۸۰ یورو");
});

for (const width of [1440, 1024, 768, 390, 360]) {
  test(`CMS page layout and accessibility ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 950 });
    await page.goto("/tours?results=1");
    await expect(page.locator("#tour-results article")).toHaveCount(9);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width === 1440 || width === 360) {
      expect((await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
      const opener = width<640 ? page.locator('summary[aria-label^="بازه‌های سفر"]').first() : page.getByRole("button", { name: /^بازه‌های سفر/ }).first();
      await opener.focus(); await opener.press("Enter");
      if(width<640){
        await expect(page.locator("details[open]")).toBeVisible();
        expect((await new AxeBuilder({page}).include("details[open]").withTags(["wcag2a","wcag2aa","wcag21aa"]).analyze()).violations).toEqual([]);
        await opener.press("Enter");
      } else {
        await expect(page.getByRole("dialog")).toBeVisible();
        expect((await new AxeBuilder({page}).include("dialog").withTags(["wcag2a","wcag2aa","wcag21aa"]).analyze()).violations).toEqual([]);
        await page.keyboard.press("Escape"); await expect(opener).toBeFocused();
      }
    }
    const cards = page.locator("#tour-results article");
    for (const card of await cards.all()) {
      await card.scrollIntoViewIfNeeded();
      await expect.poll(() => card.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    }
    await cards.first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`tours-cards-${width}.png`), caret: "initial" });
    await page.getByRole("heading", { level: 1 }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`tours-${width}.png`), fullPage: true, caret: "initial" });
  });
}

test("broken catalog photos have a visible branded fallback", async ({ page }) => {
  await page.route("**/api/catalog/media/**", route => route.abort());
  await page.goto("/tours?results=1");
  const card = page.locator("#tour-results article").first();
  await card.scrollIntoViewIfNeeded();
  await expect(card.getByText("قسطی روو", { exact: true })).toBeVisible();
  await expect(card.locator("img")).toHaveCount(0);
});

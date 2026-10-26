import { observeHomeSearch, homeSearchQuery } from "../home-inline-search";
import { expect, test } from "@playwright/test";
import { HomePage } from "./pages/home.page";
import { ToursPage } from "./pages/tours.page";
import AxeBuilder from "@axe-core/playwright";

test.beforeEach(({ page }) => observeHomeSearch(page));

test("home replaces sample tour and hotel shelves with the selected service catalog", async ({ page }) => {
  await page.route("**/api/home/discovery?**", route => route.fulfill({ json: { destinations: [], cards: [], total: 0, inventory: 0, page: 1, pages: 1 } }));
  await page.goto("/home");
  const section = page.locator("#home-service-results");
  await expect(section).toHaveAttribute("data-home-results", "tour");
  await expect(section).toContainText("هنوز گزینه‌ای در این بخش ثبت نشده است");
  await expect(page.locator("#featured-tours, #featured-hotels")).toHaveCount(0);
  await page.getByRole("tab", { name: "هتل", exact: true }).click();
  await expect(section).toHaveAttribute("data-home-results", "hotel");
  await expect(section).toContainText("هنوز گزینه‌ای در این بخش ثبت نشده است");
  const accessibility = await new AxeBuilder({ page }).include("#home-service-results").withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(accessibility.violations).toEqual([]);
});

test("concept previews keep their original headings and tour layout", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const variant of ["luxury-minimal", "premium-vibrant"]) {
    await page.goto(`/concept/${variant}`);
    await expect(page.locator("[data-public-home]")).toHaveCount(0);
    await expect(page.locator("[data-home-hero]")).toHaveCount(0);
    await expect(page.locator("#featured-tours").getByRole("article")).toHaveCount(3);
    await expect(page.getByRole("group", { name: "نوع تور" })).toHaveCount(0);
    await expect(page.getByRole("group", { name: "محدودهٔ سفر", exact: true })).toHaveCount(0);
    await expect(page.getByRole("tablist", { name: "نوع خدمت سفر", exact: true }).getByRole("tab")).toHaveText(["تور", "پرواز", "هتل", "ویزا"]);
    const hero = page.locator("[data-concept-home] section").first();
    expect(await hero.evaluate((element) => getComputedStyle(element).minHeight)).toBe("720px");
    for (const container of await page.locator("[data-concept-home] [class*='container']:not(footer *)").all()) {
      expect((await container.boundingBox())!.width).toBeCloseTo(1220, 0);
    }
  }
});

for (const width of [1904, 1440, 1024, 768, 390, 360]) {
  test(`home with photo hero and soft sections at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/home");
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: testInfo.outputPath(`hero-search-${width}.png`) });
    const hero = page.locator("[data-public-home] section").first();
    const heroBounds = (await hero.boundingBox())!;
    expect(heroBounds.height).toBeGreaterThan(180);
    expect(heroBounds.height).toBeLessThanOrEqual(page.viewportSize()!.height / 2);
    await expect(hero).toHaveAttribute("aria-hidden", "true");
    await expect(hero.locator('img[data-hero-image="tour-international"]')).toBeVisible();
    await expect(hero.locator("img")).toHaveAttribute("alt", "");
    await expect(hero).toHaveText("");
    await expect(hero.locator("h1, a, button")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("قسطی روو؛ انتخاب سفر و پرداخت اقساطی");
    const search = page.getByRole("region", { name: "جست‌وجوی سفر", exact: true });
    const searchBounds = (await search.boundingBox())!;
    const firstInput = search.getByRole("button", { name: /^مقصد:/ });
    await expect(firstInput).toBeVisible();
    await expect(firstInput).toBeInViewport();
    const searchTabs = search.getByRole("tab");
    await expect(searchTabs).toHaveCount(7);
    for (const control of [firstInput, ...await searchTabs.all(), ...await search.getByRole("combobox").all(), search.getByRole("button", { name: "جست‌وجوی تور", exact: true })]) {
      await expect(control).toBeVisible();
      await expect(control).toBeEnabled();
      const bounds = (await control.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(searchBounds.x - 1);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(searchBounds.x + searchBounds.width + 1);
      expect(bounds.y).toBeGreaterThanOrEqual(searchBounds.y - 1);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(searchBounds.y + searchBounds.height + 1);
    }
    expect(await search.getByRole("tablist").evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await expect(page.locator("[data-public-home] h2:visible")).toHaveText([
      "تورهای کشورهای جهان",
      "پرداخت را طوری بچین که غافلگیر نشوی",
      "یک مسیر برای همهٔ نیازهای سفر",
      "جواب‌ها، قبل از شروع روشن‌اند",
      "با یک گفت‌وگوی کوتاه، مسیر مناسب را پیدا کن."
    ]);
    const captions = page.locator("[data-public-home] [class*='sectionTitle'] > span");
    await expect(captions).toHaveText([
      "کجا می‌خواهی بروی؟",
      "شفافیت پیش از تعهد", "خدمات سفر", "سؤال‌های رایج"
    ]);
    for (const caption of await captions.all()) {
      expect(await caption.evaluate((element) => getComputedStyle(element).color)).toBe("rgb(181, 22, 77)");
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const containerWidth = Math.min(1040, width - (width <= 760 ? 40 : 96));
    for (const container of await page.locator("[data-public-home] [class*='container']").all()) {
      const bounds = (await container.boundingBox())!;
      expect(bounds.width).toBeCloseTo(containerWidth, 0);
      expect(bounds.x).toBeCloseTo((width - containerWidth) / 2, 0);
    }
    for (const [layoutName, desktopGap] of [["installmentLayout", 76], ["faqLayout", 80]] as const) {
      const layout = page.locator(`[data-public-home] [class*='${layoutName}']`);
      const layoutStyle = await layout.evaluate((element) => ({
        columns: getComputedStyle(element).gridTemplateColumns.split(" ").length,
        gap: getComputedStyle(element).columnGap
      }));
      expect(layoutStyle).toEqual({ columns: width <= 1040 ? 1 : 2, gap: `${width <= 1040 ? 38 : desktopGap}px` });
      const first = (await layout.locator(":scope > *").nth(0).boundingBox())!;
      const second = (await layout.locator(":scope > *").nth(1).boundingBox())!;
      if (width <= 1040) expect(second.y).toBeGreaterThanOrEqual(first.y + first.height);
      else expect(first.x).toBeGreaterThanOrEqual(second.x + second.width);
    }
    const section = page.locator("#home-service-results");
    await expect(section).toBeVisible();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({ path: testInfo.outputPath(`home-${width}.png`), fullPage: true });
    await section.screenshot({ path: testInfo.outputPath(`tours-${width}.png`), style: "body > header, .skip-link { visibility: hidden !important; }" });
    if (width === 1440 || width === 390) {
      for (const [name, sectionClass] of [["services", "serviceSection"], ["faq", "faqSection"]] as const) {
        await page.locator(`[data-public-home] [class*='${sectionClass}']`).screenshot({
          path: testInfo.outputPath(`${name}-${width}.png`),
          style: "body > header, .skip-link { visibility: hidden !important; }"
        });
      }
    }
  });
}

test("home photography uses WebP while the transparent header keeps its PNG source", async ({ page }) => {
  await page.goto("/home");
  await expect(page.getByRole("banner").getByRole("img")).toHaveCount(1);
  await expect(page.getByRole("contentinfo", { name: "اطلاعات و پیوندهای قسطی روو" }).getByRole("img")).toHaveCount(1);
  const sources = await page.locator("img").evaluateAll((images) => images.map((image) => {
    const url = new URL(image.getAttribute("src")!, window.location.href);
    const source = url.searchParams.get("url") ?? url.pathname;
    return new URL(source, window.location.href).pathname;
  }));
  expect(sources.length).toBeGreaterThanOrEqual(3);
  for (const source of sources) expect(source).toMatch(/\.webp$|^\/api\/catalog\/media\/|^\/_next\/static\/media\/brand-logo-header-transparent\.[a-z0-9_-]+\.png$/i);
});

test("/home renders the current home page", async ({ page }) => {
  await page.goto("/home");

  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("قسطی روو؛ انتخاب سفر و پرداخت اقساطی");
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

  await expect(page).toHaveURL(/\/home#home-service-results$/);
  await expect(page.locator("#home-service-results")).toBeInViewport();
});

for (const mobile of [false, true]) {
  test(`reservation and payment navigation opens /terms without a fragment (${mobile ? "mobile" : "desktop"})`, async ({ page }) => {
    await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await page.goto("/home", { waitUntil: "domcontentloaded" });
    await expect(page.locator("header").getByRole("status")).toHaveCount(0);

    if (mobile) {
      await page.getByRole("button", { name: "باز کردن منو", exact: true }).click();
    }
    const navigation = mobile
      ? page.getByRole("dialog", { name: "ناوبری موبایل", exact: true })
      : page.getByRole("navigation", { name: "ناوبری اصلی", exact: true });
    const guide = navigation.getByRole("button", { name: "راهنمای سفر و خرید اقساطی", exact: true });
    if (mobile) await guide.click();
    else await guide.press("ArrowDown");

    const terms = navigation.getByRole(mobile ? "link" : "menuitem", { name: "قوانین رزرو و پرداخت", exact: true });
    await expect(terms).toHaveAttribute("href", "/terms");
    await terms.click();
    await expect(page).toHaveURL(/\/terms$/);
    if (mobile) await expect(navigation).not.toBeVisible();
  });
}

test("home hotel search keeps the selected scope and stay", async ({ page }) => {
  const home = new HomePage(page);
  await home.open();
  await home.searchHotels("international");

  await homeSearchQuery(page);
  const url = { searchParams: await homeSearchQuery(page) };
  expect(url.searchParams.get("scope")).toBe("international");
  expect(url.searchParams.get("date")).toBe("2030-01-10");
  expect(url.searchParams.get("until")).toBe("2030-01-13");
  expect(url.searchParams.get("rooms")).toBe("1");
  expect(url.searchParams.get("travelers")).toBe("2");
});

test("tour list opens its twelve-month offer details", async ({ page }) => {
  const tours = new ToursPage(page);
  await tours.openFirstTour();
  await expect(page).toHaveURL(/\/tours\?results=1$/);
  await tours.expectDetail();
});

test("mobile visitors can search for a hotel", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const home = new HomePage(page);
  await home.open();
  await home.searchHotels("domestic");

  await homeSearchQuery(page);
  expect((await homeSearchQuery(page)).get("scope")).toBe("domestic");
  expect((await homeSearchQuery(page)).get("date")).toBe("2030-01-10");
});

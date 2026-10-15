import { expect, test } from "@playwright/test";
import { HomePage } from "./pages/home.page";
import { ToursPage } from "./pages/tours.page";
import AxeBuilder from "@axe-core/playwright";

test("home tours filter locally, reset destinations, and open matching details", async ({ page }) => {
  await page.goto("/home");
  const section = page.locator("#featured-tours");
  const scope = section.getByRole("group", { name: "نوع تور" });
  const destination = section.getByRole("group", { name: "مقصد تور" });
  const cards = section.getByRole("article");
  await expect(scope.getByRole("button", { name: "خارجی", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(cards).toHaveCount(2);
  await expect(cards.getByText("قیمت کل نمونه", { exact: true })).toHaveCount(2);
  await expect(cards.getByText("پیش‌پرداخت", { exact: true })).toHaveCount(2);
  await expect(cards.getByText("اقساط ۱۲ماهه", { exact: true })).toHaveCount(2);
  await expect(cards.getByText("مبالغ نمونهٔ طراحی", { exact: true })).toHaveCount(2);
  for (const card of await cards.all()) {
    await expect(card.locator("dd")).toHaveText([/تومان/, /تومان\s*در ماه/]);
  }
  await expect(cards.getByText("تصویر نمونهٔ هتل", { exact: true })).toHaveCount(2);
  await expect(destination.getByRole("button")).toHaveText(["همهٔ مقصدها", "آنتالیا", "استانبول"]);
  await destination.getByRole("button", { name: "استانبول", exact: true }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards.getByRole("heading")).toHaveText("استانبول؛ شهر و خرید");
  await expect(cards.getByRole("link", { name: "جزئیات تور" })).toHaveAttribute("href", "/tours/istanbul-city-shopping");
  await expect(page).toHaveURL(/\/home$/);
  const domestic = scope.getByRole("button", { name: "داخلی", exact: true });
  await domestic.focus();
  await domestic.press("Enter");
  await expect(domestic).toBeFocused();
  await expect(domestic).toHaveAttribute("aria-pressed", "true");
  await expect(destination.getByRole("button", { name: "همهٔ مقصدها", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(destination.getByRole("button")).toHaveText(["همهٔ مقصدها", "کیش"]);
  await expect(cards).toHaveCount(1);
  await expect(cards.getByRole("heading")).toHaveText("کیش؛ آرامش کنار دریا");
  await destination.getByRole("button", { name: "کیش", exact: true }).press("Space");
  await expect(destination.getByRole("button", { name: "کیش", exact: true })).toHaveAttribute("aria-pressed", "true");
  const accessibility = await new AxeBuilder({ page }).include("#featured-tours").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(accessibility.violations).toEqual([]);
  await scope.getByRole("button", { name: "خارجی", exact: true }).click();
  await expect(destination.getByRole("button", { name: "همهٔ مقصدها", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(cards).toHaveCount(2);
  await destination.getByRole("button", { name: "آنتالیا", exact: true }).click();
  await cards.getByRole("link", { name: "جزئیات تور" }).click();
  await expect(page).toHaveURL(/\/tours\/antalya-beach-stay$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("آنتالیا؛ ساحل و اقامت");
  await page.goto("/home");
  await scope.getByRole("button", { name: "داخلی", exact: true }).click();
  await cards.getByRole("link", { name: "جزئیات تور" }).click();
  await expect(page).toHaveURL(/\/tours\/kish-seaside-rest$/);
});

test("home hotels filter independently and reset destinations with keyboard scope selection", async ({ page }) => {
  await page.goto("/home");
  const hotels = page.locator("#featured-hotels");
  const scope = hotels.getByRole("group", { name: "نوع هتل" });
  const destination = hotels.getByRole("group", { name: "مقصد هتل" });
  const cards = hotels.getByRole("article");
  await expect(cards).toHaveCount(3);
  await expect(destination.getByRole("button")).toHaveText(["همهٔ مقصدها", "استانبول", "پوکت", "دبی"]);
  await destination.getByRole("button", { name: "استانبول", exact: true }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards.getByRole("heading")).toHaveText("Marmara Vista Hotel");
  await expect(page.locator("#featured-tours").getByRole("article")).toHaveCount(2);
  await expect(page).toHaveURL(/\/home$/);
  const domestic = scope.getByRole("button", { name: "داخلی", exact: true });
  await domestic.press("Enter");
  await expect(domestic).toBeFocused();
  await expect(domestic).toHaveAttribute("aria-pressed", "true");
  await expect(destination.getByRole("button", { name: "همهٔ مقصدها", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(cards).toHaveCount(0);
  await expect(hotels.getByRole("region", { name: "هتل‌های نمایش‌داده‌شده" })).toHaveText("هنوز هتلی برای این محدوده اضافه نشده است.");
  await scope.getByRole("button", { name: "خارجی", exact: true }).press("Space");
  await expect(cards).toHaveCount(3);
  await expect(destination.getByRole("button", { name: "همهٔ مقصدها", exact: true })).toHaveAttribute("aria-pressed", "true");
  await destination.getByRole("button", { name: "دبی", exact: true }).click();
  await expect(cards.getByRole("heading")).toHaveText("Central Avenue Suites");
  await expect(cards.getByRole("link", { name: "بررسی هتل" })).toHaveAttribute("href", "/hotels");
  const accessibility = await new AxeBuilder({ page }).include("#featured-hotels").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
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
    expect(heroBounds.height).toBeCloseTo(width <= 760 ? Math.min(420, Math.max(240, width * 0.75)) : page.viewportSize()!.height / 2, 1);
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
      "پرداخت را طوری بچین که غافلگیر نشوی",
      "یک مسیر برای همهٔ نیازهای سفر",
      "جواب‌ها، قبل از شروع روشن‌اند",
      "با یک گفت‌وگوی کوتاه، مسیر مناسب را پیدا کن."
    ]);
    const captions = page.locator("[data-public-home] [class*='sectionTitle'] > span");
    await expect(captions).toHaveText([
      "کجا می‌خواهی بروی؟", "پکیج‌های منتخب", "اقامت در مقصد",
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
    const spacing = await page.locator("[data-public-home] #featured-tours").evaluate((element) => ({
      padding: getComputedStyle(element).paddingTop,
      headingGap: getComputedStyle(element.firstElementChild!.firstElementChild!).marginBottom
    }));
    expect(Number.parseFloat(spacing.padding)).toBeCloseTo(width <= 760 ? 32 : Math.min(64, Math.max(44, width * 0.042)), 0);
    expect(spacing.headingGap).toBe(`${width <= 760 ? 20 : 24}px`);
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
    const section = page.locator("#featured-tours");
    await section.scrollIntoViewIfNeeded();
    for (const card of await section.getByRole("article").all()) {
      const cardWidth = (await card.boundingBox())!.width;
      expect(cardWidth).toBeLessThanOrEqual(width <= 760 ? 280 : width <= 1040 ? containerWidth / 2 : 400);
      expect((await card.getByRole("img").boundingBox())!.height).toBe(160);
      const typeSize = await card.getByRole("heading").evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));
      expect(typeSize).toBeGreaterThanOrEqual(16);
      expect(typeSize).toBeLessThanOrEqual(18);
      expect(await card.locator("p").evaluate((element) => getComputedStyle(element).fontSize)).toBe("12px");
    }
    const hotels = page.locator("#featured-hotels").getByRole("article");
    await expect(hotels).toHaveCount(3);
    await expect(hotels.getByText("قیمت کل نمونه", { exact: true })).toHaveCount(3);
    await expect(hotels.getByText("پیش‌پرداخت", { exact: true })).toHaveCount(3);
    await expect(hotels.getByText("اقساط ۱۲ماهه", { exact: true })).toHaveCount(3);
    await expect(hotels.getByText("مبالغ نمونهٔ طراحی", { exact: true })).toHaveCount(3);
    for (const hotel of await hotels.all()) {
      expect((await hotel.getByRole("img").boundingBox())!.height).toBe(160);
      expect(await hotel.getByRole("heading").evaluate((element) => getComputedStyle(element).fontSize)).toBe("16px");
      expect(await hotel.locator("p").evaluate((element) => getComputedStyle(element).fontSize)).toBe("12px");
    }
    const results = section.getByRole("region", { name: "تورهای نمایش‌داده‌شده" });
    if (width <= 760) {
      expect(await results.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
      await results.focus();
      await results.press("ArrowLeft");
      await expect.poll(() => results.evaluate((element) => Math.abs(element.scrollLeft))).toBeGreaterThan(0);
      await results.evaluate((element) => { element.scrollLeft = 0; (element as HTMLElement).blur(); });
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({ path: testInfo.outputPath(`home-${width}.png`), fullPage: true });
    await section.screenshot({ path: testInfo.outputPath(`tours-${width}.png`), style: "body > header, .skip-link { visibility: hidden !important; }" });
    await page.locator("#featured-hotels").screenshot({ path: testInfo.outputPath(`hotels-${width}.png`), style: "body > header, .skip-link { visibility: hidden !important; }" });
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

test("all home images, including header and footer logos, use WebP sources", async ({ page }) => {
  await page.goto("/home");
  await expect(page.getByRole("banner").getByRole("img")).toHaveCount(1);
  await expect(page.getByRole("contentinfo", { name: "اطلاعات و پیوندهای قسطی روو" }).getByRole("img")).toHaveCount(1);
  const sources = await page.locator("img").evaluateAll((images) => images.map((image) => {
    const url = new URL(image.getAttribute("src")!, window.location.href);
    const source = url.searchParams.get("url") ?? url.pathname;
    return new URL(source, window.location.href).pathname;
  }));
  expect(sources.length).toBeGreaterThanOrEqual(11);
  for (const source of sources) expect(source).toMatch(/\.webp$/i);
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

  await expect(page).toHaveURL(/\/home#featured-tours$/);
  await expect(page.locator("#featured-tours")).toBeInViewport();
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

  await expect(page).toHaveURL(/\/hotels\?/);
  const url = new URL(page.url());
  expect(url.searchParams.get("scope")).toBe("international");
  expect(url.searchParams.get("date")).toBe("2030-01-10");
  expect(url.searchParams.get("until")).toBe("2030-01-13");
  expect(url.searchParams.get("rooms")).toBe("1");
  expect(url.searchParams.get("travelers")).toBe("2");
});

test("tour list opens its twelve-month offer details", async ({ page }) => {
  const tours = new ToursPage(page);
  await tours.openFirstTour();
  await expect(page).toHaveURL(/\/tours$/);
  await tours.expectDetail();
});

test("mobile visitors can search for a hotel", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const home = new HomePage(page);
  await home.open();
  await home.searchHotels("domestic");

  await expect(page).toHaveURL(/\/hotels\?/);
  expect(new URL(page.url()).searchParams.get("scope")).toBe("domestic");
  expect(new URL(page.url()).searchParams.get("date")).toBe("2030-01-10");
});

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { resolve } from "node:path";

const services = [
  ["tour", "تور"], ["flight", "پرواز"], ["train", "قطار"], ["bus", "اتوبوس"],
  ["hotel", "هتل"], ["smart", "پیشنهاد هوشمند"], ["visa", "ویزا"]
] as const;
type HeroKey = "tour-international" | "tour-domestic" | Exclude<(typeof services)[number][0], "tour">;

function expectedHeroHeight(page: Page) {
  const { width, height } = page.viewportSize()!;
  return width <= 760 ? Math.min(420, Math.max(240, width * 0.75)) : height / 2;
}

function controls(page: Page) {
  const search = page.getByRole("region", { name: "جست‌وجوی سفر", exact: true });
  const scope = search.getByRole("group", { name: "محدودهٔ سفر", exact: true });
  return {
    hero: page.locator("[data-home-hero]"), search,
    tabs: search.getByRole("tablist", { name: "نوع خدمت سفر", exact: true }),
    domestic: scope.getByRole("button", { name: "داخلی", exact: true }),
    international: scope.getByRole("button", { name: "خارجی", exact: true })
  };
}

async function expectFrame(page: Page, key: HeroKey) {
  const { hero } = controls(page);
  await expect(hero).toHaveAttribute("data-selected-hero", key);
  await expect(hero).toHaveAttribute("data-visible-hero", key);
  await expect(hero).toHaveAttribute("data-hero-loading", "false");
  await expect(hero).toHaveAttribute("data-hero-error", "false");
  await expect(hero.locator('[data-layer="previous"]')).toHaveCount(0);
  const image = hero.locator(`img[data-hero-image="${key}"]`);
  await expect.poll(() => image.evaluate((element) => {
    const image = element as HTMLImageElement;
    return image.complete && image.naturalWidth > 0;
  })).toBe(true);
  await expect(image).toHaveCSS("opacity", "1");
  await expect(image).toHaveAttribute("alt", "");
  const source = new URL((await image.getAttribute("src"))!, page.url());
  expect(source.pathname).toBe(`/images/home-hero/hero-${key}.webp`);
  if (page.viewportSize()!.width <= 760) {
    const displayed = await image.evaluate((element) => (element as HTMLImageElement).currentSrc);
    expect(new URL(displayed).pathname).toBe(`/images/home-hero/mobile/hero-${key}.webp`);
  }
}

function requestKey(url: string) {
  const location = new URL(url);
  const source = location.searchParams.get("url") ?? location.pathname;
  return source?.match(/^\/images\/home-hero\/hero-(.+)\.webp$/)?.[1];
}

function deferred() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => { release = resolve; });
  return { promise, release };
}

test("Hero follows all seven existing service tabs and both travel scopes", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/home");
  const { hero, tabs, international, domestic } = controls(page);
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText("تور");
  await expect(international).toHaveAttribute("aria-pressed", "true");
  await expectFrame(page, "tour-international");
  const initialHeight = (await hero.boundingBox())!.height;

  for (const scope of ["international", "domestic"] as const) {
    await (scope === "international" ? international : domestic).click();
    for (const [product, label] of services) {
      if (scope === "domestic" && product === "visa") continue;
      await tabs.getByRole("tab", { name: label, exact: true }).click();
      await expectFrame(page, product === "tour" ? `tour-${scope}` : product);
      expect((await hero.boundingBox())!.height).toBe(initialHeight);
      await expect(page).toHaveURL(/\/home$/);
    }
  }
  await expect(tabs.getByRole("tab", { name: "ویزا", exact: true })).toHaveCount(0);
  await expect(hero).toHaveAttribute("aria-hidden", "true");
  await expect(hero.getByRole("img")).toHaveCount(0);
});

test("foreign visa switching to domestic keeps Hero aligned with the final tour selection", async ({ page }) => {
  await page.goto("/home");
  const { search, tabs, domestic, international } = controls(page);
  await tabs.getByRole("tab", { name: "ویزا", exact: true }).click();
  await expectFrame(page, "visa");
  await domestic.click();
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText("تور");
  await expectFrame(page, "tour-domestic");
  const domesticTour = search.getByRole("form", { name: "جست‌وجوی تور داخلی", exact: true });
  await expect(domesticTour.getByRole("button", { name: "مقصد: همه مقصدها", exact: true })).toBeVisible();
  await expect(domesticTour.getByRole("button", { name: "سقف قسط ماهانه: نامحدود", exact: true })).toBeVisible();
  await international.click();
  await expectFrame(page, "tour-international");
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText("تور");
});

test("service image changes preserve trip choices and submit only when requested", async ({ page }) => {
  await page.goto("/home");
  const { search, tabs, domestic, international } = controls(page);
  const foreignTour = search.getByRole("form", { name: "جست‌وجوی تور خارجی", exact: true });
  const domesticTour = search.getByRole("form", { name: "جست‌وجوی تور داخلی", exact: true });
  await foreignTour.getByRole("button", { name: /^مقصد:/ }).click();
  await page.getByRole("dialog", { name: "انتخاب مقصد" }).getByRole("textbox", { name: "جست‌وجوی مقصد" }).fill("استانبول");
  await page.getByRole("dialog", { name: "انتخاب مقصد" }).getByRole("textbox", { name: "جست‌وجوی مقصد" }).press("Enter");
  await foreignTour.getByRole("button", { name: /^زمان حرکت:/ }).click();
  await page.getByRole("dialog", { name: "زمان حرکت تور" }).getByLabel("تاریخ حرکت از", { exact: true }).fill("2030-01-10");
  await page.getByRole("dialog", { name: "زمان حرکت تور" }).getByRole("button", { name: "تأیید بازه" }).click();
  await foreignTour.getByRole("button", { name: /^تعداد مسافر:/ }).click();
  const passengers = page.getByRole("dialog", { name: "تعداد مسافران تور" });
  await passengers.getByRole("button", { name: "افزایش تعداد مسافر" }).click();
  await passengers.getByRole("button", { name: "افزایش تعداد مسافر" }).click();
  await passengers.getByRole("button", { name: "تأیید مسافران" }).click();
  await foreignTour.getByRole("button", { name: /^سقف قسط ماهانه:/ }).click();
  const budget = page.getByRole("dialog", { name: "سقف قسط ماهانه", exact: true });
  await budget.getByRole("textbox", { name: "سقف قسط ماهانه", exact: true }).fill("150");
  await budget.getByRole("radio", { name: "دلار", exact: true }).check();
  await budget.getByRole("button", { name: "تأیید بودجه" }).click();
  for (const label of ["پرواز", "قطار", "اتوبوس", "هتل", "پیشنهاد هوشمند", "تور"]) {
    await tabs.getByRole("tab", { name: label, exact: true }).click();
    await expect(page).toHaveURL(/\/home$/);
  }
  await domestic.click();
  await domesticTour.getByRole("button", { name: /^مقصد:/ }).click();
  await page.getByRole("dialog", { name: "انتخاب مقصد" }).getByRole("textbox", { name: "جست‌وجوی مقصد" }).fill("کیش");
  await page.getByRole("dialog", { name: "انتخاب مقصد" }).getByRole("textbox", { name: "جست‌وجوی مقصد" }).press("Enter");
  await international.click();
  await expect(foreignTour.getByRole("button", { name: /^مقصد:/ })).toContainText("استانبول");
  await domestic.click();
  await expect(domesticTour.getByRole("button", { name: /^مقصد:/ })).toContainText("کیش");
  await international.click();
  await expect(foreignTour.getByRole("button", { name: /^تعداد مسافر:/ })).toContainText("۳ نفر");
  await expect(foreignTour.getByRole("button", { name: /^سقف قسط ماهانه:/ })).toContainText("۱۵۰ دلار");
  await expectFrame(page, "tour-international");
  await foreignTour.getByRole("button", { name: /جست‌وجو/ }).click();
  await expect(page).toHaveURL(/\/tours\?/);
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({
    type: "international", destination: "استانبول", date: "2030-01-10",
    travelers: "3", budget: "150", currency: "USD"
  });
});

test("only the default Hero is fetched initially and later images load on selection", async ({ page }) => {
  const requested = new Set<string>();
  page.on("request", (request) => {
    const key = requestKey(request.url());
    if (key) requested.add(key);
  });
  await page.goto("/home");
  await expectFrame(page, "tour-international");
  expect([...requested]).toEqual(["tour-international"]);
  // Responsive preloads carry the source in imagesrcset, not necessarily href.
  const heroPreloads = await page.locator('link[rel="preload"][as="image"]').evaluateAll((links) =>
    links.filter((link) => decodeURIComponent(link.getAttribute("imagesrcset") ?? link.getAttribute("href") ?? "").includes("/images/home-hero/"))
      .map((link) => decodeURIComponent(link.getAttribute("imagesrcset") ?? link.getAttribute("href") ?? ""))
  );
  expect(heroPreloads).toHaveLength(0);
  await expect(controls(page).hero.locator("img")).toHaveAttribute("loading", "lazy");
  await controls(page).tabs.getByRole("tab", { name: "پرواز", exact: true }).click();
  await expectFrame(page, "flight");
  expect([...requested].sort()).toEqual(["flight", "tour-international"]);
  const duration = await controls(page).hero.locator('[data-layer="current"]').evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).transitionDuration)
  );
  expect(duration).toBeGreaterThanOrEqual(0.25);
  expect(duration).toBeLessThanOrEqual(0.4);
});

test("slow and out-of-order image responses never replace the latest service choice", async ({ page }) => {
  const flight = deferred();
  const train = deferred();
  const seen = new Set<string>();
  await page.route("**/images/home-hero/hero-*.webp", async (route) => {
    const key = requestKey(route.request().url());
    const gate = key === "flight" ? flight : key === "train" ? train : null;
    if (!gate) return route.continue();
    seen.add(key!);
    await gate.promise;
    await route.fulfill({ path: resolve(`public/images/home-hero/hero-${key}.webp`), contentType: "image/webp" });
  });
  await page.goto("/home");
  await expectFrame(page, "tour-international");
  const { hero, tabs } = controls(page);
  const bounds = await hero.boundingBox();
  try {
    await tabs.getByRole("tab", { name: "پرواز", exact: true }).click();
    await expect.poll(() => seen.has("flight")).toBe(true);
    await expect(hero).toHaveAttribute("data-hero-loading", "true");
    await expect(hero).toHaveAttribute("data-visible-hero", "tour-international");
    await expect(hero.locator('[data-hero-image="tour-international"]')).toHaveCSS("opacity", "1");
    await tabs.getByRole("tab", { name: "قطار", exact: true }).click();
    await expect.poll(() => seen.has("train")).toBe(true);
    await tabs.getByRole("tab", { name: "اتوبوس", exact: true }).click();
    await expectFrame(page, "bus");
    train.release();
    flight.release();
    await page.unrouteAll({ behavior: "wait" });
    await expectFrame(page, "bus");
    expect(await hero.boundingBox()).toEqual(bounds);
    await expect(tabs.getByRole("tab", { selected: true })).toHaveText("اتوبوس");
    await expect(page).toHaveURL(/\/home$/);
  } finally {
    train.release();
    flight.release();
  }
});

test("failed images keep the last usable image and allow a later successful selection", async ({ page }) => {
  await page.route("**/images/home-hero/hero-*.webp", async (route) => requestKey(route.request().url()) === "flight"
    ? route.abort("failed") : route.continue());
  await page.goto("/home");
  await expectFrame(page, "tour-international");
  const { hero, tabs } = controls(page);
  await tabs.getByRole("tab", { name: "پرواز", exact: true }).click();
  await expect(hero).toHaveAttribute("data-selected-hero", "flight");
  await expect(hero).toHaveAttribute("data-hero-error", "true");
  await expect(hero).toHaveAttribute("data-hero-loading", "false");
  await expect(hero).toHaveAttribute("data-visible-hero", "tour-international");
  await expect(hero.locator('[data-hero-image="tour-international"]')).toHaveCSS("opacity", "1");
  await expect(hero.locator('[data-hero-image="flight"]')).toBeHidden();
  await tabs.getByRole("tab", { name: "هتل", exact: true }).click();
  await expectFrame(page, "hotel");
  await page.unrouteAll({ behavior: "wait" });
  await tabs.getByRole("tab", { name: "پرواز", exact: true }).click();
  await expectFrame(page, "flight");
});

test("reselecting the previous image during a fade settles on the latest choice", async ({ page }) => {
  await page.goto("/home");
  await expectFrame(page, "tour-international");
  const reversedFrom = await page.evaluate(() => new Promise<string>((resolve, reject) => {
    const hero = document.querySelector<HTMLElement>("[data-home-hero]")!;
    const tour = document.querySelector<HTMLButtonElement>('[role="tab"][data-service="tour"]')!;
    const flight = document.querySelector<HTMLButtonElement>('[role="tab"][data-service="flight"]')!;
    const timer = window.setTimeout(() => { observer.disconnect(); reject(new Error("Flight never entered a fade")); }, 10_000);
    const observer = new MutationObserver(() => {
      if (hero.dataset.visibleHero !== "flight") return;
      const previous = hero.querySelector<HTMLElement>('[data-layer="previous"]');
      if (!previous) return;
      const previousKey = previous.dataset.heroImage!;
      observer.disconnect();
      window.clearTimeout(timer);
      tour.click();
      resolve(previousKey);
    });
    observer.observe(hero, { attributes: true, childList: true, subtree: true });
    flight.click();
  }));
  expect(reversedFrom).toBe("tour-international");
  await expectFrame(page, "tour-international");
  await expect(controls(page).tabs.getByRole("tab", { selected: true })).toHaveText("تور");
  await expect(page).toHaveURL(/\/home$/);
});

test("a cached image still crossfades through intermediate opacity over an opaque previous image", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/home");
  await expectFrame(page, "tour-international");
  const { tabs } = controls(page);
  await tabs.getByRole("tab", { name: "پرواز", exact: true }).click();
  await expectFrame(page, "flight");
  await tabs.getByRole("tab", { name: "تور", exact: true }).click();
  await expectFrame(page, "tour-international");

  const samples = await page.evaluate(() => new Promise<{ current: number; previous: number }[]>((resolve, reject) => {
    const hero = document.querySelector<HTMLElement>("[data-home-hero]")!;
    const samples: { current: number; previous: number }[] = [];
    const timeout = window.setTimeout(() => reject(new Error("Cached flight did not finish loading/fading")), 10_000);
    const sample = () => {
      const current = hero.querySelector<HTMLElement>('[data-layer="current"][data-hero-image="flight"]');
      const previous = hero.querySelector<HTMLElement>('[data-layer="previous"]');
      if (current) {
        const opacity = Number.parseFloat(getComputedStyle(current).opacity);
        if (previous) samples.push({ current: opacity, previous: Number.parseFloat(getComputedStyle(previous).opacity) });
        else if (opacity === 1) {
          window.clearTimeout(timeout);
          resolve(samples);
          return;
        }
      }
      window.requestAnimationFrame(sample);
    };
    window.requestAnimationFrame(sample);
    document.querySelector<HTMLButtonElement>('[role="tab"][data-service="flight"]')!.click();
  }));
  expect(samples.some(({ current }) => current > 0 && current < 1)).toBe(true);
  expect(samples.every(({ previous }) => previous === 1)).toBe(true);
  await expectFrame(page, "flight");
});

test("an initial image failure leaves a stable decorative fallback with working controls", async ({ page }) => {
  await page.route("**/images/home-hero/hero-*.webp", async (route) => requestKey(route.request().url()) === "tour-international"
    ? route.abort("failed") : route.continue());
  await page.goto("/home");
  const { hero, tabs } = controls(page);
  await expect(hero).toHaveAttribute("data-hero-error", "true");
  await expect(hero.locator("img")).toBeHidden();
  expect((await hero.boundingBox())!.height).toBeCloseTo(expectedHeroHeight(page), 1);
  expect(await hero.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
  await tabs.getByRole("tab", { name: "هتل", exact: true }).click();
  await expectFrame(page, "hotel");
});

test("keyboard selection updates Hero without moving focus, including reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/home");
  const { hero, search, tabs, domestic } = controls(page);
  await tabs.getByRole("tab", { name: "تور", exact: true }).focus();
  for (const [key, label, image] of [
    ["ArrowLeft", "قطار", "train"], ["Home", "پرواز", "flight"],
    ["End", "پیشنهاد هوشمند", "smart"], ["ArrowRight", "ویزا", "visa"],
    ["ArrowLeft", "پیشنهاد هوشمند", "smart"]
  ] as const) {
    await tabs.getByRole("tab", { selected: true }).press(key);
    await expectFrame(page, image);
    const active = tabs.getByRole("tab", { name: label, exact: true });
    await expect(active).toBeFocused();
    await expect(active).toHaveAttribute("aria-selected", "true");
    await expect(tabs.locator('[tabindex="0"]')).toHaveCount(1);
    const duration = await hero.locator('[data-layer="current"]').evaluate((element) => getComputedStyle(element).transitionDuration);
    expect(duration.split(",").every((value) => Number.parseFloat(value) <= 0.001)).toBe(true);
  }
  await domestic.focus();
  await domestic.press("Enter");
  await expect(domestic).toBeFocused();
  await expectFrame(page, "smart");
  await expect(search.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", (await tabs.getByRole("tab", { selected: true }).getAttribute("id"))!);
  const results = await new AxeBuilder({ page }).include("section[aria-label='جست‌وجوی سفر']")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);
});

// Recognizable subjects in the refreshed 2172 x 724 panoramas. For the long train,
// keep the locomotive in view; the trailing carriages may continue outside a phone.
const focalBounds: Partial<Record<HeroKey, [number, number, number, number]>> = {
  flight: [0.44, 0.60, 0.16, 0.33], hotel: [0.73, 0.98, 0.48, 0.90],
  train: [0.68, 0.88, 0.42, 0.63], bus: [0.53, 0.795, 0.32, 0.75],
  visa: [0.59, 0.77, 0.30, 0.86], smart: [0.66, 0.84, 0.41, 0.83]
};
const phoneFocalBounds: typeof focalBounds = {
  flight: [0.32, 0.68, 0.16, 0.33], hotel: [0.39, 0.95, 0.48, 0.90],
  train: [0.45, 0.91, 0.42, 0.63], bus: [0.21, 0.80, 0.32, 0.75],
  visa: [0.30, 0.70, 0.30, 0.86], smart: [0.34, 0.75, 0.41, 0.83]
};

for (const width of [1440, 1024, 768, 390, 360]) {
  test(`Hero subjects remain in frame and search overlap is stable at ${width}px`, async ({ page }, testInfo) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/home");
    await page.evaluate(() => document.fonts.ready);
    const { hero, search, tabs, domestic } = controls(page);
    await expectFrame(page, "tour-international");
    const originalHeroBounds = (await hero.boundingBox())!;
    const originalSearchTop = (await search.boundingBox())!.y;
    expect(originalHeroBounds.height).toBeCloseTo(expectedHeroHeight(page), 1);

    for (const [product, label] of services) {
      await tabs.getByRole("tab", { name: label, exact: true }).click();
      const key = product === "tour" ? "tour-international" : product;
      await expectFrame(page, key);
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      expect((await hero.boundingBox())!.height).toBe(originalHeroBounds.height);
      expect((await search.boundingBox())!.y).toBe(originalSearchTop);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const subject = (width <= 760 ? phoneFocalBounds : focalBounds)[key];
      if (subject) {
        const crop = await hero.locator('[data-layer="current"]').evaluate((element, subject) => {
          const image = element as HTMLImageElement;
          const bounds = image.getBoundingClientRect();
          const style = getComputedStyle(image);
          const scale = Math.max(bounds.width / image.naturalWidth, bounds.height / image.naturalHeight);
          const renderedWidth = image.naturalWidth * scale;
          const renderedHeight = image.naturalHeight * scale;
          const [positionX, positionY] = style.objectPosition.split(" ").map((value) => Number.parseFloat(value) / 100);
          const offsetX = (bounds.width - renderedWidth) * positionX;
          const offsetY = (bounds.height - renderedHeight) * positionY;
          return {
            left: subject[0] * renderedWidth + offsetX, right: subject[1] * renderedWidth + offsetX,
            top: subject[2] * renderedHeight + offsetY, bottom: subject[3] * renderedHeight + offsetY,
            width: bounds.width, height: bounds.height, fit: style.objectFit, filter: style.filter
          };
        }, subject);
        expect(crop.fit).toBe("cover");
        expect(crop.filter).toBe("none");
        expect(crop.left).toBeGreaterThanOrEqual(-1);
        expect(crop.right).toBeLessThanOrEqual(crop.width + 1);
        expect(crop.top).toBeGreaterThanOrEqual(-1);
        expect(crop.bottom).toBeLessThanOrEqual(crop.height + 1);
      }
      await page.screenshot({ path: testInfo.outputPath(`hero-${key}-${width}.png`) });
    }
    await tabs.getByRole("tab", { name: "تور", exact: true }).click();
    await domestic.click();
    await expectFrame(page, "tour-domestic");
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({ path: testInfo.outputPath(`hero-tour-domestic-${width}.png`) });
  });
}

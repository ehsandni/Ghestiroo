import { observeHomeSearch, homeSearchQuery } from "../home-inline-search";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { FlightSearchPage } from "./search.page";

test.beforeEach(({ page }) => observeHomeSearch(page));

function controls(page: Page) {
  const search = page.getByRole("region", { name: "جست‌وجوی سفر", exact: true });
  const scopes = search.getByRole("group", { name: "محدودهٔ سفر", exact: true });
  return {
    search,
    tabs: search.getByRole("tablist", { name: "نوع خدمت سفر", exact: true }),
    domestic: scopes.getByRole("button", { name: "داخلی", exact: true }),
    international: scopes.getByRole("button", { name: "خارجی", exact: true }),
    picker: search.getByRole("button", { name: /^تعداد مسافران(?::|$)/ }),
    submit: search.getByRole("button", { name: /^(مشاهده پروازها|جست‌وجوی پرواز)$/ }),
    flight: new FlightSearchPage(page)
  };
}

async function openFlights(page: Page) {
  await page.goto("/home");
  const c = controls(page);
  await expect(c.tabs.getByRole("tab", { selected: true })).toHaveText("تور");
  await c.tabs.getByRole("tab", { name: "پرواز", exact: true }).click();
  await expect(c.search.getByRole("form",{name:"جست‌وجوی پرواز خارجی",exact:true})).toBeVisible();
  return c;
}

async function expectDate(flight: FlightSearchPage, label: string, value: string) {
  await flight.open(label);
  await expect(flight.directDate).toHaveValue(value);
  await flight.close();
}

test("home uses the same published flight city dialogs without replacing the existing tabs", async ({ page }) => {
  const c = await openFlights(page);
  await expect(c.international).toHaveAttribute("aria-pressed", "true");
  await expect(c.tabs.getByRole("tab")).toHaveText(["پرواز", "تور", "قطار", "اتوبوس", "هتل", "ویزا", "پیشنهاد هوشمند"]);
  await expect(c.search.getByRole("form", { name: "جست‌وجوی پرواز خارجی" })).toBeVisible();
  await c.flight.open("مقصد");
  await expect(c.flight.city("استانبول")).toBeVisible();
  await expect(c.flight.city("دبی")).toBeVisible();
  await expect(c.flight.city("شیراز")).toHaveCount(0);
  await c.flight.close();
  await expect(c.flight.field("تاریخ برگشت")).toBeVisible();
  await c.domestic.click();
  await expect(c.tabs.getByRole("tab")).toHaveText(["پرواز", "تور", "قطار", "اتوبوس", "هتل", "ویزا", "پیشنهاد هوشمند"]);
  await expect(c.search.getByRole("form", { name: "جست‌وجوی پرواز داخلی" })).toBeVisible();
  await c.flight.open("مقصد");
  for (const city of ["شیراز", "کیش", "مشهد"]) await expect(c.flight.city(city)).toBeVisible();
  await expect(c.flight.city("استانبول")).toHaveCount(0);
  await c.flight.cityQuery.fill("SYZ");
  await c.flight.cityQuery.press("Enter");
  await expect(c.flight.dialog).toBeVisible();
  await expect(c.flight.city("شیراز")).toBeVisible();
  await c.flight.close();
  await expect(page.locator("[data-home-hero]")).toHaveAttribute("data-selected-hero", "flight");
  await expect(page).toHaveURL(/\/home$/);
});

test("domestic round trip survives scope and service changes and reaches real flight results", async ({ page }) => {
  const c = await openFlights(page);
  await c.domestic.click();
  await c.flight.selectCity("مبدأ", "تهران");
  await c.flight.selectCity("مقصد", "شیراز");
  await c.flight.tripType.click();
  await c.flight.setDate("تاریخ رفت", "2030-01-10");
  await c.flight.setDate("تاریخ برگشت", "2030-01-15");
  await c.international.click();
  await expect(c.flight.field("مبدأ")).toHaveAccessibleName("مبدأ: انتخاب");
  await expect(c.flight.field("تاریخ برگشت")).toBeVisible();
  await c.flight.selectCity("مقصد", "استانبول");
  await c.domestic.click();
  await c.tabs.getByRole("tab", { name: "تور", exact: true }).click();
  await expect(c.search.locator('[data-service-search="tour"]')).toBeVisible();
  await c.tabs.getByRole("tab", { name: "پرواز", exact: true }).click();
  await expect(c.flight.field("مبدأ")).toHaveAccessibleName("مبدأ: تهران");
  await expect(c.flight.field("مقصد")).toHaveAccessibleName("مقصد: شیراز");
  await expectDate(c.flight, "تاریخ رفت", "2030-01-10");
  await expectDate(c.flight, "تاریخ برگشت", "2030-01-15");
  await expect(page).toHaveURL(/\/home$/);
  await c.submit.click();
  await homeSearchQuery(page);
  expect(Object.fromEntries((await homeSearchQuery(page)))).toMatchObject({
    scope: "domestic", origin: "تهران", destination: "شیراز", departure: "2030-01-10",
    return_date: "2030-01-15", trip_type: "round-trip", adults: "1", children: "0", infants: "0", months: "6"
  });
  await expectDate(c.flight, "تاریخ برگشت", "2030-01-15");
  await expect(c.flight.cards).toHaveCount(1);
  await expect(c.flight.cards).toContainText("شیراز");
});

test("international handoff includes passengers and omits a cleared return date", async ({ page }) => {
  const c = await openFlights(page);
  await c.flight.selectCity("مبدأ", "تهران");
  await c.flight.selectCity("مقصد", "استانبول");
  await c.flight.setDate("تاریخ رفت", "2030-01-10");
  await c.flight.tripType.click();
  await c.flight.setDate("تاریخ برگشت", "2030-01-15");
  await c.search.getByRole("button", { name: "یک‌طرفه", exact: true }).click();
  await c.picker.click();
  const popup = page.getByRole("dialog", { name: /^(هم‌سفرهای شما|انتخاب مسافران)$/ });
  for (const group of ["بزرگسال", "کودک", "نوزاد"]) await popup.getByRole("button", { name: `افزایش تعداد ${group}` }).click();
  await popup.getByRole("button", { name: /^تأیید (مسافران|تعداد مسافر)$/ }).click();
  await c.tabs.getByRole("tab", { name: "هتل", exact: true }).click();
  await c.tabs.getByRole("tab", { name: "پرواز", exact: true }).click();
  await expect(c.picker).toHaveAccessibleName(/۲ بزرگسال.*۱ کودک.*۱ نوزاد/);
  await c.submit.click();
  await homeSearchQuery(page);
  const query = (await homeSearchQuery(page));
  expect(Object.fromEntries(query)).toMatchObject({
    scope: "international", origin: "تهران", destination: "استانبول", departure: "2030-01-10",
    trip_type: "one-way", adults: "2", children: "1", infants: "1", travelers: "4", months: "6"
  });
  expect(query.has("return_date")).toBe(false);
  await expect(page.getByRole("button", { name: /^تعداد مسافران(?::|$)/ })).toHaveAccessibleName(/۲ بزرگسال.*۱ کودک.*۱ نوزاد/);
  await expect(c.flight.cards).toHaveCount(2);
});

test("swap and calendar updates preserve route and date constraints", async ({ page }) => {
  const c = await openFlights(page);
  await c.flight.selectCity("مبدأ", "تهران");
  await c.flight.selectCity("مقصد", "استانبول");
  await c.search.getByRole("button", { name: "جابه‌جایی مبدأ و مقصد" }).click();
  await expect(c.flight.field("مبدأ")).toHaveAccessibleName("مبدأ: استانبول");
  await expect(c.flight.field("مقصد")).toHaveAccessibleName("مقصد: تهران");
  await c.flight.selectCity("مبدأ", "تهران");
  await expect(c.flight.field("مقصد")).toHaveAccessibleName("مقصد: انتخاب");
  await c.flight.tripType.click();
  await c.flight.setDate("تاریخ رفت", "2030-01-10");
  await c.flight.setDate("تاریخ برگشت", "2030-01-15");
  await c.flight.setDate("تاریخ رفت", "2030-01-16");
  await c.flight.open("تاریخ برگشت");
  await expect(c.flight.directDate).toHaveValue("");
  await expect(c.flight.directDate).toHaveAttribute("min", "2030-01-16");
  await c.flight.close();
  await expect(page).toHaveURL(/\/home$/);
});

for (const width of [1440, 1024, 390, 360]) {
  test(`shared flight form fits at ${width}px and has accessible keyboard dialogs`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    const c = await openFlights(page);
    await c.domestic.focus();
    await c.domestic.press("Space");
    await expect(c.domestic).toBeFocused();
    await c.flight.tripType.focus();
    await c.flight.tripType.press("Space");
    await expect(c.flight.tripType).toHaveAttribute("aria-pressed", "true");
    await expect(c.flight.field("تاریخ برگشت")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const form = c.search.getByRole("form");
    const bounds = (await form.boundingBox())!;
    for (const control of await form.locator("input:visible, select:visible, button:visible").all()) {
      const box = (await control.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(bounds.x - 1);
      expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
    }
    await c.search.screenshot({ path: testInfo.outputPath(`home-flight-${width}.png`), style: "body > header, .skip-link { visibility: hidden !important; }" });
    await c.picker.focus();
    await c.picker.press("Enter");
    const popup = page.getByRole("dialog", { name: /^(هم‌سفرهای شما|انتخاب مسافران)$/ });
    expect(await c.flight.focusIsInside()).toBe(true);
    expect(await c.flight.fitsViewport()).toBe(true);
    const axe = await new AxeBuilder({ page }).include('dialog[open], [role="dialog"]')
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(axe.violations).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(c.picker).toBeFocused();
    await expect(popup).toBeHidden();
  });
}

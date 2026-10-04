import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const domesticServices = ["پرواز", "تور", "قطار", "اتوبوس", "هتل", "پیشنهاد هوشمند"];
const internationalServices = ["پرواز", "تور", "قطار", "اتوبوس", "هتل", "ویزا", "پیشنهاد هوشمند"];

function searchControls(page: Page) {
  const search = page.getByRole("region", { name: "جست‌وجوی سفر", exact: true });
  const scope = search.getByRole("group", { name: "محدودهٔ سفر", exact: true });
  return {
    search,
    domestic: scope.getByRole("button", { name: "داخلی", exact: true }),
    international: scope.getByRole("button", { name: "خارجی", exact: true }),
    tabs: search.getByRole("tablist", { name: "نوع خدمت سفر", exact: true }),
    destination: search.getByRole("textbox", { name: "مقصد", exact: true })
  };
}

test("home search changes available services and remembers each scope's destination", async ({ page }) => {
  await page.goto("/home");
  const { search, domestic, international, tabs, destination } = searchControls(page);

  await expect(international).toHaveAttribute("aria-pressed", "true");
  await expect(domestic).toHaveAttribute("aria-pressed", "false");
  await expect(tabs.getByRole("tab")).toHaveText(internationalServices);
  await expect(destination).toHaveValue("ترکیه");
  await destination.fill("استانبول");
  await tabs.getByRole("tab", { name: "ویزا", exact: true }).click();
  const budget = search.getByRole("combobox", { name: "بودجه یا نوع درخواست", exact: true });
  await expect(budget).toHaveValue("ویزای توریستی");

  await domestic.click();
  await expect(domestic).toHaveAttribute("aria-pressed", "true");
  await expect(international).toHaveAttribute("aria-pressed", "false");
  await expect(tabs.getByRole("tab")).toHaveText(domesticServices);
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText("تور");
  await expect(budget).toHaveValue("تا ۱۰ میلیون تومان");
  await expect(destination).toHaveValue("مشهد");
  await destination.fill("شیراز");
  await tabs.getByRole("tab", { name: "هتل", exact: true }).click();

  await international.click();
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText("هتل");
  await expect(destination).toHaveValue("استانبول");
  await expect(tabs.getByRole("tab")).toHaveText(internationalServices);
  await domestic.click();
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText("هتل");
  await expect(destination).toHaveValue("شیراز");
  await expect(page).toHaveURL(/\/home$/);
});

test("domestic hotel search retains scope and trip choices in the existing hotel route", async ({ page }) => {
  await page.goto("/home");
  const { search, domestic, tabs, destination } = searchControls(page);
  await domestic.click();
  await tabs.getByRole("tab", { name: "هتل", exact: true }).click();
  await destination.fill("کیش");
  await search.getByRole("combobox", { name: "تاریخ سفر", exact: true }).selectOption("آبان ۱۴۰۵");
  await search.getByRole("combobox", { name: "تعداد مسافران", exact: true }).selectOption("خانوادگی");
  await search.getByRole("combobox", { name: "بودجه یا نوع درخواست", exact: true }).selectOption("تا ۱۵ میلیون تومان");
  await search.getByRole("button", { name: /جست‌وجوی سفر/ }).click();

  await expect(page).toHaveURL(/\/hotels\?/);
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({
    scope: "domestic",
    product: "hotel",
    destination: "کیش",
    date: "آبان ۱۴۰۵",
    travellers: "خانوادگی",
    monthlyBudget: "تا ۱۵ میلیون تومان"
  });
});

for (const [product, label] of [["train", "قطار"], ["bus", "اتوبوس"]] as const) {
  for (const targetScope of ["domestic", "international"] as const) {
    test(`${targetScope} ${product} inquiry preserves its selection across scopes and sends trip details`, async ({ page }) => {
      await page.goto("/home");
      const { search, domestic, international, tabs, destination } = searchControls(page);
      await domestic.click();
      await tabs.getByRole("tab", { name: label, exact: true }).click();
      await destination.fill("تبریز");
      await international.click();
      await expect(tabs.getByRole("tab", { selected: true })).toHaveText(label);
      await expect(tabs.getByRole("tab", { name: label, exact: true })).toBeVisible();
      await destination.fill("استانبول");
      await domestic.click();
      await expect(tabs.getByRole("tab", { selected: true })).toHaveText(label);
      await expect(destination).toHaveValue("تبریز");
      if (targetScope === "international") await international.click();
      await search.getByRole("combobox", { name: "تاریخ سفر", exact: true }).selectOption("تاریخ منعطف");
      await search.getByRole("combobox", { name: "تعداد مسافران", exact: true }).selectOption("۲ بزرگسال، ۱ کودک");
      await search.getByRole("combobox", { name: "بودجه یا نوع درخواست", exact: true }).selectOption("تا ۵ میلیون تومان");
      await expect(search.locator("p")).toContainText(/تماس/);
      await search.getByRole("button", { name: `استعلام ${label}`, exact: true }).click();

      await expect(page).toHaveURL(/\/contact\?/);
      expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({
        scope: targetScope,
        product,
        destination: targetScope === "domestic" ? "تبریز" : "استانبول",
        date: "تاریخ منعطف",
        travellers: "۲ بزرگسال، ۱ کودک",
        monthlyBudget: "تا ۵ میلیون تومان"
      });
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(/هر سفر،\s*با یک گفت‌وگو\s*شروع می‌شود\./);
    });
  }
}

for (const width of [1440, 360]) {
  test(`home search scope and all domestic services are keyboard accessible at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/home");
    const { search, domestic, international, tabs } = searchControls(page);
    await domestic.focus();
    await domestic.press("Space");
    await expect(domestic).toBeFocused();
    await expect(domestic).toHaveAttribute("aria-pressed", "true");
    await expect(tabs.getByRole("tab")).toHaveText(domesticServices);
    await tabs.scrollIntoViewIfNeeded();
    for (const tab of await tabs.getByRole("tab").all()) {
      await expect(tab).toBeVisible();
      await expect(tab).toBeInViewport();
      await expect(tab).toBeEnabled();
      await tab.focus();
      await tab.press("Enter");
      await expect(tab).toBeFocused();
      await expect(tab).toHaveAttribute("aria-selected", "true");
      await expect(tabs.getByRole("tab", { selected: true })).toHaveCount(1);
    }
    for (const [key, expectedLabel] of [
      ["Home", "پرواز"],
      ["ArrowLeft", "تور"],
      ["ArrowRight", "پرواز"],
      ["ArrowRight", "پیشنهاد هوشمند"],
      ["ArrowLeft", "پرواز"],
      ["End", "پیشنهاد هوشمند"]
    ] as const) {
      await tabs.getByRole("tab", { selected: true }).press(key);
      const activeTab = tabs.getByRole("tab", { name: expectedLabel, exact: true });
      await expect(activeTab).toBeFocused();
      await expect(activeTab).toHaveAttribute("aria-selected", "true");
      await expect(activeTab).toHaveAttribute("tabindex", "0");
      await expect(tabs.locator('[role="tab"][tabindex="0"]')).toHaveCount(1);
      expect(await tabs.getByRole("tab", { selected: false }).evaluateAll((elements) =>
        elements.every((element) => element.getAttribute("tabindex") === "-1")
      )).toBe(true);
    }
    expect(await tabs.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const accessibility = await new AxeBuilder({ page })
      .include("section[aria-label='جست‌وجوی سفر']")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(accessibility.violations).toEqual([]);
    await search.screenshot({
      path: testInfo.outputPath(`domestic-search-${width}.png`),
      style: "body > header, .skip-link { visibility: hidden !important; }"
    });

    await international.focus();
    await international.press("Enter");
    await expect(international).toBeFocused();
    await expect(international).toHaveAttribute("aria-pressed", "true");
    await expect(tabs.getByRole("tab")).toHaveText(internationalServices);
  });
}

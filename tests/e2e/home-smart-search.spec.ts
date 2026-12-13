import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

function smartSearch(page: Page) {
  const search = page.getByRole("region", { name: "جست‌وجوی سفر", exact: true });
  const scope = search.getByRole("group", { name: "محدودهٔ سفر", exact: true });
  const results = search.getByRole("region", { name: "پیشنهادهای سفر شما", exact: true });
  return {
    search,
    scope,
    tabs: search.getByRole("tablist", { name: "نوع خدمت سفر", exact: true }),
    domestic: scope.getByRole("button", { name: "داخلی", exact: true }),
    international: scope.getByRole("button", { name: "خارجی", exact: true }),
    prompt: search.getByRole("textbox", { name: "سفر دلخواهت را توصیف کن", exact: true }),
    submit: search.getByRole("button", { name: "پیشنهاد سفر من", exact: true }),
    results,
    cards: results.getByRole("article")
  };
}

test("smart search ranks a matching international tour and opens its real details", async ({ page }) => {
  await page.goto("/home");
  const { search, tabs, prompt, submit, results, cards } = smartSearch(page);
  await tabs.getByRole("tab", { name: /^(پیشنهاد هوشمند|هوشمند)$/ }).click();
  await expect(search.getByRole("textbox", { name: "مقصد", exact: true })).toHaveCount(0);
  await prompt.fill("برای شهرگردی و خرید در استانبول یک سفر می‌خواهم");
  await submit.click();

  await expect(results).toBeVisible();
  await expect(cards.first().getByRole("heading", { level: 3 })).toHaveText("استانبول؛ شهر و خرید");
  const reasons = cards.first().getByRole("list").first();
  await expect(reasons.getByRole("listitem")).toContainText([
    "مقصد این تور با درخواست استانبول هماهنگ است.",
    "حال‌وهوای تور با گشت شهری هماهنگ است.",
    "حال‌وهوای تور با خرید هماهنگ است."
  ]);
  const detail = cards.first().getByRole("link", { name: "جزئیات تور", exact: true });
  await expect(detail).toHaveAttribute("href", "/tours/istanbul-city-shopping");
  await expect(results.getByRole("link", { name: "جزئیات تور", exact: true })).not.toHaveCount(0);
  for (const link of await results.getByRole("link", { name: "جزئیات تور", exact: true }).all()) {
    expect(await link.getAttribute("href")).toMatch(/^\/tours\/(istanbul-city-shopping|antalya-beach-stay)$/);
  }
  await expect(page).toHaveURL(/\/home$/);
  await detail.click();
  await expect(page).toHaveURL(/\/tours\/istanbul-city-shopping$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("استانبول؛ شهر و خرید");
});

test("smart search resets its draft and ranks international beach requests from the catalogue", async ({ page }) => {
  await page.goto("/home");
  const { tabs, domestic, international, prompt, submit, results, cards } = smartSearch(page);
  await tabs.getByRole("tab", { name: /^(پیشنهاد هوشمند|هوشمند)$/ }).click();
  await prompt.fill("خرید در استانبول");
  await submit.click();
  await expect(results).toBeVisible();

  await tabs.getByRole("tab",{name:"تور",exact:true}).click();
  await domestic.click();
  await tabs.getByRole("tab",{name:/^(پیشنهاد هوشمند|هوشمند)$/}).click();
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText(/^(پیشنهاد هوشمند|هوشمند)$/);
  await expect(results).toHaveCount(0);
  await expect(prompt).toHaveValue("");
  await prompt.fill("یک سفر آرام کنار ساحل و دریا می‌خواهم");
  await submit.click();
  await expect(cards).toHaveCount(2);
  await expect(cards.first().getByRole("heading", { level: 3 })).toHaveText("آنتالیا؛ ساحل و اقامت");
  await expect(cards.first().getByRole("list").first()).toContainText("حال‌وهوای تور با ساحل و دریا هماهنگ است.");
  await expect(cards.first().getByRole("link", { name: "جزئیات تور", exact: true })).toHaveAttribute("href", "/tours/antalya-beach-stay");
  await expect(page).toHaveURL(/\/home$/);

  await tabs.getByRole("tab",{name:"تور",exact:true}).click();
  await international.click();
  await tabs.getByRole("tab",{name:/^(پیشنهاد هوشمند|هوشمند)$/}).click();
  await expect(results).toHaveCount(0);
  await expect(prompt).toHaveValue("");
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText(/^(پیشنهاد هوشمند|هوشمند)$/);
});

test("smart search rejects empty requests and allows a sample prompt to start a search", async ({ page }) => {
  await page.goto("/home");
  const { search, tabs, prompt, submit, results } = smartSearch(page);
  await tabs.getByRole("tab", { name: /^(پیشنهاد هوشمند|هوشمند)$/ }).click();
  await expect(prompt).toHaveAttribute("required", "");
  await submit.click();
  await expect(prompt).toBeFocused();
  expect(await prompt.evaluate((element) => (element as HTMLTextAreaElement).validity.valueMissing)).toBe(true);
  await expect(results).toHaveCount(0);

  await prompt.fill("   ");
  await submit.click();
  await expect(search.getByRole("alert")).toContainText("کمی از سفر دلخواهت بنویس");
  await expect(prompt).toHaveAttribute("aria-invalid", "true");
  await expect(results).toHaveCount(0);

  await search.getByRole("button", { name: "ساحل و آرامش", exact: true }).click();
  await expect(prompt).not.toHaveValue("");
  await submit.click();
  await expect(results).toBeVisible();
  await expect(search.getByRole("alert")).toHaveCount(0);
});

for (const width of [1440, 390, 360]) {
  test(`centered smart search is keyboard accessible and fits at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/home");
    await page.evaluate(() => document.fonts.ready);
    const { search, scope, tabs, prompt, submit, results, cards } = smartSearch(page);
    const searchBounds = (await search.boundingBox())!;
    for (const controlGroup of [scope, tabs]) {
      const bounds = (await controlGroup.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(searchBounds.x);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(searchBounds.x + searchBounds.width);
    }

    await tabs.getByRole("tab", { name: "تور", exact: true }).focus();
    await tabs.getByRole("tab", { selected: true }).press("End");
    await expect(tabs.getByRole("tab", { name: /^(پیشنهاد هوشمند|هوشمند)$/ })).toBeFocused();
    await expect(tabs.getByRole("tab", { selected: true })).toHaveText(/^(پیشنهاد هوشمند|هوشمند)$/);
    await prompt.focus();
    await prompt.fill("سفر خارجی برای خرید و شهرگردی در استانبول");
    await submit.focus();
    await submit.press("Enter");
    await expect(results).toBeVisible();
    await expect(results.getByRole("heading", { name: "نزدیک‌ترین انتخاب‌ها به سفر تو", exact: true })).toBeFocused();
    await expect(cards.first().getByRole("heading", { level: 3 })).toHaveText("استانبول؛ شهر و خرید");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    const accessibility = await new AxeBuilder({ page })
      .include("section[aria-label='جست‌وجوی سفر']")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(accessibility.violations).toEqual([]);
    await search.screenshot({
      path: testInfo.outputPath(`smart-search-${width}.png`),
      style: "body > header, .skip-link { visibility: hidden !important; }"
    });
  });
}

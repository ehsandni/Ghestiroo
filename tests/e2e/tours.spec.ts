import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("tour scopes, currency-aware budgets, clear, and browser history", async ({ page }) => {
  await page.goto("/tours");
  const cards = page.locator("#tour-results article");
  await expect(cards).toHaveCount(3);
  await page.getByRole("navigation", { name: "نوع تور", exact: true }).getByRole("link", { name: "تور داخلی", exact: true }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first().getByText("۱۲ قسط ماهانه", { exact: true })).toBeVisible();
  await expect(cards.first()).toContainText("تومان");
  await page.goBack();
  await expect(cards).toHaveCount(3);
  await page.getByRole("navigation", { name: "نوع تور", exact: true }).getByRole("link", { name: "تور خارجی", exact: true }).click();
  await expect(cards).toHaveCount(2);
  await page.getByLabel("سقف قسط ماهانه", { exact: true }).fill("۶۰");
  await page.getByLabel("واحد پول بودجه و مرتب‌سازی").selectOption("USD");
  await page.getByRole("button", { name: "جست‌وجوی تور", exact: true }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("استانبول");
  await page.reload();
  await expect(cards).toHaveCount(1);
  await page.getByRole("link", { name: "پاک‌کردن فیلترها" }).click();
  await expect(cards).toHaveCount(2);
});

test("foreign currencies cannot be sorted as equivalent amounts", async ({ page }) => {
  await page.goto("/tours?type=international&sort=monthly");
  await expect(page.locator("#tour-results").getByRole("alert")).toContainText("واحد پول");
  await expect(page.locator("#tour-results article")).toHaveCount(0);
  await page.goto("/tours?destination=ناموجود");
  await expect(page.getByRole("heading", { name: "هنوز تور مطابق انتخابت پیدا نشد" })).toBeVisible();
});

test("professional tour search preserves travelers, payment limits and advanced choices", async ({ page }) => {
  await page.goto("/tours?type=international");
  await page.getByLabel("مقصد", { exact: true }).fill("استانبول");
  await page.getByLabel("تعداد مسافر", { exact: true }).selectOption("4");
  await page.getByLabel("سقف قسط ماهانه", { exact: true }).fill("۵۰");
  await page.getByLabel("واحد پول بودجه و مرتب‌سازی").selectOption("USD");
  await page.locator("summary").filter({ hasText: "فیلترهای بیشتر" }).click();
  await page.getByLabel(/سقف پیش‌پرداخت/).fill("۳۰۰");
  await page.getByLabel("فقط تورهای با قیمت مشخص").check();
  await page.getByRole("button", { name: "جست‌وجوی تور", exact: true }).click();
  await expect(page.locator("#tour-results article")).toHaveCount(1);
  await expect(page.getByLabel("تعداد مسافر", { exact: true })).toHaveValue("4");
  expect(new URL(page.url()).searchParams.get("downBudget")).toBe("۳۰۰");
  await page.getByRole("combobox", { name: "مرتب‌سازی", exact: true }).selectOption("shortest");
  await page.getByRole("button", { name: "اعمال", exact: true }).click();
  await expect(page.getByLabel("تعداد مسافر", { exact: true })).toHaveValue("4");
  await expect(page.getByLabel(/سقف پیش‌پرداخت/)).toHaveValue("300");
  await page.goBack();
  await expect(page.getByLabel("فقط تورهای با قیمت مشخص")).toBeChecked();
  await page.getByRole("link", { name: "پاک‌کردن فیلترها" }).click();
  await expect(page.locator("#tour-results article")).toHaveCount(2);
  await expect(page.getByLabel("تعداد مسافر", { exact: true })).toHaveValue("1");
});

test("departure range shows Persian dates, clears incompatible end dates and supports Escape", async ({ page }) => {
  await page.goto("/tours");
  const trigger = page.locator("summary").filter({ hasText: "زمان حرکت" });
  await trigger.focus(); await trigger.press("Enter");
  await page.getByLabel("تاریخ حرکت از", { exact: true }).fill("2030-04-01");
  await page.getByLabel("تاریخ حرکت تا", { exact: true }).fill("2030-04-15");
  await expect(trigger).not.toContainText("هر زمان");
  await page.getByLabel("تاریخ حرکت از", { exact: true }).fill("2030-05-01");
  await expect(page.getByLabel("تاریخ حرکت تا", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("تاریخ حرکت تا", { exact: true })).toHaveAttribute("min", "2030-05-01");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await page.getByRole("button", { name: "همه زمان‌ها", exact: true }).click();
  await page.getByRole("button", { name: "تأیید بازه", exact: true }).click();
  await expect(trigger).toBeFocused();
  await expect(trigger).toContainText("هر زمان");
});

test("search remains a usable GET form without JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto("/tours?type=domestic");
  await page.getByLabel("مقصد", { exact: true }).fill("کیش");
  await page.getByLabel("تعداد مسافر", { exact: true }).selectOption("3");
  await page.getByRole("button", { name: "جست‌وجوی تور", exact: true }).click();
  await expect(page.locator("#tour-results article")).toHaveCount(1);
  await expect(page.getByLabel("تعداد مسافر", { exact: true })).toHaveValue("3");
  await context.close();
});

for (const width of [1440, 1024, 768, 390, 360]) {
  test(`tours stay readable, accessible, and keyboard operable at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/tours");
    await expect(page.locator("#tour-results article")).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const opener = page.getByRole("button", { name: /^مشاهده تور / }).first();
    await opener.focus(); await opener.press("Enter");
    const dialog = page.getByRole("dialog", { name: "آنتالیا؛ ساحل و اقامت" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "بستن جزئیات تور" })).toBeFocused();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");
    if (width === 1440 || width === 360) expect((await new AxeBuilder({ page }).include("dialog").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible(); await expect(opener).toBeFocused();
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
    if (width === 1440 || width === 360) expect((await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
    if (width === 1440 || width === 360) {
      const dates = page.locator("summary").filter({ hasText: "زمان حرکت" });
      await dates.click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect((await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
      await dates.click();
      await page.locator("summary").filter({ hasText: "فیلترهای بیشتر" }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect((await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
      await page.locator("summary").filter({ hasText: "فیلترهای بیشتر" }).click();
    }
    await page.screenshot({ path: testInfo.outputPath(`tours-${width}.png`), fullPage: true });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath(`tours-search-${width}.png`) });
  });
}

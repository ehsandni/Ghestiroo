import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("tour scopes, currency-aware budgets, clear, and browser history", async ({ page }) => {
  await page.goto("/tours?results=1");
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
  await page.getByRole("button", { name: /^سقف قسط ماهانه:/ }).click();
  await page.getByRole("textbox", { name: "سقف قسط ماهانه", exact: true }).fill("۶۰");
  await page.getByRole("radio", { name: "دلار" }).check();
  await page.getByRole("button", { name: "تأیید بودجه" }).click();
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
  await page.getByRole("button", { name: /^مقصد:/ }).click();
  await page.getByLabel("جست‌وجوی مقصد").fill("استانبول");
  await page.getByRole("dialog").getByRole("button", { name: "استانبول", exact: true }).click();
  await page.getByRole("button", { name: /^تعداد مسافر:/ }).click();
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "افزایش تعداد مسافر" }).click();
  await page.getByRole("button", { name: "تأیید مسافران" }).click();
  await page.getByRole("button", { name: /^سقف قسط ماهانه:/ }).click();
  await page.getByRole("textbox", { name: "سقف قسط ماهانه", exact: true }).fill("۵۰");
  await page.getByRole("radio", { name: "دلار" }).check();
  await page.getByRole("button", { name: "تأیید بودجه" }).click();
  await page.locator("summary").filter({ hasText: "فیلترهای بیشتر" }).click();
  await page.getByRole("button", { name: /^سقف پیش‌پرداخت:/ }).click();
  await page.getByRole("textbox", { name: "سقف پیش‌پرداخت", exact: true }).fill("۳۰۰");
  await page.getByRole("button", { name: "تأیید بودجه" }).click();
  await page.getByLabel("فقط تورهای با قیمت مشخص").check();
  await page.getByRole("button", { name: "جست‌وجوی تور", exact: true }).click();
  await expect(page.locator("#tour-results article")).toHaveCount(1);
  await expect(page.getByRole("button", { name: /^تعداد مسافر:/ })).toContainText("۴ نفر");
  expect(new URL(page.url()).searchParams.get("downBudget")).toBe("300");
  await page.getByRole("combobox", { name: "مرتب‌سازی", exact: true }).selectOption("shortest");
  await page.getByRole("button", { name: "اعمال", exact: true }).click();
  await expect(page.getByRole("button", { name: /^تعداد مسافر:/ })).toContainText("۴ نفر");
  await expect(page.getByRole("button", { name: /^سقف پیش‌پرداخت:/ })).toContainText("۳۰۰ دلار");
  await page.goBack();
  await expect(page.getByLabel("فقط تورهای با قیمت مشخص")).toBeChecked();
  await page.getByRole("link", { name: "پاک‌کردن فیلترها" }).click();
  await expect(page.locator("#tour-results article")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /^تعداد مسافر:/ })).toContainText("۱ نفر");
});

test("departure range validates, commits, cancels and restores focus", async ({ page }) => {
  await page.goto("/tours?results=1");
  const trigger = page.getByRole("button", { name: /^زمان حرکت:/ });
  await trigger.focus(); await trigger.press("Enter");
  await page.getByLabel("تاریخ حرکت از", { exact: true }).fill("2030-04-01");
  await page.getByRole("button", { name: /^تا تاریخ/ }).click();
  await page.getByLabel("تاریخ حرکت تا", { exact: true }).fill("2030-04-15");
  await page.getByRole("button", { name: /^از تاریخ/ }).click();
  await page.getByLabel("تاریخ حرکت از", { exact: true }).fill("2030-05-01");
  await page.getByRole("button", { name: /^تا تاریخ/ }).click();
  await expect(page.getByLabel("تاریخ حرکت تا", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("تاریخ حرکت تا", { exact: true })).toHaveAttribute("min", "2030-05-01");
  await page.getByRole("button", { name: "تأیید بازه" }).click();
  await expect(trigger).toBeFocused();
  await expect(trigger).not.toContainText("هر زمان");
  await page.getByRole("button", { name: "جست‌وجوی تور", exact: true }).click();
  await expect(page).toHaveURL(/date=2030-05-01/);
  await page.reload();
  await expect(trigger).not.toContainText("هر زمان");
  await trigger.click();
  await page.getByRole("button", { name: "همه زمان‌ها" }).click();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(trigger).not.toContainText("هر زمان");
  await trigger.click();
  await expect(page.getByLabel("تاریخ حرکت از", { exact: true })).toHaveValue("2030-05-01");
  await page.getByRole("button", { name: "همه زمان‌ها" }).click();
  await page.getByRole("button", { name: "تأیید بازه" }).click();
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
    await page.goto("/tours?results=1");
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
      const dates = page.getByRole("button", { name: /^زمان حرکت:/ });
      await dates.click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect((await new AxeBuilder({ page }).include("dialog").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
      await page.keyboard.press("Escape");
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

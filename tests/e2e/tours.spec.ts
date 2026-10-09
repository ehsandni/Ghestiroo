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
    await page.screenshot({ path: testInfo.outputPath(`tours-${width}.png`), fullPage: true });
  });
}

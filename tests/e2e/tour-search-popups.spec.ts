import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("every tour selection opens a centered, keyboard-dismissible dialog", async ({ page }) => {
  await page.goto("/tours");
  await page.locator("summary").filter({ hasText: "فیلترهای بیشتر" }).click();
  for (const label of ["مقصد", "زمان حرکت", "تعداد مسافر", "مبدأ", "درجه هتل", "خدمات هتل", "مدت سفر", "شیوه سفر"]) {
    const trigger = page.getByRole("button", { name: new RegExp("^" + label + ":") });
    await trigger.focus(); await trigger.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");
    const box = await dialog.boundingBox();
    expect(Math.abs(box!.x + box!.width / 2 - page.viewportSize()!.width / 2)).toBeLessThan(2);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0); await expect(trigger).toBeFocused();
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
  }
});

test("destination supports free text, normalized Persian search and backdrop dismissal", async ({ page }) => {
  await page.goto("/tours?type=domestic");
  const trigger = page.getByRole("button", { name: /^مقصد(?::|$)/ });
  await trigger.click();
  const search = page.getByLabel("جست‌وجوی مقصد");
  await expect(search).toBeFocused();
  await search.fill("كيش");
  await expect(page.getByRole("dialog").getByRole("button", { name: "کیش", exact: true })).toBeVisible();
  await search.fill("سفر دلخواه");
  await search.press("Enter");
  await expect(trigger).toContainText("سفر دلخواه");
  await trigger.click();
  await page.mouse.click(4, 4);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.getByRole("button", { name: "جست‌وجوی تور", exact: true }).click();
  await expect(page).toHaveURL(/destination=/);
  expect(new URL(page.url()).searchParams.get("destination")).toBe("سفر دلخواه");
});

test("travelers enforce one to nine and cancel does not change committed count", async ({ page }) => {
  await page.goto("/tours");
  const trigger = page.getByRole("button", { name: /^تعداد مسافر(?::|$)/ });
  await trigger.click();
  await expect(page.getByRole("button", { name: "کاهش تعداد مسافر" })).toBeDisabled();
  for (let i = 0; i < 8; i++) await page.getByRole("button", { name: "افزایش تعداد مسافر" }).click();
  await expect(page.getByRole("button", { name: "افزایش تعداد مسافر" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(trigger).toContainText("۱ نفر");
  await trigger.click();
  await page.getByRole("button", { name: "افزایش تعداد مسافر" }).click();
  await page.getByRole("button", { name: "تأیید مسافران" }).click();
  await expect(trigger).toContainText("۲ نفر");
});

test("hotel grade choices commit, reset with scope and survive a search reload", async ({ page }) => {
  await page.goto("/tours?type=international");
  await page.locator("summary").filter({ hasText: "فیلترهای بیشتر" }).click();
  await page.getByRole("button", { name: /^درجه هتل:/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "۵ ستاره", exact: true }).click();
  await page.getByRole("button", { name: "جست‌وجوی تور", exact: true }).click();
  await expect(page.locator("#tour-results article")).toHaveCount(1);
  expect(new URL(page.url()).searchParams.get("stars")).toBe("5");
  await page.reload();
  await expect(page.getByRole("button", { name: /^درجه هتل:/ })).toContainText("۵ ستاره");
  await page.getByRole("navigation", { name: "نوع تور", exact: true }).getByRole("link", { name: "تور داخلی", exact: true }).click();
  await expect(page).toHaveURL(/type=domestic/);
  expect(new URL(page.url()).searchParams.has("stars")).toBe(false);
  await expect(page.locator("#tour-results article")).toHaveCount(1);
});

test("Persian calendar crosses year boundaries, supports keyboard and rejects past dates", async ({ page }) => {
  await page.goto("/tours");
  await page.getByRole("button", { name: /^زمان حرکت:/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("سال شمسی").fill("1409");
  await dialog.getByLabel("ماه", { exact: true }).selectOption("12");
  await dialog.getByRole("button", { name: "ماه بعد", exact: true }).click();
  await expect(dialog.getByLabel("سال شمسی")).toHaveValue("1410");
  await expect(dialog.getByLabel("ماه", { exact: true })).toHaveValue("1");
  await dialog.getByRole("button", { name: "ماه قبل", exact: true }).click();
  await expect(dialog.getByLabel("سال شمسی")).toHaveValue("1409");
  await dialog.getByLabel("تاریخ حرکت از", { exact: true }).fill("2030-04-01");
  const day = dialog.getByRole("button", { name: "۱۲ فروردین ۱۴۰۹", exact: true });
  await expect(day).toHaveAttribute("aria-pressed", "true");
  await day.focus(); await day.press("ArrowLeft");
  await expect(dialog.getByRole("button", { name: "۱۳ فروردین ۱۴۰۹", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog.getByLabel("تاریخ حرکت از", { exact: true })).toHaveValue("2030-04-02");
  await dialog.getByLabel("تاریخ حرکت از", { exact: true }).fill("2020-01-01");
  await dialog.getByRole("button", { name: "تأیید بازه" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
});

for (const width of [360, 1440]) {
  test(`search dialogs are accessible and fit the viewport at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/tours");
    for (const label of ["مقصد", "زمان حرکت", "تعداد مسافر"]) {
      await page.getByRole("button", { name: new RegExp("^" + label + ":") }).click();
      const dialog = page.getByRole("dialog");
      const bounds = await dialog.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(800);
      expect((await new AxeBuilder({ page }).include("dialog").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
      if (label === "زمان حرکت") await page.screenshot({ path: info.outputPath("calendar.png") });
      await page.keyboard.press("Escape");
    }
  });
}

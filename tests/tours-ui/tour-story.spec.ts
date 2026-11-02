import { expect, test } from "@playwright/test";

// The isolated development server compiles the detail and media routes on demand.
test.describe.configure({ timeout: 60_000 });

for (const width of [1440, 390]) {
  test(`tour introduction and services remain readable at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/tours/tour-10");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const heroImage = page.getByAltText("تصویر نمونهٔ مقصد", { exact: true }).first();
    await expect.poll(() => heroImage.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0), { timeout: 20_000 }).toBe(true);
    const services = page.getByRole("complementary", { name: "خدمات همراه سفر" });
    await expect(services.getByRole("listitem")).toHaveCount(3);
    const story = page.getByRole("region", { name: "درباره این تور", exact: true });
    await expect(story).toContainText("این محتوای آزمایشی");
    await expect(story.getByRole("heading", { name: "خدمات خارج از برنامه" })).toBeVisible();
    await expect(story.getByRole("listitem").filter({ hasText: "عوارض خروج از کشور" })).toBeVisible();
    await expect(story).toContainText("مسئولیت کنترل اعتبار گذرنامه بر عهده مسافر است.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`hero-${width}.png`) });
    await story.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`story-${width}.png`) });
    await page.getByRole("link", { name: "سفرت را انتخاب کن" }).click();
    await expect(page).toHaveURL(/#choose-tour$/);
  });
}

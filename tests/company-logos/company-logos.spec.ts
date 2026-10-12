import { expect, test } from "@playwright/test";

for (const [path, name, fileId] of [
  ["/flights", "هواپیمایی لوگو", "1".repeat(32)],
  ["/trains", "شرکت ریلی آزمایشی", "2".repeat(32)],
  ["/buses", "اتوبوس لوگو", "3".repeat(32)],
]) {
  test(`${path} shows the selected company's real logo and falls back when unavailable`, async ({ page }) => {
    await page.goto(path);
    const logo = page.getByRole("img", { name: `لوگوی ${name}`, exact: true }).first();
    await expect(logo).toBeVisible();
    await expect(logo).toHaveAttribute("src", new RegExp(`/api/catalog/media/${fileId}$`));
    await logo.scrollIntoViewIfNeeded();
    await expect.poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator("article").filter({ has: logo }).first()).toContainText(name);
    await page.route(`**/api/catalog/media/${fileId}`, route => route.abort());
    await page.reload();
    const card = page.locator("article").filter({ hasText: name }).first();
    await card.scrollIntoViewIfNeeded();
    await expect(card.getByRole("img", { name: `لوگوی ${name}`, exact: true })).toHaveCount(0);
    await expect(card).toBeVisible();
  });
}

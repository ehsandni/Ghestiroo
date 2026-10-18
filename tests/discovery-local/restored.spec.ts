import { expect, test, type Page } from "@playwright/test";

// Read-only smoke checks against the actual local Compose deployment.
class DiscoveryPage {
  constructor(readonly page: Page, readonly service: string) {}
  get explore() { return this.page.locator(`#${this.service}-explore`); }
  get guide() { return this.page.locator(`#${this.service}-discovery-guide`); }
  async open(international = false) {
    const scopeKey = this.service === "tours" ? "type" : "scope";
    await this.page.goto(`/${this.service}?${scopeKey}=${international ? "international" : "domestic"}`);
    await expect(this.explore).toBeVisible();
    await expect(this.guide).toBeVisible();
  }
  async checkDestination() {
    const links = this.explore.getByRole("link");
    const count = await links.count();
    if (!count) return; // No invented inventory for an empty catalog.
    const target = await links.first().getAttribute("href");
    await links.first().click();
    await expect(this.page).toHaveURL(new RegExp("region="));
    await expect(this.explore).toHaveCount(0);
    await expect(this.page.getByRole("link", { name: "بازگشت به مقصدها" })).toBeVisible();
    await this.page.reload();
    await expect(this.explore).toHaveCount(0);
    await this.page.getByRole("link", { name: "بازگشت به مقصدها" }).click();
    await expect(this.explore).toBeVisible();
    expect(target).toContain("region=");
  }
}

for (const service of ["flights", "tours", "hotels", "trains", "buses"]) {
  test(`${service}: restored landing, destination navigation and mobile layout`, async ({ page }) => {
    const view = new DiscoveryPage(page, service);
    await view.open();
    await view.checkDestination();
    // Decorative photos intentionally have empty alt text, so no image role.
    const destinationPhoto = view.explore.locator("img").first();
    if (await destinationPhoto.count()) {
      await destinationPhoto.scrollIntoViewIfNeeded();
      await expect.poll(() => destinationPhoto.evaluate(image => {
        const img = image as HTMLImageElement;
        return img.complete && img.naturalWidth > 0;
      }), { timeout: 15_000 }).toBe(true);
    }
    await page.screenshot({ path: test.info().outputPath(`${service}-desktop.png`) });
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      await expect(view.explore).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    await view.explore.scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath(`${service}-mobile.png`) });
    if (service !== "trains") await view.open(true);
  });
}

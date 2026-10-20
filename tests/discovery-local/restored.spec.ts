import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Read-only smoke checks against the actual local Compose deployment.
class DiscoveryPage {
  constructor(readonly page: Page, readonly service: string) {}
  get explore() { return this.page.locator(`#${this.service}-explore`); }
  get guide() { return this.page.locator(`#${this.service}-discovery-guide`); }
  async expectCompactGrid() {
    const featuredSection = this.page.locator(`#${this.service}-picks-title`).locator("..").locator("..").locator("..");
    const picks = featuredSection.getByRole("link").filter({ has: this.page.getByRole("heading", { level: 3 }) });
    if (await picks.count()) {
      const pickGrid = picks.first().locator("..");
      await expect.poll(() => pickGrid.evaluate(node => getComputedStyle(node).gridTemplateColumns.split(" ").length)).toBe(3);
      const pickBox = await picks.first().boundingBox(), pickGridBox = await pickGrid.boundingBox();
      expect(pickBox!.width).toBeLessThanOrEqual(pickGridBox!.width / 3 + 1);
      // Two-line tour titles and descriptions reach ~366px at the brand's readable line height.
      expect(pickBox!.height).toBeLessThanOrEqual(380);
    }
    const cards = this.explore.getByRole("link");
    if (!await cards.count()) return;
    const grid = cards.first().locator("..");
    await expect.poll(() => grid.evaluate(node => getComputedStyle(node).gridTemplateColumns.split(" ").length)).toBe(3);
    await expect(cards.first()).toHaveCSS("grid-column-start", "auto");
    const cardBox = await cards.first().boundingBox(), gridBox = await grid.boundingBox();
    expect(cardBox!.width).toBeLessThanOrEqual(gridBox!.width / 3 + 1);
    expect(cardBox!.height).toBeLessThanOrEqual(250);
    await expect(cards.first().getByRole("heading")).toHaveCSS("color", "rgb(255, 255, 255)");
  }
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
    await view.expectCompactGrid();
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
    if (service !== "trains") {
      await page.setViewportSize({ width: 1440, height: 1000 });
      await view.open(true);
      await view.expectCompactGrid();
    }
  });
}

test("hotel destination cards remain accessible with three equal columns", async ({ page }) => {
  test.setTimeout(60_000);
  const view = new DiscoveryPage(page, "hotels");
  await view.open(true);
  await view.expectCompactGrid();
  for (const photo of await view.explore.locator("img").all()) {
    await photo.scrollIntoViewIfNeeded();
    await expect.poll(() => photo.evaluate(node => (node as HTMLImageElement).complete && (node as HTMLImageElement).naturalWidth > 0)).toBe(true);
  }
  await page.evaluate(() => document.fonts.ready);
  await view.explore.screenshot({ path: test.info().outputPath("hotels-grid-desktop.png") });
  const result = await new AxeBuilder({ page }).include("#hotels-explore").analyze();
  expect(result.violations.filter(item => ["critical", "serious"].includes(item.impact || ""))).toEqual([]);
});

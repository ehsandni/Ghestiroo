import { expect, type Page } from "@playwright/test";

export class HeroPage {
  constructor(readonly page: Page) {}
  get frame() { return this.page.locator("[data-page-hero]"); }

  async open(path: string) {
    await this.page.goto(path);
    await expect(this.frame).toBeVisible();
    await this.page.evaluate(() => document.fonts.ready);
  }

  async expectCompactFrame() {
    await expect.poll(() => this.frame.locator("img").first().evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
    const frame = await this.frame.evaluate(element => {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return { x: box.x, right: box.right, width: box.width, height: box.height, radius: parseFloat(style.borderTopLeftRadius), overflow: style.overflow, viewport: innerWidth };
    });
    expect(frame.x).toBeGreaterThanOrEqual(15);
    expect(frame.right).toBeLessThanOrEqual(frame.viewport - 15);
    expect(frame.width).toBeLessThanOrEqual(1120);
    expect(frame.height).toBeGreaterThanOrEqual(200);
    expect(frame.height).toBeLessThanOrEqual(310);
    expect(frame.radius).toBeGreaterThanOrEqual(18);
    expect(frame.overflow).toBe("hidden");
    expect(await this.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
}

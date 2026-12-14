import { expect, type Locator, type Page } from "@playwright/test";

export class SearchBoxPage {
  readonly panel: Locator;
  readonly scope: Locator;
  readonly date: Locator;
  readonly submit: Locator;
  constructor(readonly page: Page, readonly product: "flights" | "hotels") {
    const hotel = product === "hotels";
    this.panel = page.getByRole("region", { name: hotel ? "انتخاب مقصد و اقامت" : "مشاهده پروازها", exact: true });
    this.scope = this.panel.getByRole("button", {name:hotel?/^مقصد اقامت(?::|$)/:"پرواز داخلی"});
    this.date = this.panel.getByRole("button", { name: hotel ? page.viewportSize()!.width<640 ? /^تاریخ ورود و خروج/ : /^تاریخ ورود(?::|$)/ : /^تاریخ رفت/ });
    this.submit = this.panel.getByRole("button", { name: hotel ? /^جست‌وجوی (اقامت|هتل)$/ : /^(مشاهده پروازها|جست‌وجوی پرواز)$/ });
  }
  async open() {
    await this.page.goto(`/${this.product}`);
    await expect(this.date).toBeEnabled();
    await this.page.evaluate(() => document.fonts.ready);
  }
  async expectHotelContent() {
    if(this.page.viewportSize()!.width>=640) await expect(this.panel.getByRole("heading", { name: "کجا اقامت کنیم؟" })).toBeVisible();
    await expect(this.panel.getByRole("button", { name: /^مقصد اقامت(?::|$)/ })).toBeVisible();
    if(this.page.viewportSize()!.width>=640) await expect(this.panel.getByRole("button", { name: /^تاریخ خروج:/ })).toBeVisible();
    await expect(this.panel).toContainText("مهمانان و اتاق‌ها");
    await expect(this.panel).not.toContainText(/پرواز|مبدأ|رفت‌وبرگشت|یک‌طرفه/);
    // The discovery page has no payment sidebar; it preserves a supplied period for the next search.
    await this.page.goto("/hotels?months=3");
    await expect(this.date).toBeEnabled();
    if(this.page.viewportSize()!.width>=640) await expect(this.panel).toContainText("پیش‌پرداخت + ۳ قسط");
  }
  async expectUsableGeometry() {
    const panel = await this.panel.boundingBox();
    expect(panel).not.toBeNull();
    expect(panel!.x).toBeGreaterThanOrEqual(0);
    expect(panel!.x + panel!.width).toBeLessThanOrEqual(this.page.viewportSize()!.width);
    for (const control of [this.scope, this.date, this.submit]) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
    }
    await this.date.focus();
    await expect(this.date).toBeFocused();
    await expect.poll(() => this.date.evaluate(element => parseFloat(getComputedStyle(element).outlineWidth))).toBeGreaterThanOrEqual(1);
    await expect(this.date).not.toHaveCSS("outline-style", "none");
    expect(await this.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  async expectMobileSubmit() {
    await expect.poll(async () => {
      const form = await this.panel.getByRole("form", { name: "جست‌وجوی اقامت" }).boundingBox();
      const button = await this.submit.boundingBox();
      return Boolean(form && button && Math.abs(button.width - form.width) < 1);
    }).toBe(true);
  }
  async screenshot(path: string) {
    await this.date.focus();
    await this.panel.screenshot({ path });
  }
}

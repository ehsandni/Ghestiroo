import { expect, type Locator, type Page } from "@playwright/test";

const panelProperties = ["width", "padding", "border", "border-radius", "box-shadow", "background-color"] as const;
const fieldProperties = ["height", "padding", "border", "border-radius", "font-size", "color"] as const;
const focusProperties = ["outline-color", "outline-width", "outline-offset", "outline-style"] as const;
const buttonProperties = ["height", "padding", "border-radius", "background-color", "color", "font-size", "font-weight"] as const;
type Appearance = Record<string, string>;

async function appearance(locator: Locator, properties: readonly string[]): Promise<Appearance> {
  return locator.evaluate((element, keys) => {
    const computed = getComputedStyle(element);
    return Object.fromEntries(keys.map(key => [key, computed.getPropertyValue(key)]));
  }, properties);
}
async function expectAppearance(locator: Locator, reference: Appearance) {
  for (const [property, value] of Object.entries(reference)) await expect(locator).toHaveCSS(property, value);
}

export class SearchBoxPage {
  readonly panel: Locator;
  readonly scope: Locator;
  readonly date: Locator;
  readonly submit: Locator;
  constructor(readonly page: Page, readonly product: "flights" | "hotels") {
    const hotel = product === "hotels";
    this.panel = page.getByRole("region", { name: hotel ? "انتخاب مقصد و اقامت" : "مشاهده پروازها", exact: true });
    this.scope = this.panel.getByRole("button", { name: hotel ? "هتل داخلی" : "پرواز داخلی", exact: true });
    this.date = hotel ? this.panel.getByRole("button", { name: /^تاریخ ورود:/ }) : this.panel.getByLabel("تاریخ رفت", { exact: true });
    this.submit = this.panel.getByRole("button", { name: hotel ? "جست‌وجوی اقامت" : "مشاهده پروازها", exact: true });
  }
  async open() {
    await this.page.goto(`/${this.product}`);
    await expect(this.date).toBeEnabled();
    await this.page.evaluate(() => document.fonts.ready);
  }
  async appearance() {
    await this.date.focus();
    return {
      panel: await appearance(this.panel, panelProperties),
      scope: await appearance(this.scope, [...buttonProperties, "box-shadow"]),
      heading: await appearance(this.panel.getByRole("heading", { level: 2 }), ["font-size", "font-weight"]),
      date: await appearance(this.date, fieldProperties),
      focus: await appearance(this.date, focusProperties),
      submit: await appearance(this.submit, buttonProperties),
    };
  }
  async expectAppearance(reference: Awaited<ReturnType<SearchBoxPage["appearance"]>>) {
    await expectAppearance(this.panel, reference.panel);
    await expectAppearance(this.scope, reference.scope);
    await expectAppearance(this.panel.getByRole("heading", { level: 2 }), reference.heading);
    await expectAppearance(this.date, reference.date);
    await this.date.focus();
    await expectAppearance(this.date, reference.focus);
    await expectAppearance(this.submit, reference.submit);
  }
  async expectHotelContent() {
    await expect(this.panel.getByRole("heading", { name: "کجا اقامت کنیم؟" })).toBeVisible();
    await expect(this.panel.getByRole("button", { name: /^شهر، استان یا کشور:/ })).toBeVisible();
    await expect(this.panel.getByRole("button", { name: /^تاریخ خروج:/ })).toBeVisible();
    await expect(this.panel).toContainText("مهمانان و اتاق‌ها");
    await expect(this.panel).not.toContainText(/پرواز|مبدأ|رفت‌وبرگشت|یک‌طرفه/);
    await this.page.getByRole("button", { name: "اقساط ۳ ماهه", exact: true }).click();
    await expect(this.panel).toContainText("پیش‌پرداخت + ۳ قسط");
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

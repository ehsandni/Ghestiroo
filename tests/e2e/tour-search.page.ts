import { expect, type Locator, type Page } from "@playwright/test";

const shellProperties = ["padding", "border-color", "border-width", "border-radius", "background-color", "box-shadow"];
const controlProperties = ["min-height", "border-color", "border-width", "border-radius", "background-color", "font-size"];
const buttonProperties = ["min-height", "border-radius", "background-color", "color", "font-size", "font-weight", "gap"];
const focusProperties = ["outline-color", "outline-style", "outline-width", "outline-offset"];

function appearance(locator: Locator, properties: string[]) {
  return locator.evaluate((element, keys) => {
    const style = getComputedStyle(element);
    return Object.fromEntries(keys.map(key => [key, style.getPropertyValue(key)]));
  }, properties);
}

export class TourSearchPage {
  readonly panel: Locator;
  readonly destination: Locator;
  readonly submit: Locator;
  readonly dates: Locator;

  constructor(readonly page: Page) {
    this.panel = page.getByRole("region", { name: "سفر بعدی‌ات را پیدا کن", exact: true });
    this.destination = this.panel.getByLabel("مقصد", { exact: true });
    this.submit = this.panel.getByRole("button", { name: "جست‌وجوی تور", exact: true });
    this.dates = this.panel.getByText("زمان حرکت", { exact: true });
  }

  async flightAppearance() {
    await this.page.goto("/flights");
    const panel = this.page.getByRole("region", { name: "مشاهده پروازها", exact: true });
    const destination = panel.getByLabel("مقصد", { exact: true });
    await expect(destination).toBeVisible();
    await destination.focus();
    return {
      shell: await appearance(panel, shellProperties),
      control: await appearance(destination, controlProperties),
      button: await appearance(panel.getByRole("button", { name: "مشاهده پروازها", exact: true }), buttonProperties),
      focus: await appearance(destination, focusProperties),
    };
  }

  async open(scope: "domestic" | "international") {
    await this.page.goto(`/tours?type=${scope}`);
    await expect(this.panel).toBeVisible();
    await expect(this.panel.getByRole("heading", { level: 2 })).not.toContainText("پرواز");
    await expect(this.panel.getByRole("navigation", { name: "نوع تور", exact: true })
      .getByRole("link", { name: scope === "domestic" ? "تور داخلی" : "تور خارجی", exact: true }))
      .toHaveAttribute("aria-current", "page");
  }

  async expectFlightAppearance(reference: Awaited<ReturnType<TourSearchPage["flightAppearance"]>>) {
    await expect.poll(() => appearance(this.panel, shellProperties)).toEqual(reference.shell);
    await expect.poll(() => appearance(this.destination, controlProperties)).toEqual(reference.control);
    await expect.poll(() => appearance(this.submit, buttonProperties)).toEqual(reference.button);
    await this.destination.focus();
    await expect.poll(() => appearance(this.destination, focusProperties)).toEqual(reference.focus);
    await expect(this.destination).toBeFocused();
    await expect(this.submit).toBeEnabled();
    await expect(this.panel.getByLabel("تعداد مسافر", { exact: true })).toHaveCSS("height", "48px");
    // The composed amount/currency control has a shared one-pixel border.
    await expect(this.panel.getByLabel("سقف قسط ماهانه", { exact: true })).toHaveCSS("height", "46px");
    await expect(this.panel.getByLabel("واحد پول بودجه و مرتب‌سازی", { exact: true })).toHaveCSS("height", "46px");
    await expect.poll(() => this.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }

  async expectDatePopoverContained() {
    await this.dates.click();
    const from = this.panel.getByLabel("تاریخ حرکت از", { exact: true });
    const until = this.panel.getByLabel("تاریخ حرکت تا", { exact: true });
    await from.fill("2030-04-01");
    await until.fill("2030-04-15");
    await expect(until).toBeVisible();
    await expect.poll(() => until.evaluate(element => {
      const rect = element.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth;
    })).toBe(true);
    await until.press("Escape");
    await expect(from).toBeHidden();
    await expect.poll(() => this.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }

  async screenshot(path: string) {
    await this.panel.scrollIntoViewIfNeeded();
    await this.panel.screenshot({ path });
  }
}

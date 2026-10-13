import { expect, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

export type StayDate = "تاریخ ورود" | "تاریخ خروج";
const persianDate = (iso: string) => new Intl.DateTimeFormat("fa-IR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

export class HotelSearchPopups {
  readonly destination: Locator;
  readonly guests: Locator;
  readonly dialog: Locator;
  readonly directDate: Locator;
  readonly destinationSearch: Locator;
  readonly alert: Locator;
  readonly nextMonth: Locator;
  constructor(readonly page: Page) {
    this.destination = page.getByRole("button", { name: /^شهر، استان یا کشور:/ });
    this.guests = page.getByRole("button", { name: /^مهمانان و اتاق‌ها:/ });
    this.dialog = page.getByRole("dialog");
    this.directDate = this.dialog.getByLabel("ورود مستقیم تاریخ میلادی", { exact: true });
    this.destinationSearch = this.dialog.getByRole("textbox", { name: "جست‌وجوی شهر، استان یا کشور" });
    this.alert = this.dialog.getByRole("alert");
    this.nextMonth = this.dialog.getByRole("button", { name: "ماه بعد", exact: true });
  }
  date(label: StayDate) { return this.page.getByRole("button", { name: new RegExp(`^${label}:`) }); }
  day(iso: string) { return this.dialog.getByRole("button", { name: persianDate(iso), exact: true }); }
  counter(action: "افزایش" | "کاهش", kind: "مهمان" | "اتاق") { return this.dialog.getByRole("button", { name: `${action} ${kind}`, exact: true }); }
  async open(path = "/hotels") { await this.page.goto(path); await expect(this.date("تاریخ ورود")).toBeEnabled(); }
  async openDate(label: StayDate) { await this.date(label).click(); await expect(this.dialog).toHaveAccessibleName(label); }
  async enterDate(label: StayDate, iso: string) { await this.openDate(label); await this.directDate.fill(iso); await expect(this.dialog).toBeHidden(); await this.expectDate(label, iso); }
  async expectDate(label: StayDate, iso: string) { await expect(this.date(label)).toContainText(iso ? persianDate(iso) : "انتخاب تاریخ"); }
  async showMonth(year: string, month: string) { await this.dialog.getByRole("spinbutton", { name: "سال شمسی" }).fill(year); await this.dialog.getByRole("combobox", { name: "ماه", exact: true }).selectOption(month); }
  async clearDate(label: StayDate) { await this.openDate(label); await this.dialog.getByRole("button", { name: "پاک‌کردن تاریخ" }).click(); }
  async close() { await this.dialog.getByRole("button", { name: "بستن پنجره" }).click(); await expect(this.dialog).toBeHidden(); }
  async escape() { await this.page.keyboard.press("Escape"); await expect(this.dialog).toBeHidden(); }
  async confirmGuests() { await this.dialog.getByRole("button", { name: "تأیید مهمانان و اتاق‌ها", exact: true }).click(); await expect(this.dialog).toBeHidden(); }
  async submit() { await this.page.getByRole("button", { name: "جست‌وجوی اقامت", exact: true }).click(); }
  async chooseScope(scope: "داخلی" | "خارجی") { await this.page.getByRole("button", { name: `هتل ${scope}`, exact: true }).click(); }
  async chooseDestination(name: string, group: string) { await this.dialog.getByRole("region", { name: group, exact: true }).getByRole("button", { name: new RegExp(`^${name} `) }).click(); await expect(this.dialog).toBeHidden(); }
  async expectDestination(name: string) { await expect(this.destination).toContainText(name); }
  async expectNoMatches() { await expect(this.dialog.getByRole("status")).toContainText("مقصدی با این نام پیدا نشد"); }
  async expectAccessible() { const results = await new AxeBuilder({ page: this.page }).include("dialog[open]").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze(); expect(results.violations).toEqual([]); }
  async expectFitsViewport() {
    await expect.poll(() => this.dialog.evaluate(element => {
      const box = element.getBoundingClientRect();
      return box.left >= 0 && box.right <= window.innerWidth && box.top >= 0 && box.bottom <= window.innerHeight && element.scrollWidth <= element.clientWidth;
    })).toBe(true);
  }
  async screenshot(path: string) { await this.page.evaluate(() => document.fonts.ready); await this.page.screenshot({ path }); }
}

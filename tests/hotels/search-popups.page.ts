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
    this.destination = page.getByRole("button", { name: /^مقصد اقامت(?::|$)/ });
    this.guests = page.getByRole("button", { name: /^مهمانان و اتاق‌ها:/ });
    this.dialog = page.getByRole("dialog");
    this.directDate = this.dialog.getByLabel("ورود مستقیم تاریخ میلادی", { exact: true });
    this.destinationSearch = this.dialog.getByRole("textbox", { name: "جست‌وجوی مقصد اقامت" });
    this.alert = this.dialog.getByRole("alert");
    this.nextMonth = this.dialog.getByRole("button", { name: "ماه بعد", exact: true });
  }
  date(label: StayDate) { if(this.page.viewportSize()!.width<640) return this.page.getByRole("button",{name:/^تاریخ ورود و خروج/}); return this.page.getByRole("button", { name: new RegExp(`^${label}(?::|$)`) }); }
  day(iso: string) { return this.dialog.getByRole("button", { name: persianDate(iso), exact: true }); }
  counter(action: "افزایش" | "کاهش", kind: "مهمان" | "اتاق") { return kind==="مهمان" ? this.dialog.getByRole("button",{name:`${action} بزرگسال اتاق 1`,exact:true}) : action==="افزایش" ? this.dialog.getByRole("button",{name:/افزودن اتاق/}) : this.dialog.getByRole("button",{name:/حذف اتاق/}).last(); }
  async open(path = "/hotels") { await this.page.goto(path); await expect(this.date("تاریخ ورود")).toBeEnabled(); }
  async openDate(label: StayDate) { await this.date(label).click(); await expect(this.dialog).toHaveAccessibleName(this.page.viewportSize()!.width<640 ? "انتخاب تاریخ اقامت" : label); }
  async enterDate(label: StayDate, iso: string) { await this.openDate(label); await this.directDate.fill(iso); await expect(this.dialog).toBeHidden(); await this.expectDate(label, iso); }
  async expectDate(label: StayDate, iso: string) { if(iso) { const g=new Intl.DateTimeFormat("fa-IR-u-ca-gregory",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(iso+"T12:00:00Z")).replace(/[\u064b-\u065f]/g,""); await expect.poll(async()=>{const text=(await this.date(label).innerText()).replace(/[\u064b-\u065f]/g,"");return text.includes(persianDate(iso)) || text.includes(g);}).toBe(true); } else await expect(this.date(label)).toHaveAttribute("data-filled","false"); }
  async showMonth(year: string, month: string) { await this.dialog.getByRole("combobox",{name:"انتخاب ماه",exact:true}).selectOption(String(Number(year)*12+Number(month)-1)); }
  async clearDate(label: StayDate) { await this.openDate(label); await this.dialog.getByRole("button", { name: "پاک کردن تاریخ" }).click(); }
  async close() { await this.page.keyboard.press("Escape"); await expect(this.dialog).toBeHidden(); }
  async escape() { await this.page.keyboard.press("Escape"); await expect(this.dialog).toBeHidden(); }
  async confirmGuests() { await this.dialog.getByRole("button", { name: /^تأیید (انتخاب‌ها|مهمانان و اتاق‌ها)$/ }).click(); await expect(this.dialog).toBeHidden(); }
  async submit() { await this.page.getByRole("button", { name: /^جست‌وجوی (اقامت|هتل)$/ }).click(); }
  async chooseScope(scope: "داخلی" | "خارجی") { const u=new URL(this.page.url()); u.searchParams.set("scope",scope==="داخلی"?"domestic":"international"); u.searchParams.delete("destination"); u.searchParams.delete("results"); await this.page.goto(u.href); }
  async chooseDestination(name: string, group: string) { await this.dialog.getByRole("button", { name: new RegExp(`^${name}(?: |$)`) }).click(); if(this.page.viewportSize()!.width>=640) await expect(this.dialog).toBeHidden(); }
  async expectDestination(name: string) { await expect(this.destination).toContainText(name); }
  async expectNoMatches() { await expect(this.dialog.getByRole("status")).toContainText("گزینه‌ای پیدا نشد"); }
  async expectAccessible() { const results = await new AxeBuilder({ page: this.page }).include('dialog[open], [role="dialog"]').withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze(); expect(results.violations).toEqual([]); }
  async expectFitsViewport() {
    await expect.poll(() => this.dialog.evaluate(element => {
      const box = element.getBoundingClientRect();
      return box.left >= 0 && box.right <= window.innerWidth && box.top >= 0 && box.bottom <= window.innerHeight && element.scrollWidth <= element.clientWidth;
    })).toBe(true);
  }
  async screenshot(path: string) { await this.page.evaluate(() => document.fonts.ready); await this.page.screenshot({ path }); }
}

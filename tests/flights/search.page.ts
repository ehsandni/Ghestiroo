import { expect, type Page } from "@playwright/test";

export class FlightSearchPage {
  constructor(readonly page: Page) {}
  field(label: string) { if(this.page.viewportSize()!.width<640 && label.startsWith("تاریخ")) return this.page.getByRole("button",{name:/^تاریخ رفت/}); return this.page.getByRole("button", { name: new RegExp(`^${label}(?::|$)`) }); }
  get dialog() { return this.page.getByRole("dialog"); }
  get cityQuery() { return this.dialog.locator("input[data-picker-focus], input[data-sheet-focus]"); }
  get year() { return this.dialog.getByRole("spinbutton", { name: "سال شمسی" }); }
  get month() { return this.dialog.getByRole("combobox", { name: "ماه شمسی" }); }
  get directDate() { return this.dialog.getByLabel("ورود مستقیم تاریخ میلادی"); }
  get alert() { return this.dialog.getByRole("alert"); }
  get status() { return this.dialog.getByRole("status"); }
  get departureDays() { return this.dialog.getByRole("group").getByRole("button"); }
  get cards() { return this.page.getByRole("article", { name: /^پرواز/ }); }
  get tripType() { return this.page.getByRole("button", { name: "رفت‌وبرگشت", exact: true }); }
  get international() { return this.page.getByRole("button", { name: "پرواز خارجی", exact: true }); }
  city(name: string) { return this.dialog.getByRole("button", { name: new RegExp(name) }); }
  day(name: string) { return this.dialog.getByRole("button", { name: new RegExp("^"+name+"(?:،|$)") }); }
  async goto(query = "") { const params=new URLSearchParams(query); params.set("results","1"); await this.page.goto(`/flights?${params}`); }
  async open(label: string) { const editor=this.page.locator('.search-overview[aria-expanded="false"]'); if(this.page.viewportSize()!.width<640 && await editor.count()) await editor.click(); await this.field(label).click(); }
  async selectCity(label: string, city: string) { await this.open(label); await this.city(city).click(); if(this.page.viewportSize()!.width<640){ await expect(this.dialog).toHaveAccessibleName(label==="مبدأ"?"مقصد":"انتخاب تاریخ سفر"); await this.close(); } }
  async confirmDate() { if(await this.dialog.count()) await this.close(); }
  async setDate(label: string, date: string) { await this.open(label); await this.directDate.fill(date); await this.confirmDate(); }
  async clearDate(label: string) { await this.open(label); await this.dialog.getByRole("button", { name: "پاک کردن تاریخ", exact: true }).click(); }
  async nextMonth() { await this.dialog.getByRole("button", { name: "ماه بعد" }).click(); }
  async previousMonth() { await this.dialog.getByRole("button", { name: "ماه قبل" }).click(); }
  async close() { await this.page.keyboard.press("Escape"); }
  async focusIsInside() { return this.dialog.evaluate(element => element.contains(document.activeElement)); }
  async fitsViewport() { await expect.poll(()=>this.dialog.evaluate(element => { const r = element.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && element.scrollWidth <= element.clientWidth; })).toBe(true); return true; }
}

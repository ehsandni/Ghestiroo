import { expect, type Locator, type Page } from "@playwright/test";

export class TourDetailPage {
  readonly departures: Locator;
  readonly transports: Locator;
  readonly hotels: Locator;
  readonly periods: Locator;
  readonly travelers: Locator;
  readonly quote: Locator;
  readonly request: Locator;
  readonly acceptance: Locator;

  constructor(readonly page: Page) {
    this.departures = page.getByRole("group", { name: "۱. تاریخ حرکت", exact: true });
    this.transports = page.getByRole("group", { name: "۲. رفت‌وبرگشت", exact: true });
    this.hotels = page.getByRole("group", { name: "۳. هتل و اتاق", exact: true });
    this.periods = page.getByRole("group", { name: "۴. برنامه اقساط", exact: true });
    this.travelers = page.getByLabel("تعداد مسافران تور", { exact: true });
    this.quote = page.getByLabel("خلاصه قیمت تور", { exact: true });
    this.request = page.getByRole("button", { name: "ثبت درخواست این تور", exact: true });
    this.acceptance = page.getByRole("checkbox", { name: "انتخاب‌ها و برنامه پرداخت نمایش‌داده‌شده را بررسی کردم.", exact: true });
  }

  async open(id = "tour-10", query = "") {
    await this.page.goto(`/tours/${id}${query ? `?${query}` : ""}`);
    await expect(this.page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(this.departures).toBeVisible();
  }

  async chooseTransport(title: string) {
    await this.transports.getByRole("radio", { name: new RegExp(title) }).check();
  }

  async chooseHotel(title: string, room?: string) {
    const name = room ? new RegExp(`${title}.*${room}`) : new RegExp(title);
    await this.hotels.getByRole("radio", { name }).check();
  }

  async choosePeriod(label: string) {
    await this.periods.getByRole("radio", { name: label, exact: true }).check();
  }

  async expectAmounts(...amounts: string[]) {
    for (const amount of amounts) await expect(this.quote).toContainText(amount, { timeout: 10_000 });
    await expect(this.acceptance).toBeEnabled();
  }

  async expectSelection(query: Record<string, string>) {
    await expect.poll(() => {
      const params = new URL(this.page.url()).searchParams;
      return Object.fromEntries(Object.keys(query).map(key => [key, params.get(key)]));
    }).toEqual(query);
  }
}

/** Admin and public UI use separate origins against the same disposable fixture database. */
export class TourAdminPage {
  private readonly origin = "http://127.0.0.1:3151";

  constructor(readonly page: Page) {}

  async login() {
    await this.page.goto(`${this.origin}/admin/login`);
    await this.page.getByLabel("نام کاربری", { exact: true }).fill("tourtest");
    await this.page.getByLabel("رمز عبور", { exact: true }).fill("Tour-test-only-Password-4689");
    await this.page.getByRole("button", { name: /ورود/ }).click();
    await expect(this.page).toHaveURL(/\/admin(?:\?|$)/);
  }

  async edit(id: string) {
    await this.page.goto(`${this.origin}/admin/catalog/tours?edit=${id}`, { waitUntil: "domcontentloaded" });
    await expect(this.page.getByRole("group", { name: "گزینه‌های رفت‌وبرگشت هر نوبت", exact: true })).toBeVisible();
    await expect(this.page.getByRole("group", { name: "نرخ اقامت در هر نوبت", exact: true })).toBeVisible();
  }

  async saveServices(amount: string) {
    await this.page.getByRole("spinbutton", { name: "سایر خدمات پکیج برای هر نفر", exact: true }).fill(amount, { timeout: 10_000 });
    await this.page.getByRole("button", { name: "ذخیره محتوا", exact: true }).click({ timeout: 10_000 });
    await expect(this.page).toHaveURL(/\/admin\/catalog\/tours\?notice=/);
  }
}

import { expect, type Locator, type Page } from "@playwright/test";

export class TourDetailPage {
  readonly departures: Locator;
  readonly transports: Locator;
  readonly hotels: Locator;
  readonly periods: Locator;
  
  readonly quote: Locator;
  readonly request: Locator;
  readonly acceptance: Locator;

  constructor(readonly page: Page) {
    this.departures = page.getByRole("group", { name: "۱. تاریخ حرکت", exact: true });
    this.transports = page.getByRole("group", { name: "۲. رفت‌وبرگشت", exact: true });
    this.hotels = page.getByRole("group", { name: "۳. هتل و اتاق", exact: true });
    this.periods = page.getByRole("group", { name: "۴. برنامه اقساط", exact: true });

    this.quote = page.getByLabel("خلاصه قیمت تور", { exact: true });
    this.request = page.getByRole("button", { name: "بررسی ظرفیت و ادامه خرید", exact: true });
    this.acceptance = page.getByRole("checkbox", { name: "انتخاب‌های سفر و برآورد پرداخت را بررسی کردم.", exact: true });
  }

  async open(id = "tour-10", query = "") {
    await this.page.goto(`/tours/${id}${query ? `?${query}` : ""}`);
    await expect(this.page.locator("h1")).toBeVisible();
    if (!new URLSearchParams(query).has("hotel")) await expect(this.departures).toBeVisible();
  }

  async chooseTransport(title: string) {
    await this.closePayment();
    await this.transports.getByRole("radio", { name: new RegExp(title) }).check();
  }

  async chooseHotel(title: string, room?: string) {
    await this.closePayment();
    const card = this.hotels.locator("article").filter({hasText:title}).filter(room ? {hasText:room} : {});
    const toggle=card.getByRole("button",{name:"مشاهده قیمت و انتخاب مسافر",exact:true});
    if (await toggle.count() && await toggle.getAttribute("aria-expanded")==="false") await toggle.click();
    const proceed=card.getByRole("button",{name:/^(خرید|انتخاب مسافران و بررسی قیمت|بررسی قیمت برای [۰-۹]+ نفر)$/});
    if (await toggle.count() && !await proceed.count()) {
      const single=card.getByRole("button",{name:"افزودن اتاق یک‌تخته"});
      if (await single.count()) await single.click();
      else await card.getByRole("button",{name:"افزودن یک اتاق دوتخته"}).click();
    }
    await proceed.click();
  }

  async closePayment() {
    const dialog=this.page.getByRole("dialog", {name:/^خرید ·/});
    if(await dialog.count()) await dialog.getByRole("button", {name:"بستن",exact:true}).click();
  }

  async setTravelers(value:number) {
    const dialog=this.page.getByRole("dialog",{name:/^خرید ·/});
    const current=Number(new URL(this.page.url()).searchParams.get("travelers")||1);
    for(let i=0;i<Math.abs(current-value);i++) await dialog.getByRole("button",{name:value>current?"افزایش تعداد مسافران":"کاهش تعداد مسافران",exact:true}).click();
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
    await this.page.locator('[name="service_amount"] + [data-display-for="amount"]').fill(amount, { timeout: 10_000 });
    await this.page.getByRole("button", { name: "ذخیره محتوا", exact: true }).click({ timeout: 10_000 });
    await expect(this.page).toHaveURL(url => url.pathname === "/admin/catalog/tours" && !!url.searchParams.get("notice"));
  }
}

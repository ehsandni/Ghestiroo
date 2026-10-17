import { expect, type Page } from "@playwright/test";

export const apiOrigin = "http://127.0.0.1:3146";
const cheque = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jL1sAAAAASUVORK5CYII=", "base64");

export class FlightPurchasePage {
  constructor(readonly page: Page) {}

  async signIn(baseURL: string, other = false) {
    const response = await this.page.request.post("/api/auth/login", {
      headers: { Origin: baseURL }, data: { identifier: other ? "other@example.test" : "flight@example.test", password: "Customer-flow-test-4689" },
    });
    expect(response.status(), await response.text()).toBe(200);
  }

  async selectFlight(scope: "domestic" | "international" = "domestic") {
    await this.page.goto(`/flights?scope=${scope}`);
    await this.page.getByRole("button", { name: "انتخاب پرواز", exact: true }).click();
    await this.page.getByRole("button", { name: /ادامه و تکمیل اطلاعات مسافران/ }).click();
    await expect(this.page.getByRole("heading", { name: "مشخصات هم‌سفرها را کامل کن" })).toBeVisible();
  }

  async fillPassenger(foreign = false) {
    await this.page.getByLabel("نام", { exact: true }).fill("مسافر");
    await this.page.getByLabel("نام خانوادگی", { exact: true }).fill("آزمایشی");
    await this.page.getByRole("combobox", { name: "جنسیت", exact: true }).selectOption("male");
    await this.page.getByLabel("تاریخ تولد (میلادی)", { exact: true }).fill("1990-01-01");
    if (foreign) {
      await this.page.getByLabel("شماره گذرنامه", { exact: true }).fill("A12345678");
      await this.page.getByLabel("تاریخ انقضای گذرنامه (میلادی)", { exact: true }).fill("2031-01-01");
      await this.page.getByLabel("نام لاتین مطابق گذرنامه", { exact: true }).fill("Test");
      await this.page.getByLabel("نام خانوادگی لاتین مطابق گذرنامه", { exact: true }).fill("Traveler");
    } else await this.page.getByLabel("کد ملی", { exact: true }).fill("0012345679");
    await this.page.getByRole("checkbox").check();
  }

  async continueToCheckout() {
    await this.page.getByRole("button", { name: /ادامه و بررسی شرایط خرید/ }).click();
    await expect(this.page).toHaveURL(/\/checkout\/[a-f0-9]{32}$/);
    await expect(this.page.getByRole("heading", { name: "برنامهٔ پرداخت سفرتان را انتخاب کنید" })).toBeVisible();
    return new URL(this.page.url()).pathname.split("/").at(-1)!;
  }

  async confirm() {
    const button = this.page.getByRole("button", { name: "تأیید خرید و ادامهٔ پیش‌پرداخت" });
    await expect(button).toBeDisabled();
    await this.page.getByRole("checkbox").check();
    await this.page.getByRole("radio", { name: /۹/ }).check();
    await expect(this.page.getByRole("checkbox")).not.toBeChecked();
    await this.page.getByRole("radio", { name: /۶/ }).check();
    await this.page.getByRole("checkbox").check();
    await button.click();
    await expect(this.page).toHaveURL(/\/dashboard\?section=unpaid#case-[a-f0-9]{32}$/);
    return new URL(this.page.url()).hash.replace("#case-", "");
  }

  async installBankDouble() {
    // External bank only: all site, admin, authentication, quote and finance requests remain real.
    await this.page.route("https://payments.example.test/pay/*", route => {
      const attempt = new URL(route.request().url()).pathname.split("/").at(-1)!;
      return route.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><h1>درگاه آزمایشی؛ بدون انتقال وجه</h1><p>این صفحه فقط در تست وجود دارد.</p><a href="${apiOrigin}/__test/bank/${attempt}/paid">پرداخت موفق آزمایشی</a><a href="${apiOrigin}/__test/bank/${attempt}/failed">پرداخت ناموفق آزمایشی</a></html>` });
    });
  }

  async pay(outcome: "paid" | "failed") {
    await this.page.getByRole("button", { name: "ورود به درگاه و پرداخت پیش‌پرداخت" }).click();
    await expect(this.page.getByRole("heading", { name: "درگاه آزمایشی؛ بدون انتقال وجه" })).toBeVisible();
    const attempt = new URL(this.page.url()).pathname.split("/").at(-1)!;
    await this.page.getByRole("link", { name: outcome === "paid" ? "پرداخت موفق آزمایشی" : "پرداخت ناموفق آزمایشی", exact: true }).click();
    await expect(this.page).toHaveURL(/\/dashboard\?section=unpaid#case-/);
    return attempt;
  }

  async uploadCheque() {
    for (const [name, value] of Object.entries({ "نام صاحب چک": "صاحب چک آزمایشی", "کد ملی صاحب چک": "0012345679", "نام بانک": "بانک آزمایشی", "شناسه صیادی ۱۶ رقمی": "1234567890123456", "تاریخ چک": "2030-02-10", "نام ذی‌نفع": "مجموعه آزمایشی" })) {
      await this.page.getByLabel(name, { exact: true }).fill(value);
    }
    await this.page.getByLabel("تصویر چک یا PDF", { exact: false }).setInputFiles({ name: "test-cheque.png", mimeType: "image/png", buffer: cheque });
    await this.page.getByRole("button", { name: "ارسال برای بررسی مالی", exact: true }).click();
    await expect(this.page.getByRole("heading", { name: "چک شما در انتظار بررسی کارشناس است" })).toBeVisible();
  }

  async state(caseId: string) {
    const response = await this.page.request.get(`${apiOrigin}/__test/state/${caseId}`);
    expect(response.status()).toBe(200);
    return response.json() as Promise<{ state: string; months: number; total: number; down_payment: number; activated: boolean; today: string; first_due: string; cases: number; payments: number; verified_attempts: number; installments: { number: number; amount: number; paid: number; due: string }[]; guarantees: { id: string; revision: number; status: string }[] }>;
  }
}

export class FinanceReviewPage {
  constructor(readonly page: Page) {}

  async signIn(reviewer = false) {
    await this.page.goto("/admin/login");
    await this.page.getByLabel("نام کاربری", { exact: true }).fill(reviewer ? "flowreviewer" : "flowfinance");
    await this.page.getByLabel("رمز عبور", { exact: true }).fill(reviewer ? "Reviewer-flow-test-4689" : "Finance-flow-test-only-4689");
    await this.page.getByRole("button", { name: "ورود به پنل", exact: true }).click();
    await expect(this.page).toHaveURL(/\/admin$/);
  }

  async open(caseId: string) { await this.page.goto(`/admin/cases/${caseId}`); }

  async review(id: string, decision: "approved" | "correction") {
    const form = this.page.locator(`form[action="/admin/guarantees/${id}/review"]`);
    await form.getByLabel("نتیجه بررسی / دلیل قابل نمایش به مشتری").fill(decision === "correction" ? "تصویر آزمایشی خوانا نیست؛ دوباره ارسال کنید." : "تطبیق صیاد و دریافت اصل چک در محیط آزمایشی تأیید شد.");
    if (decision === "approved") {
      await form.getByLabel("مشخصات، مبلغ، ذی‌نفع و ثبت صیادی تطبیق داده شد").check();
      await form.getByLabel("اصل چک دریافت شده است").check();
    }
    await form.getByRole("button", { name: decision === "correction" ? "درخواست اصلاح" : "تأیید ضمانت و فعال‌سازی اقساط", exact: true }).click();
    await expect(this.page.getByRole("heading", { name: "پرواز تهران به کیش", exact: true })).toBeVisible();
  }

  async reviewViaApi(id: string, origin: string, original = true) {
    const csrf = await this.page.locator(`form[action="/admin/guarantees/${id}/review"] input[name="csrf"]`).inputValue();
    return this.page.request.post(`/admin/guarantees/${id}/review`, { headers: { Origin: origin, Accept: "application/json" },
      form: { csrf, decision: "approved", note: "کنترل آزمایشی مجوز و اصل چک", registry: "on", ...(original ? { original: "on" } : {}) }, maxRedirects: 0 });
  }
}

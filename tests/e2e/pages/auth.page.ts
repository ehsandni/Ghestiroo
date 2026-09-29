import { expect, type Page } from "@playwright/test";
import { smsCode } from "../helpers/sms";

export class AuthPage {
  constructor(private readonly page: Page) {}

  async openRegistration() {
    await this.page.goto("/register");
    await expect(this.page.getByRole("heading", { level: 1 })).toHaveText("حساب خودتان را بسازید.");
  }

  async openLogin() {
    await this.page.goto("/login");
    await expect(this.page.getByRole("heading", { level: 1 })).toHaveText("سفر بعدی از اینجا شروع می‌شود.");
  }

  async register(firstName: string, lastName: string, phone: string, email: string, password: string) {
    await this.page.getByLabel("نام", { exact: true }).fill(firstName);
    await this.page.getByLabel("نام خانوادگی").fill(lastName);
    await this.page.getByLabel("شماره موبایل").fill(phone);
    await this.page.getByLabel("آدرس ایمیل").fill(email);
    await this.page.locator('input[name="password"]').fill(password);
    await this.page.getByLabel("تکرار رمز عبور").fill(password);
    await this.page.getByRole("checkbox", { name: /قوانین استفاده/ }).check();
    await this.page.getByRole("button", { name: "ساخت حساب و دریافت کد" }).click();
    await expect(this.page.getByRole("heading", { name: "کد تأیید را وارد کنید" })).toBeVisible();
    await this.page.getByLabel("کد پیامک").fill(await smsCode("register", phone));
    await this.page.getByRole("button", { name: "تأیید و ادامه" }).click();
    await expect(this.page.getByRole("heading", { name: "حساب شما آماده است" })).toBeVisible();
    await this.page.getByRole("link", { name: "رفتن به حساب کاربری" }).click();
  }

  async login(identifier: string, password: string) {
    await this.page.getByLabel("ایمیل یا شماره موبایل").fill(identifier);
    await this.page.locator('input[name="password"]').fill(password);
    await this.page.getByRole("button", { name: "ورود به حساب" }).click();
  }
}

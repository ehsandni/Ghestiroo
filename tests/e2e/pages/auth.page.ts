import { expect, type Page } from "@playwright/test";

export class AuthPage {
  constructor(private readonly page: Page) {}

  async openRegistration() {
    await this.page.goto("/register");
    await expect(this.page.getByRole("heading", { level: 1 })).toHaveText("ساخت حساب");
  }

  async openLogin() {
    await this.page.goto("/login");
    await expect(this.page.getByRole("heading", { level: 1 })).toHaveText("ورود به حساب");
  }

  async register(firstName: string, lastName: string, email: string, phone: string, password: string) {
    await this.page.getByLabel("نام", { exact: true }).fill(firstName);
    await this.page.getByLabel("نام خانوادگی").fill(lastName);
    await this.page.getByLabel("شماره موبایل").fill(phone);
    await this.page.getByLabel("آدرس ایمیل").fill(email);
    await this.page.locator('input[name="password"]').fill(password);
    await this.page.getByLabel("تکرار رمز عبور").fill(password);
    await this.page.getByRole("checkbox").check();
    await this.page.getByRole("button", { name: "ساخت حساب" }).click();
  }

  async login(email: string, password: string) {
    await this.page.getByRole("button", { name: "با رمز عبور" }).click();
    await this.page.getByLabel("ایمیل یا شماره موبایل").fill(email);
    await this.page.locator('input[name="password"]').fill(password);
    await this.page.getByRole("button", { name: "ورود به حساب" }).click();
  }
}

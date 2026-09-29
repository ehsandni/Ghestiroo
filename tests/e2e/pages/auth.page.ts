import { expect, type Page } from "@playwright/test";

export class AuthPage {
  constructor(private readonly page: Page) {}

  async openRegistration() {
    await this.page.goto("/register");
    await expect(this.page.getByRole("heading", { level: 1 })).toHaveText("حساب قسطی روو را بساز");
  }

  async openLogin() {
    await this.page.goto("/login");
    await expect(this.page.getByRole("heading", { level: 1 })).toHaveText("ورود به قسطی روو");
  }

  async register(name: string, email: string, password: string) {
    await this.page.getByRole("textbox", { name: "نام و نام خانوادگی" }).fill(name);
    await this.page.getByRole("textbox", { name: "ایمیل" }).fill(email);
    await this.page.getByLabel("رمز عبور").fill(password);
    await this.page.getByRole("button", { name: "ساخت حساب" }).click();
  }

  async login(email: string, password: string) {
    await this.page.getByRole("textbox", { name: "ایمیل" }).fill(email);
    await this.page.getByLabel("رمز عبور").fill(password);
    await this.page.getByRole("button", { name: "ورود به حساب" }).click();
  }
}

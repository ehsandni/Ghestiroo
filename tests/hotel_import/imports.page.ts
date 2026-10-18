import { expect, type Page } from "@playwright/test";

export class HotelImportsPage {
  constructor(readonly page: Page) {}
  async login() {
    await this.page.goto("/admin/login");
    await this.page.getByLabel("نام کاربری").fill("importtest");
    await this.page.getByLabel("رمز عبور").fill("Import-test-only-password-9187");
    await this.page.getByRole("button", { name: "ورود به پنل" }).click();
    await this.page.goto("/admin/imports");
    await expect(this.page.getByRole("heading", { name: "ورود گروهی هتل‌ها" })).toBeVisible();
  }
  async preview(buffer: Buffer) {
    await this.page.getByLabel("فایل تکمیل‌شده هتل‌ها").setInputFiles({ name: "hotels.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer });
    await this.page.getByRole("button", { name: "بارگذاری و نمایش پیش‌نمایش" }).click();
    await expect(this.page.getByRole("heading", { name: "پیش‌نمایش هتل‌ها" })).toBeVisible();
  }
  async apply() {
    this.page.once("dialog", dialog => dialog.accept());
    await this.page.getByRole("button", { name: /تأیید و ثبت نهایی/ }).click();
    await expect(this.page.getByRole("heading", { name: "نتیجه ثبت هتل‌ها" })).toBeVisible();
  }
}

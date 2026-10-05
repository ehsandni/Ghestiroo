import { type Page } from "@playwright/test";

export class DashboardPage {
  constructor(readonly page: Page) {}
  get navigation() { return this.page.getByRole("navigation", { name: "بخش‌های داشبورد" }); }
  get guaranteeStep() { return this.page.getByRole("heading", { name: "۲. بارگذاری چک ضمانت" }); }
  get acceptContract() { return this.page.getByRole("button", { name: "پذیرش قرارداد و درخواست رزرو" }); }
  async openInstallments() {
    await this.navigation.getByRole("link", { name: "اقساط من", exact: true }).click();
  }
}

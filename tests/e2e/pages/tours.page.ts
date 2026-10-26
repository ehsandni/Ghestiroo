import { expect, type Page } from "@playwright/test";

export class ToursPage {
  constructor(private readonly page: Page) {}

  async openFirstTour() {
    await this.page.goto("/tours?results=1");
    await expect(this.page.getByRole("heading", { level: 1 })).toHaveText("تورهای داخلی و خارجی");
    await this.page.getByRole("button", { name: /^مشاهده تور / }).first().click();
  }

  async expectDetail() {
    const dialog = this.page.getByRole("dialog", { name: "آنتالیا؛ ساحل و اقامت" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("۱۲ قسط ماهانه");
    await dialog.getByRole("button", { name: "درخواست سفر و مشاوره" }).click();
    await expect(this.page.getByRole("dialog", { name: "برای ادامه وارد حساب شوید" })).toBeVisible();
    await expect(this.page).toHaveURL(/\/tours\?results=1$/);
  }
}

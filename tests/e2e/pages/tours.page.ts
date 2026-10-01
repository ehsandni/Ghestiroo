import { expect, type Page } from "@playwright/test";

export class ToursPage {
  constructor(private readonly page: Page) {}

  async openFirstTour() {
    await this.page.goto("/tours");
    await expect(this.page.getByRole("heading", { level: 1 })).toHaveText("تمام تور ها");
    await this.page.getByRole("link", { name: "جزئیات تور" }).first().click();
  }

  async expectDetail() {
    await expect(this.page).toHaveURL(/\/tours\/[^/]+$/);
    await expect(this.page.getByRole("heading", { level: 1 })).toBeVisible();
  }
}

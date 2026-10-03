import { expect, type Page } from "@playwright/test";

export class DashboardPage {
  constructor(readonly page: Page) {}
  get navigation() { return this.page.getByRole("navigation", { name: "بخش‌های داشبورد" }); }
  get count() { return this.page.getByRole("combobox", { name: "تعداد اقساط" }); }
  get checkboxes() { return this.page.getByRole("checkbox"); }
  get rings() { return this.page.getByRole("progressbar"); }
  get summary() { return this.page.getByRole("region", { name: "خلاصهٔ پرداخت نمونه" }); }
  get pay() { return this.page.getByRole("button", { name: "مرور پرداخت نمونه", exact: true }); }
  get dialog() { return this.page.getByRole("dialog", { name: "مرور پرداخت نمونه" }); }
  async openPreview() {
    await this.navigation.getByRole("link", { name: "اقساط من", exact: true }).click();
    await this.page.getByRole("button", { name: "دیدن نمونهٔ برنامهٔ اقساط" }).click();
    await expect(this.count).toHaveValue("1");
  }
  async expectSelection(count: number, total: string) {
    await expect(this.count).toHaveValue(String(count));
    await expect(this.summary).toContainText(total);
    for (let index = 0; index < await this.checkboxes.count(); index++) {
      if (index < count) await expect(this.checkboxes.nth(index)).toBeChecked();
      else await expect(this.checkboxes.nth(index)).not.toBeChecked();
    }
  }
  async cancel() { await this.dialog.getByRole("button", { name: "انصراف و بازگشت" }).click(); }
  async confirm() { await this.dialog.getByRole("button", { name: "شبیه‌سازی تأیید موفق" }).click(); }
}

import { expect, type Page } from "@playwright/test";
export class PaymentPage {
  constructor(readonly page: Page) {}
  get box() { return this.page.getByRole("group", { name: "روش پرداخت", exact: true }); }
  private remembered = "";
  get amount() { return this.page.getByRole("textbox", { name: "مبلغ پیش‌پرداخت", exact: true }).first(); }
  get depositCard() { return this.amount.locator("..").locator(".."); }
  async open(service: string) { await this.page.goto(`/${service}?scope=domestic&results=1`); await expect(this.box).toBeVisible(); }
  async chooseInstallments() { await this.box.getByRole("button", { name: "خرید اقساطی", exact: true }).click(); }
  async setDeposit() {
    const total = this.page.getByText(/^جمع کل اقساطی:/).first(); await expect(total).toBeVisible(); const previous = await total.innerText();
    await expect(this.amount).toBeVisible();
    await this.amount.fill("۱"); await expect(this.amount).toHaveAttribute("aria-invalid","true");
    await expect(this.depositCard.getByRole("alert")).toContainText("تومان");
    await expect(total).toHaveText(previous);
    await this.page.getByRole("button", {name:/حداکثر مجاز/}).first().click();
    await expect(this.amount).toHaveAttribute("aria-invalid","false");
    this.remembered = await this.amount.inputValue();
    await expect(total).not.toHaveText(previous);
    await expect(this.depositCard).not.toContainText("٪");
  }
  async chooseCash() { await this.box.getByRole("button", { name: "خرید نقدی", exact: true }).click(); await expect(this.amount).toBeHidden(); await expect(this.box).toContainText("بدون سود اقساط و چک ضمانت"); await expect(this.page.getByText(/^مبلغ نقدی:/).first()).toBeVisible(); }
  async expectPreserved() { await this.page.reload(); await expect(this.box.getByRole("button", { name: "خرید نقدی", exact: true })).toHaveAttribute("aria-pressed", "true"); await this.chooseInstallments(); await expect(this.amount).toHaveValue(this.remembered); }
  async expectMobileFit() { await this.page.setViewportSize({width:390,height:844}); await expect(this.box).toBeVisible(); const bounds = await this.box.boundingBox(); expect(bounds).not.toBeNull(); expect(bounds!.width).toBeLessThanOrEqual(390); }
}

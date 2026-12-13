import {chooseMobileStay} from "../../helpers/mobile-stay";
import { expect, type Page } from "@playwright/test";

export class HomePage {
  constructor(private readonly page: Page) {}

  async open() {
    await this.page.goto("/home");
    await expect(this.page.getByRole("heading", { level: 1 })).toHaveText("قسطی روو؛ انتخاب سفر و پرداخت اقساطی");
  }

  async searchHotels(scope: "domestic" | "international" = "international") {
    const search = this.page.getByRole("region", { name: "جست‌وجوی سفر" });
    await search.getByRole("group", { name: "محدودهٔ سفر", exact: true }).getByRole("button", { name: scope === "domestic" ? "داخلی" : "خارجی", exact: true }).click();
    await search.getByRole("tab", { name: "هتل" }).click();
    if(this.page.viewportSize()!.width<640){
      await chooseMobileStay(this.page,"2030-01-10","2030-01-13");
    } else for (const [label, value] of [["تاریخ ورود", "2030-01-10"], ["تاریخ خروج", "2030-01-13"]]) {
      await search.getByRole("button", { name: new RegExp(`^${label}:`) }).click();
      await this.page.getByRole("dialog", { name: label, exact: true }).getByLabel("ورود مستقیم تاریخ میلادی", { exact: true }).fill(value);
    }
    await search.getByRole("button", { name: /^جست‌وجوی (اقامت|هتل)$/ }).click();
  }
}

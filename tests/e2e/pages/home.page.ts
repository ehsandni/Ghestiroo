import { expect, type Page } from "@playwright/test";

export class HomePage {
  constructor(private readonly page: Page) {}

  async open() {
    await this.page.goto("/home");
    await expect(this.page.getByRole("heading", { level: 1 })).toHaveText("قسطی روو؛ انتخاب سفر و پرداخت اقساطی");
  }

  async searchHotels(destination: string) {
    const search = this.page.getByRole("region", { name: "جست‌وجوی سفر" });
    await search.getByRole("tab", { name: "هتل" }).click();
    await search.getByRole("textbox", { name: "مقصد" }).fill(destination);
    await search.getByRole("button", { name: /جست‌وجوی سفر/ }).click();
  }
}

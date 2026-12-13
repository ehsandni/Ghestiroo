import {expect,type Page} from "@playwright/test";
export class ToursPage {
  constructor(private readonly page:Page){}
  async openFirstTour(){
    await this.page.goto("/tours?results=1");
    await this.page.getByRole("button",{name:/^بازه‌های سفر /}).first().click();
  }
  async expectDetail(){
    const dialog=this.page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("link",{name:"مشاهدهٔ جزئیات تور ←"}).click();
    await expect(this.page).toHaveURL(/\/tours\/[^?]+/);
    await expect(this.page.getByRole("heading",{level:1})).toContainText("آنتالیا");
    await expect(this.page.getByRole("link",{name:"مشاوره درباره این تور"})).toHaveAttribute("href","/contact");
  }
}

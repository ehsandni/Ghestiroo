import {expect,type Locator,type Page} from "@playwright/test";
export class TourSearchPage {
  readonly panel:Locator;
  readonly destination:Locator;
  readonly submit:Locator;
  readonly dates:Locator;
  constructor(readonly page:Page){
    const phone=page.viewportSize()!.width<640;
    this.panel=page.getByRole("region",{name:"سفر بعدی‌ات را پیدا کن",exact:true});
    this.destination=this.panel.getByRole("button",{name:/^مقصد(?::|$)/});
    this.submit=this.panel.getByRole("button",{name:"جست‌وجوی تور",exact:true});
    this.dates=this.panel.getByRole("button",{name:phone?/^بازهٔ تاریخ سفر/:/^تاریخ رفت:/});
  }
  async flightAppearance(){
    await this.page.goto("/flights");
    const control=this.page.getByRole("region",{name:"مشاهده پروازها",exact:true}).getByRole("button",{name:/^مقصد(?::|$)/});
    await expect(control).toBeVisible();
    return {font:await control.evaluate(el=>getComputedStyle(el).fontFamily)};
  }
  async open(scope:"domestic"|"international"){
    await this.page.goto(`/tours?type=${scope}`);
    await expect(this.panel).toBeVisible();
    await expect(this.panel.getByRole("navigation",{name:"نوع تور",exact:true}).getByRole("link",{name:scope==="domestic"?"تور داخلی":"تور خارجی",exact:true})).toHaveAttribute("aria-current","page");
  }
  async expectFlightAppearance(reference:{font:string}){
    for(const control of [this.destination,this.submit]){
      await expect(control).toBeEnabled();
      const box=(await control.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x+box.width).toBeLessThanOrEqual(this.page.viewportSize()!.width);
      expect(await control.evaluate(el=>getComputedStyle(el).fontFamily)).toBe(reference.font);
    }
    await this.destination.focus(); await expect(this.destination).toBeFocused();
    expect(await this.destination.evaluate(el=>parseFloat(getComputedStyle(el).outlineWidth))).toBeGreaterThanOrEqual(1);
    expect(await this.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  async expectDatePopoverContained(){
    await this.dates.click();
    const dialog=this.page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const box=(await dialog.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x+box.width).toBeLessThanOrEqual(this.page.viewportSize()!.width);
    if(this.page.viewportSize()!.width>=640){
      await dialog.getByLabel("ورود مستقیم تاریخ میلادی",{exact:true}).fill("2030-04-01");
      await this.panel.getByRole("button",{name:/^تاریخ برگشت:/}).click();
      await expect(dialog.getByLabel("ورود مستقیم تاریخ میلادی",{exact:true})).toHaveAttribute("min","2030-04-01");
    }
    await this.page.keyboard.press("Escape");
    expect(await this.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  async screenshot(path:string){await this.panel.screenshot({path});}
}

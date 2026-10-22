import {expect,test} from "@playwright/test";
import {PaymentPage} from "./payment.page";

for(const service of ["flights","trains","buses"]){
  test(`${service}: spacious balanced layout and payment footer fit desktop and mobile`,async({page},info)=>{
    const purchase=new PaymentPage(page);
    await page.setViewportSize({width:1536,height:1000});
    await purchase.open(service);await purchase.chooseInstallments();
    const cards=page.locator("article").filter({has:page.locator("[data-ticket-payment]")});
    let pricedIndex=0;
    while(pricedIndex<await cards.count()&&!await cards.nth(pricedIndex).getByRole("textbox",{name:"مبلغ پیش‌پرداخت"}).count())pricedIndex++;
    const card=cards.nth(pricedIndex);
    await expect(card).toBeVisible();
    const footer=card.locator("[data-ticket-payment]"),journey=card.locator("[data-ticket-journey]");
    const sidebar=await purchase.box.boundingBox();expect(sidebar!.width).toBeGreaterThan(240);
    const bounds=await card.boundingBox(),outer=await purchase.box.locator("..").boundingBox();
    expect(Math.abs(outer!.x+outer!.width-(1536-bounds!.x))).toBeLessThan(50);
    for(const width of [1536,1024,768,390,360]){
      await page.setViewportSize({width,height:1000});
      await expect(footer).toBeVisible();
      const routeBox=await journey.boundingBox(),paymentBox=await footer.boundingBox();
      expect(paymentBox!.y).toBeGreaterThanOrEqual(routeBox!.y+routeBox!.height-1);
      const cardBox=await card.boundingBox();expect(paymentBox!.width).toBeGreaterThan(cardBox!.width-90);
      for(const payment of await cards.locator("[data-ticket-payment]").all()){
        const box=await payment.boundingBox();expect(box!.width).toBeGreaterThan(cardBox!.width-90);
      }
      expect(paymentBox!.x).toBeGreaterThanOrEqual(0);expect(paymentBox!.x+paymentBox!.width).toBeLessThanOrEqual(width);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
      if(width===1536||width===390)await card.screenshot({path:info.outputPath(`${service}-${width}.png`)});
    }
    await purchase.chooseCash();await expect(footer.getByRole("textbox",{name:"مبلغ پیش‌پرداخت"})).toHaveCount(0);
    await expect(footer.getByRole("button")).toBeVisible();
  });
}

test("airline and time checkboxes support multiple choices and stay scoped",async({page})=>{
  const purchase=new PaymentPage(page);await purchase.open("flights");
  const airlines=page.getByRole("group",{name:"شرکت هواپیمایی",exact:true});
  await expect(airlines.getByRole("checkbox",{name:"ایرلاین خارجی ج"})).toHaveCount(0);
  await airlines.getByRole("checkbox",{name:"ایرلاین داخلی الف"}).check();
  await expect(page.locator("article[data-highlighted], article").filter({has:page.locator("[data-ticket-payment]")})).toHaveCount(1);
  await airlines.getByRole("checkbox",{name:"ایرلاین داخلی ب"}).check();
  await expect(page.locator("article").filter({has:page.locator("[data-ticket-payment]")})).toHaveCount(2);
  const times=page.getByRole("group",{name:"ساعت حرکت",exact:true});
  await times.getByRole("checkbox",{name:"صبح · ۰۶ تا ۱۲"}).check();
  await expect(page.locator("article").filter({has:page.locator("[data-ticket-payment]")})).toHaveCount(1);
  await times.getByRole("checkbox",{name:"بعدازظهر · ۱۲ تا ۱۸"}).check();
  await expect(page.locator("article").filter({has:page.locator("[data-ticket-payment]")})).toHaveCount(2);
  await page.getByRole("button",{name:"پرواز خارجی",exact:true}).click();
  await expect(airlines.getByRole("checkbox",{name:"ایرلاین خارجی ج"})).toBeVisible();
  await expect(airlines.getByRole("checkbox",{name:/ایرلاین داخلی/})).toHaveCount(0);
});

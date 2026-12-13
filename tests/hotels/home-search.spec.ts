import {expect,test} from "@playwright/test";
import {HotelSearchPopups} from "./search-popups.page";
import {chooseMobileStay} from "../helpers/mobile-stay";
import {homeSearchQuery} from "../home-inline-search";

test("mobile hotel search preserves its destination, stay and individual rooms across service changes",async({page})=>{
  await page.setViewportSize({width:390,height:1000});
  await page.goto("/home");
  const home=page.getByRole("region",{name:"جست‌وجوی سفر",exact:true});
  const search=new HotelSearchPopups(page);
  await home.getByRole("tab",{name:"هتل",exact:true}).click();
  await search.destination.click();
  await search.chooseDestination("استانبول","شهرها");
  await chooseMobileStay(page,"2030-01-10","2030-01-13");
  await search.guests.click();
  await search.counter("افزایش","اتاق").click();
  await search.dialog.getByRole("button",{name:"افزایش بزرگسال اتاق 2",exact:true}).click();
  await search.confirmGuests();
  await home.getByRole("tab",{name:"تور",exact:true}).click();
  await home.getByRole("tab",{name:"هتل",exact:true}).click();
  await search.expectDestination("استانبول");
  await search.expectDate("تاریخ ورود","2030-01-10");
  await expect(search.guests).toContainText("۴ مهمان، ۲ اتاق");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await search.submit();
  const query=await homeSearchQuery(page);
  for(const [key,value] of Object.entries({scope:"international",destination:"city:استانبول",date:"2030-01-10",until:"2030-01-13",travelers:"4",rooms:"2",months:"6"})) expect(query.get(key)).toBe(value);
  await expect(page.getByRole("article",{name:"هتل بسفر استانبول",exact:true})).toBeVisible();
});

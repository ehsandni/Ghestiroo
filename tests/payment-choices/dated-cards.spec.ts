import {expect,test} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("dated tariffs are immediately selectable, balanced and recalculate across months",async({page},info)=>{
  await page.setViewportSize({width:1536,height:1100});
  await page.goto("/tours/dated-cards");
  const standard=page.locator("article").filter({has:page.getByText("Standard",{exact:true})});
  const deluxe=page.locator("article").filter({has:page.getByText("Deluxe",{exact:true})});
  const summary=page.getByRole("complementary",{name:"خلاصه قیمت و پرداخت تور"});
  await expect(standard.getByRole("button",{name:"افزایش بزرگسال در اتاق دوتخته",exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"انتخاب این هتل و ادامه"})).toHaveCount(0);
  await expect(standard).toContainText("€۳۴۸");
  await expect(deluxe).toContainText("$۴۰۰");
  await expect(standard).toContainText("۴٬۹۹۰٬۰۰۰ تومان");
  await standard.getByRole("button",{name:"افزایش بزرگسال در اتاق دوتخته",exact:true}).click();
  const final=summary.locator("[data-tour-final-price]");
  await expect(final).toContainText("مبلغ نهایی خرید اقساطی");
  await expect(final).not.toHaveText(/محاسبه/);
  await summary.getByRole("checkbox").check();
  const previous=await final.innerText();
  await summary.getByRole("button",{name:"۶ ماه",exact:true}).click();
  await expect(final).not.toHaveText(previous);
  await expect(summary.getByRole("checkbox")).not.toBeChecked();
  await expect(final).toContainText("۶ قسط");
  await expect(summary).not.toContainText("نرخ تبدیل");
  await expect(summary).not.toContainText("پس از تأیید ظرفیت، نرخ روز ارز");
  await deluxe.getByRole("button",{name:"افزایش بزرگسال در اتاق دوتخته",exact:true}).click();
  await expect(page).toHaveURL(/hotel=cards-usd/);
  await expect(summary).toContainText("$۴۰۰");
  for(const width of [1536,1024,768,390,360]){
    await page.setViewportSize({width,height:1100});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
    if(width===1536||width===390)await standard.screenshot({path:info.outputPath(`tour-cards-${width}.png`)});
  }
  await summary.getByRole("button",{name:"خرید نقدی",exact:true}).click();
  await expect(final).toContainText("مبلغ نهایی خرید نقدی");
  expect((await new AxeBuilder({page}).include("main").withTags(["wcag2a","wcag2aa"]).analyze()).violations).toEqual([]);
});

test("admin dated tariff preview updates amounts when the month changes",async({page})=>{
  await page.goto("http://127.0.0.1:34169/admin/login");
  await page.getByLabel("نام کاربری",{exact:true}).fill("paymentpreview");
  await page.getByLabel("رمز عبور",{exact:true}).fill("Payment-test-only-password-9876");
  await page.getByRole("button",{name:/ورود/}).click();
  await expect.poll(()=>new URL(page.url()).pathname).toBe('/admin');
  await page.goto("http://127.0.0.1:34169/admin/catalog/tours?edit=dated-cards#editor-pricing");
  const section=page.locator("#editor-pricing"),total=section.locator("[data-preview-total]");
  await section.getByLabel("نرخ اتاق برای پیش‌نمایش").selectOption("cards-eur");
  await expect(total).toContainText("تومان");
  const old=await total.innerText();
  await section.getByLabel("ماه‌های اقساط برای پیش‌نمایش").selectOption("6");
  await expect(total).not.toHaveText(old);
  await expect(section.locator("[data-preview-months]")).toContainText("۶ قسط");
});

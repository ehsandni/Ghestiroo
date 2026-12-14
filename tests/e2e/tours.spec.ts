import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("tour scopes and hotel filtering survive reload and browser history", async ({ page }) => {
  await page.goto("/tours?results=1");
  const cards = page.locator("#tour-results article");
  await expect(cards).toHaveCount(3);
  await page.goto("/tours?type=domestic&results=1");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("تومان");
  await page.goBack();
  await expect(cards).toHaveCount(3);
  await page.goto("/tours?type=international&stars=4&results=1");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("استانبول");
  await page.reload();
  await expect(cards).toHaveCount(1);
  await page.goto("/tours?type=international&results=1");
  await expect(cards).toHaveCount(2);
});

test("mixed currencies suppress incomparable price sorting and unknown destinations are empty", async ({ page }) => {
  await page.goto("/tours?type=international&sort=monthly");
  const sorts = page.getByRole("group", { name: "مرتب‌سازی تورها" });
  await expect(sorts.getByRole("button")).toHaveCount(1);
  await expect(sorts.getByRole("button", { name: "نزدیک‌ترین تاریخ" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#tour-results article")).toHaveCount(2);
  await page.goto("/tours?destination=ناموجود");
  await expect(page.getByText("توری برای این انتخاب پیدا نشد.", { exact: true })).toBeVisible();
  await expect(page.locator("#tour-results article")).toHaveCount(0);
});

test("tour search commits travelers and advanced hotel choices to the results URL", async ({ page }) => {
  await page.goto("/tours?type=international");
  await page.getByRole("button", { name: /^مقصد(?::|$)/ }).click();
  await page.getByLabel("جست‌وجوی مقصد").fill("استانبول");
  await page.getByRole("dialog").getByRole("button", { name: "استانبول", exact: true }).click();
  await page.getByRole("button", { name: /^تعداد مسافر(?::|$)/ }).click();
  for (let i=0;i<3;i++) await page.getByRole("button", { name: "افزایش تعداد بزرگسال" }).click();
  await page.getByRole("button", { name: "تأیید مسافران" }).click();
  await page.locator("summary").filter({hasText:"فیلترهای بیشتر"}).click();
  await page.getByRole("button", {name:/^خدمات هتل:/}).click();
  await page.getByRole("dialog").getByRole("button", {name:"صبحانه",exact:true}).click();
  await page.getByLabel("فقط تورهای با قیمت مشخص").check();
  await page.getByRole("button", {name:"جست‌وجوی تور",exact:true}).click();
  await expect(page.locator("#tour-results article")).toHaveCount(1);
  const query=new URL(page.url()).searchParams;
  expect(query.get("travelers")).toBe("4");
  expect(query.get("board")).toBe("BB");
  expect(query.get("priced")).toBe("1");
  await page.reload();
  await expect(page.locator("#tour-results article")).toHaveCount(1);
});

test("departure calendars clear a stale return date and restore keyboard focus", async ({page})=>{
  await page.goto("/tours");
  const departure=page.getByRole("button",{name:/^تاریخ رفت(?::|$)/});
  const inbound=page.getByRole("button",{name:/^تاریخ برگشت(?::|$)/});
  await departure.click();
  await page.getByRole("dialog",{name:"تاریخ رفت",exact:true}).getByLabel("ورود مستقیم تاریخ میلادی",{exact:true}).fill("2030-04-01");
  await expect(departure).toBeFocused();
  await inbound.click();
  await page.getByRole("dialog",{name:"تاریخ برگشت",exact:true}).getByLabel("ورود مستقیم تاریخ میلادی",{exact:true}).fill("2030-04-15");
  await departure.click();
  await page.getByRole("dialog",{name:"تاریخ رفت",exact:true}).getByLabel("ورود مستقیم تاریخ میلادی",{exact:true}).fill("2030-05-01");
  await expect(page.locator('input[name="until"]')).toHaveValue("");
  await inbound.click();
  await expect(page.getByRole("dialog",{name:"تاریخ برگشت",exact:true}).getByLabel("ورود مستقیم تاریخ میلادی",{exact:true})).toHaveAttribute("min","2030-05-01");
  await page.keyboard.press("Escape");
  await expect(inbound).toBeFocused();
  await page.getByRole("button",{name:"جست‌وجوی تور",exact:true}).click();
  await expect(page).toHaveURL(/date=2030-05-01/);
});

test("search remains a GET form without JavaScript",async({browser,baseURL})=>{
  const context=await browser.newContext({javaScriptEnabled:false,baseURL});
  const page=await context.newPage();
  await page.goto("/tours?type=domestic");
  await page.getByLabel("مقصد",{exact:true}).fill("کیش");
  await page.getByLabel("تعداد مسافر",{exact:true}).selectOption("3");
  await page.getByRole("button",{name:"جست‌وجوی تور",exact:true}).click();
  await expect(page.locator("#tour-results article")).toHaveCount(1);
  expect(new URL(page.url()).searchParams.get("travelers")).toBe("3");
  await context.close();
});

for(const width of [1440,1024,768,390,360]){
  test(`tour results and travel-period controls are accessible at ${width}px`,async({page},testInfo)=>{
    await page.setViewportSize({width,height:900});
    await page.goto("/tours?results=1");
    await expect(page.locator("#tour-results article")).toHaveCount(3);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const opener=width<640 ? page.locator('summary[aria-label^="بازه‌های سفر"]').first() : page.getByRole("button",{name:/^بازه‌های سفر /}).first();
    await opener.focus(); await opener.press("Enter");
    if(width<640){
      await expect(page.locator("details[open]")).toBeVisible();
      await expect(page.locator("details[open]").getByRole("link")).toHaveAttribute("href",/\/tours\//);
      await opener.press("Enter");
      const search=page.getByRole("form",{name:"جست‌وجوی تور",exact:true});
      await expect(search).toBeVisible();
      await expect(search.getByRole("button",{name:"جست‌وجوی تور",exact:true})).toBeVisible();
      const destination=search.getByRole("button",{name:/^مقصد(?::|$)/});
      await destination.focus();
      await destination.press("Enter");
      await expect(page.getByRole("dialog",{name:"مقصد",exact:true})).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog",{name:"مقصد",exact:true})).not.toBeVisible();
      await expect(destination).toBeFocused();
    }else{
      const dialog=page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("link")).toHaveAttribute("href",/\/tours\//);
      await page.keyboard.press("Escape");
      await expect(dialog).not.toBeVisible();
      await expect(opener).toBeFocused();
    }
    if(width===1440||width===360){
      expect((await new AxeBuilder({page}).include("main").withTags(["wcag2a","wcag2aa","wcag21aa"]).analyze()).violations).toEqual([]);
    }
    await page.screenshot({path:testInfo.outputPath(`tours-${width}.png`),fullPage:true});
  });
}

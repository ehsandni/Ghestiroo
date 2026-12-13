import {expect,test} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("tour selections open bounded popovers and restore keyboard focus",async({page})=>{
  await page.goto("/tours");
  await page.locator("summary").filter({hasText:"فیلترهای بیشتر"}).click();
  for(const label of ["مقصد","تاریخ رفت","تعداد مسافر","مبدأ","درجه هتل","خدمات هتل","مدت سفر","شیوه سفر"]){
    const trigger=page.getByRole("button",{name:new RegExp("^"+label+":")});
    await trigger.focus(); await trigger.press("Enter");
    const dialog=page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const box=(await dialog.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x+box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await page.keyboard.press("Escape"); await expect(dialog).toHaveCount(0); await expect(trigger).toBeFocused();
  }
});

test("destination accepts normalized Persian search, free text and backdrop dismissal",async({page})=>{
  await page.goto("/tours?type=domestic");
  const trigger=page.getByRole("button",{name:/^مقصد:/});
  await trigger.click(); const query=page.getByLabel("جست‌وجوی مقصد",{exact:true});
  await expect(query).toBeFocused(); await query.fill("كيش");
  await expect(page.getByRole("dialog").getByRole("button",{name:"کیش",exact:true})).toBeVisible();
  await query.fill("سفر دلخواه"); await query.press("Enter");
  await expect(trigger).toContainText("سفر دلخواه"); await trigger.click();
  await page.mouse.click(4,4); await expect(page.getByRole("dialog")).toHaveCount(0);
  await trigger.focus();
  await expect(trigger).toBeFocused();
  await page.getByRole("button",{name:"جست‌وجوی تور",exact:true}).click();
  await expect(page).toHaveURL(url=>url.searchParams.get("destination")==="سفر دلخواه");
});

test("travelers enforce one to nine and Escape cancels draft changes",async({page})=>{
  await page.goto("/tours"); const trigger=page.getByRole("button",{name:/^تعداد مسافر:/});
  await trigger.click(); await expect(page.getByRole("button",{name:"کاهش تعداد بزرگسال",exact:true})).toBeDisabled();
  for(let i=0;i<8;i++) await page.getByRole("button",{name:"افزایش تعداد بزرگسال",exact:true}).click();
  await expect(page.getByRole("button",{name:"افزایش تعداد بزرگسال",exact:true})).toBeDisabled();
  await page.keyboard.press("Escape"); await expect(trigger).toContainText("۱ نفر");
  await trigger.click(); await page.getByRole("button",{name:"افزایش تعداد بزرگسال",exact:true}).click();
  await page.getByRole("button",{name:"تأیید مسافران",exact:true}).click(); await expect(trigger).toContainText("۲ نفر");
});

test("hotel grade persists through search and reload and clears with a new scope",async({page})=>{
  await page.goto("/tours?type=international");
  await page.locator("summary").filter({hasText:"فیلترهای بیشتر"}).click();
  await page.getByRole("button",{name:/^درجه هتل:/}).click();
  await page.getByRole("dialog").getByRole("button",{name:"۵ ستاره",exact:true}).click();
  await page.getByRole("button",{name:"جست‌وجوی تور",exact:true}).click();
  await expect(page.locator("#tour-results article")).toHaveCount(1);
  expect(new URL(page.url()).searchParams.get("stars")).toBe("5");
  await page.reload(); await expect(page.locator("#tour-results article")).toHaveCount(1);
  await page.goto("/tours");
  await page.getByRole("navigation",{name:"نوع تور",exact:true}).getByRole("link",{name:"تور داخلی",exact:true}).click();
  expect(new URL(page.url()).searchParams.has("stars")).toBe(false);
});

test("calendar crosses Persian years, commits with Enter and rejects past dates",async({page})=>{
  await page.goto("/tours"); const trigger=page.getByRole("button",{name:/^تاریخ رفت:/});
  await trigger.click(); const dialog=page.getByRole("dialog");
  const month=dialog.getByRole("combobox",{name:"انتخاب ماه",exact:true});
  await month.selectOption(String(1408*12+11));
  await dialog.getByRole("button",{name:"ماه بعد",exact:true}).click();
  await expect(month).toHaveValue(String(1409*12));
  const day=dialog.getByRole("button",{name:"۱۲ فروردین ۱۴۰۹",exact:true});
  await day.focus(); await day.press("Enter"); await expect(trigger).toBeFocused();
  await expect(page.locator('input[name="date"]')).toHaveValue("2030-04-01");
  await trigger.click(); await dialog.getByLabel("ورود مستقیم تاریخ میلادی",{exact:true}).fill("2020-01-01");
  await expect(dialog.getByRole("alert")).toBeVisible();
});

for(const width of [360,1440]) test(`tour location, calendar and party dialogs are accessible at ${width}px`,async({page},info)=>{
  await page.setViewportSize({width,height:800}); await page.goto("/tours");
  const triggers=width<640?[/^مقصد(?::|$)/,/^بازهٔ تاریخ سفر/,/^اتاق‌ها و مسافران:/]:[/^مقصد:/,/^تاریخ رفت:/,/^تعداد مسافر:/];
  for(const name of triggers){
    const trigger=page.getByRole("button",{name}); await trigger.click();
    const dialog=page.getByRole("dialog"); await expect(dialog).toBeVisible(); const box=(await dialog.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x+box.width).toBeLessThanOrEqual(width);
    await expect.poll(async()=>{ const settled=(await dialog.boundingBox())!; return settled.y+settled.height; }).toBeLessThanOrEqual(800);
    expect((await new AxeBuilder({page}).include('dialog[open], [role="dialog"]').withTags(["wcag2a","wcag2aa","wcag21aa"]).analyze()).violations).toEqual([]);
    await page.screenshot({path:info.outputPath(`popover-${triggers.indexOf(name)}.png`)});
    await page.keyboard.press("Escape"); await expect(trigger).toBeFocused();
  }
});

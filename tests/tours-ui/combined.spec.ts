import { test, expect } from "@playwright/test";
import { TourAdminPage } from "./tour-detail.page";

test.skip(process.env.TEST_COMBINED_TOURS !== "1", "Requires the opt-in disposable combined tour fixture.");

test("combined hotels share one passenger selector and one total; each hotel opens its own details",async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/tours/tour-combined');
  await expect(page.getByRole('heading',{level:1,name:'تور آزمایشی هتل‌های ترکیبی'})).toBeVisible();
  await expect(page).toHaveURL(/departure=D1/);
  const party=page.getByRole('group',{name:'تعداد مسافران پکیج ترکیبی',exact:true});
  await expect(party).toHaveCount(1);
  await expect(page.getByText('آنتالیا · ۳ شب',{exact:true})).toBeVisible();
  await expect(page.getByText('پوکت · ۴ شب',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'ⓘ اطلاعات کامل، قوانین و تصاویر هتل',exact:true}).nth(1).click();
  const dialog=page.getByRole('dialog');
  await expect(dialog.getByRole('heading',{level:2})).toHaveText('Lagoon Singapore');
  await expect(dialog.getByText('اطلاعات اختصاصی هتل دوم پکیج',{exact:true})).toBeVisible();
  await dialog.getByRole('button',{name:'بستن اطلاعات هتل'}).click();
  await party.getByRole('button',{name:'افزایش بزرگسال در اتاق دوتخته',exact:true}).click();
  const summary=page.getByRole('complementary',{name:'خلاصه قیمت و پرداخت تور'});
  await expect(summary).toContainText('۹۵٬۰۰۰٬۰۰۰');
  await summary.getByRole('button',{name:'خرید نقدی',exact:true}).click();
  await expect(summary.locator('[data-tour-final-price]')).toContainText('۹۵٬۰۰۰٬۰۰۰');
  await party.getByRole('button',{name:'افزایش بزرگسال در اتاق دوتخته',exact:true}).click();
  await expect(summary.locator('[data-tour-final-price]')).toContainText('۱۹۰٬۰۰۰٬۰۰۰');
  await page.getByRole('heading',{name:'هتل‌ها و قیمت این نوبت'}).scrollIntoViewIfNeeded();
  await page.screenshot({path:'test-results/tours-cms/combined-desktop.png'});
  await page.setViewportSize({width:390,height:844});
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.getByText('پکیج ترکیبی · ۲ اقامت',{exact:true}).scrollIntoViewIfNeeded();
  await page.screenshot({path:'test-results/tours-cms/combined-mobile.png'});
  expect(errors).toEqual([]);
});

test("combined Excel mode keeps the selected tour and file after an empty-template error",async({page})=>{
  await new TourAdminPage(page).login();
  await page.goto('http://127.0.0.1:3151/admin/imports?tour=tour-combined',{waitUntil:'domcontentloaded'});
  await page.getByRole('radio',{name:'هتل‌های ترکیبی با قیمت مشترک',exact:true}).check();
  await expect(page.getByText('یک پکیج، چند اقامت، یک قیمت',{exact:true})).toBeVisible();
  await page.locator('#tour-price-import input[type="file"]').setInputFiles('services/admin/assets/tour-combined-hotels-template.xlsx');
  await page.getByRole('button',{name:'بررسی قیمت‌ها',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('قالب ترکیبی خالی است');
  await expect(page.locator('#tour-price-import select[name="tour_id"]')).toHaveValue('tour-combined');
  await expect(page.getByRole('radio',{name:'هتل‌های ترکیبی با قیمت مشترک',exact:true})).toBeChecked();
  await expect.poll(()=>page.locator('#tour-price-import input[type="file"]').evaluate((input:HTMLInputElement)=>input.files?.length)).toBe(1);
  await page.screenshot({path:'test-results/tours-cms/combined-admin.png',fullPage:true});
});

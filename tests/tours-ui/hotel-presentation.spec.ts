import { expect, test } from "@playwright/test";
test.skip(process.env.TEST_COMBINED_TOURS !== "1", "Disposable combined tour fixture required");

test("one hotel details entry point keeps preview on failure and loads full details on retry", async ({page}) => {
  let fail = true;
  await page.route("**/api/hotels/*/details", async route => {
    if(fail) await route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({detail:"upstream unavailable"})});
    else await route.continue();
  });
  await page.goto("/tours/tour-combined");
  await expect(page.getByRole("button",{name:"مشاهده جزئیات",exact:true})).toHaveCount(0);
  const trigger=page.getByRole("button",{name:"ⓘ اطلاعات کامل، قوانین و تصاویر هتل",exact:true}).nth(1);
  await trigger.click();
  const dialog=page.getByRole("dialog");
  await expect(dialog.getByRole("heading",{level:2})).toHaveText("Lagoon Singapore");
  await expect(dialog.getByText(/اطلاعات موجود در تور نمایش داده می‌شود/)).toBeVisible();
  await expect(dialog.getByRole("img")).not.toHaveCount(0);
  fail=false;
  await dialog.getByRole("button",{name:"دریافت دوباره اطلاعات کامل"}).click();
  await expect(dialog.getByText("اطلاعات اختصاصی هتل دوم پکیج",{exact:true})).toBeVisible();
  await expect(dialog.getByRole("button",{name:"دریافت دوباره اطلاعات کامل"})).toHaveCount(0);
  await dialog.getByRole("button",{name:"بستن اطلاعات هتل"}).click();
  await expect(trigger).toBeFocused();
});

test("coverflow stays bounded for small and large galleries, wraps, and supports keyboard", async ({page},info) => {
  await page.goto("/tours/tour-combined");
  const galleries=page.getByRole("group",{name:/گالری تصاویر/});
  await expect(galleries).toHaveCount(2);
  for(const width of [1440,768,390]) {
    await page.setViewportSize({width,height:1000});
    for(const gallery of await galleries.all()) {
      const box=await gallery.boundingBox();
      expect(box?.height).toBeLessThanOrEqual(80);
      expect(box?.width).toBeGreaterThan(80);
      for(const button of await gallery.getByRole("button").all()) {
        const child=await button.boundingBox();
        expect(child!.x).toBeGreaterThanOrEqual(box!.x-1);
        expect(child!.x+child!.width).toBeLessThanOrEqual(box!.x+box!.width+1);
      }
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  const next=page.getByRole("button",{name:/تصویر بعدی/}).first();
  for(let i=0;i<4;i++)await next.click();
  await expect(galleries.first().getByRole("button",{name:/انتخاب تصویر ۱ /})).toHaveAttribute("aria-pressed","true");
  const second=galleries.first().getByRole("button",{name:/انتخاب تصویر ۲ /});
  await second.focus();await page.keyboard.press("Enter");
  await expect(second).toHaveAttribute("aria-pressed","true");
  await page.setViewportSize({width:1440,height:1000});
  await galleries.first().scrollIntoViewIfNeeded();
  await page.screenshot({path:info.outputPath("coverflow-desktop.png")});
});

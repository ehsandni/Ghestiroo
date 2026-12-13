import {expect,type Page} from "@playwright/test";
export async function chooseMobileJourney(page:Page,start:string,end?:string){
  await page.getByRole("button",{name:/^تاریخ رفت/}).click();
  const dialog=page.getByRole("dialog",{name:"انتخاب تاریخ سفر",exact:true});
  await dialog.getByRole("button",{name:"میلادی",exact:true}).click();
  for(const iso of [start,...(end?[end]:[])]){
    const [year,month]=iso.split("-");
    await dialog.getByRole("combobox",{name:"سال",exact:true}).selectOption(year);
    await dialog.getByRole("combobox",{name:"ماه",exact:true}).selectOption(String(Number(month)));
    await dialog.locator(`button[data-day="${iso}"]`).click();
  }
  await dialog.getByRole("button",{name:/^تأیید /}).click();
  await expect(dialog).toHaveCount(0);
  const party=page.getByRole("dialog",{name:"تعداد مسافران",exact:true});
  await expect(party).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(party).toHaveCount(0);
}

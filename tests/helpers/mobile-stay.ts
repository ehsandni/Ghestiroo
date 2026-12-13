import {expect,type Page} from "@playwright/test";
export async function chooseMobileStay(page:Page,start:string,end:string){
  const dialog=page.getByRole("dialog",{name:"انتخاب تاریخ اقامت",exact:true});
  if(!await dialog.count()) await page.getByRole("button",{name:/^تاریخ ورود و خروج/}).click();
  await dialog.getByRole("button",{name:"میلادی",exact:true}).click();
  for(const iso of [start,end]){
    const [year,month]=iso.split("-");
    await dialog.getByRole("combobox",{name:"سال",exact:true}).selectOption(year);
    await dialog.getByRole("combobox",{name:"ماه",exact:true}).selectOption(String(Number(month)));
    await dialog.locator(`button[data-day="${iso}"]`).click();
  }
  await dialog.getByRole("button",{name:"تأیید ورود و خروج",exact:true}).click();
  await expect(dialog).toHaveCount(0);
  const guests=page.getByRole("dialog",{name:"مهمانان و اتاق‌ها",exact:true});
  await expect(guests).toBeVisible();
  await guests.getByRole("button",{name:/^تأیید (انتخاب‌ها|مهمانان و اتاق‌ها)$/}).click();
  await expect(guests).toHaveCount(0);
}

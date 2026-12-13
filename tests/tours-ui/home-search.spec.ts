import { expect, test } from "@playwright/test";

test("home retains each scope draft and hands tour filters to the tour page", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/home");
  const search = page.getByRole("region", { name: "جست‌وجوی سفر", exact: true });
  const scope = search.getByRole("group", { name: "محدودهٔ سفر", exact: true });
  const form = page.getByRole("form", { name: "جست‌وجوی تور خارجی", exact: true });
  const dialog = page.getByRole("dialog");
  await search.getByRole("tab", { name: "تور", exact: true }).click();
  await form.getByRole("combobox",{name:"مقصد",exact:true}).fill("استانبول");
  await form.getByRole("option",{name:"استانبول",exact:true}).click();
  for(const [label,date] of [["تاریخ رفت","2030-01-10"],["تاریخ برگشت","2030-01-13"]]){
    await form.getByRole("button",{name:new RegExp("^"+label+":")}).click();
    await dialog.getByLabel("ورود مستقیم تاریخ میلادی",{exact:true}).fill(date);
  }
  await form.getByRole("button", { name: /^تعداد مسافر(?::|$)/ }).click();
  await dialog.getByRole("button", { name: "افزایش تعداد بزرگسال", exact: true }).click();
  await dialog.getByRole("button", { name: "تأیید مسافران", exact: true }).click();
  await scope.getByRole("button", { name: "داخلی", exact: true }).click();
  const domestic = page.getByRole("form", { name: "جست‌وجوی تور داخلی", exact: true });
  await domestic.getByRole("combobox",{name:"مقصد",exact:true}).fill("کیش");
  await expect(domestic.getByRole("option",{name:"استانبول",exact:true})).toHaveCount(0);
  await domestic.getByRole("option",{name:"کیش",exact:true}).click();
  await search.getByRole("tab", { name: "هتل", exact: true }).click();
  await search.getByRole("tab", { name: "تور", exact: true }).click();
  await expect(domestic.getByRole("combobox", { name: "مقصد",exact:true })).toHaveValue("کیش");
  await scope.getByRole("button", { name: "خارجی", exact: true }).click();
  await expect(form.getByRole("combobox", { name: "مقصد",exact:true })).toHaveValue("استانبول");
  await expect(form.getByRole("button", { name: /^تعداد مسافر(?::|$)/ })).toContainText("۲ نفر");
  await expect(page).toHaveURL(/\/home$/);
  await form.getByRole("button", { name: "جست‌وجوی تور", exact: true }).click();
  await expect(page).toHaveURL(url => url.pathname === "/tours" && url.searchParams.get("destination") === "استانبول");
  const query = new URL(page.url()).searchParams;
  for (const [key, value] of Object.entries({ destination: "استانبول", type: "international", date: "2030-01-10", until: "2030-01-13", travelers: "2" })) expect(query.get(key)).toBe(value);
});

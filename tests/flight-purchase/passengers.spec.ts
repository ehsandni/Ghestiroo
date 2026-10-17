import { expect, test } from "@playwright/test";
import { FinanceReviewPage, FlightPurchasePage } from "./flow.page";

const scan = { name: "test-person-document.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jL1sAAAAASUVORK5CYII=", "base64") };
const people = [
  { first: "علی", last: "مسافر اول", id: "1234567891", gender: "male" },
  { first: "سارا", last: "مسافر دوم", id: "0123456789", gender: "female" },
];

test("account holder buys for two different travelers and both panels retain their details and individual issued tickets", async ({ page, browser, baseURL }) => {
  const customer = new FlightPurchasePage(page);
  await customer.signIn(baseURL!);
  await customer.installBankDouble();
  await page.goto("/flights?scope=domestic");
  await page.getByRole("button", { name: "انتخاب پرواز", exact: true }).click();
  await page.getByRole("button", { name: "افزایش تعداد بزرگسال", exact: true }).click();
  await page.getByRole("button", { name: /ادامه و تکمیل اطلاعات مسافران/ }).click();
  const fields = page.getByRole("group", { name: /مسافر.*بزرگسال/ });
  await expect(fields).toHaveCount(2);
  for (const [i, person] of people.entries()) {
    const group = fields.nth(i);
    await group.getByRole("textbox", { name: "نام", exact: true }).fill(person.first);
    await group.getByRole("textbox", { name: "نام خانوادگی", exact: true }).fill(person.last);
    await group.getByRole("combobox", { name: "جنسیت", exact: true }).selectOption(person.gender);
    await group.getByLabel("تاریخ تولد (میلادی)", { exact: true }).fill("1990-01-01");
    await group.getByLabel("کد ملی", { exact: true }).fill(person.id);
  }
  await page.getByRole("checkbox").check();
  await customer.continueToCheckout();
  const caseId = await customer.confirm();
  const caseView = page.locator(`#case-${caseId}`);
  for (const person of people) await expect(caseView.getByRole("heading", { name: new RegExp(`${person.first} ${person.last}`) })).toBeVisible();
  await expect(caseView.getByText("خریدار و صاحب حساب:", { exact: false })).toContainText("مسافر آزمایشی");
  const initial = await (await page.request.get("/api/finance/requests")).json();
  expect(initial.requests[0].passengers.map((p: {first_name:string}) => p.first_name)).toEqual(people.map(p=>p.first));
  await customer.pay("paid");
  await customer.uploadCheque();
  const staffContext = await browser.newContext({ baseURL });
  try {
    const staff = new FinanceReviewPage(await staffContext.newPage());
    await staff.signIn();
    await staff.open(caseId);
    for (const person of people) await expect(staff.page.locator("#passengers").getByText(`${person.first} ${person.last}`, { exact: true })).toBeVisible();
    await staff.review((await customer.state(caseId)).guarantees[0].id, "approved");
    await page.goto("/dashboard?section=installments");
    await page.getByText("تکمیل یا اصلاح اطلاعات و مدارک مسافران", { exact: true }).click();
    for (const [i] of people.entries()) {
      await page.getByRole("group", { name: `مسافر ${(i+1).toLocaleString("fa-IR")}`, exact: true }).getByLabel("تصویر مدرک یا PDF", { exact: true }).setInputFiles(scan);
    }
    await page.getByRole("button", { name: "ارسال اطلاعات مسافران برای بررسی", exact: true }).click();
    await expect(page.getByText("منتظر بررسی واحد عملیات", { exact: false })).toBeVisible();
    for (const person of people) await expect(page.getByRole("heading", { name: new RegExp(`${person.first} ${person.last}`) })).toBeVisible();
    await staff.open(caseId);
    const review = staff.page.locator(`form[action="/admin/cases/${caseId}/passengers/review"]`);
    await review.getByLabel("نتیجه تطبیق با مدارک / علت اصلاح").fill("هر دو مسافر با مدارک آزمایشی خود تطبیق داده شدند.");
    await review.getByRole("button", { name: "تأیید مشخصات مسافران", exact: true }).click();
    const issue = staff.page.locator("form[data-issuance-form]");
    await issue.getByLabel("شماره رزرو تأمین‌کننده", { exact: true }).fill("TEST-PNR-TWO");
    await issue.getByRole("combobox", { name: "نوع سند صادرشده" }).selectOption("individual");
    for (const [i, person] of people.entries()) {
      const row = issue.getByRole("group", { name: new RegExp(`${person.first} ${person.last}`) });
      await row.getByLabel("شماره بلیط / واچر این مسافر").fill(`TEST-TICKET-${i+1}`);
      await row.getByLabel("فایل صادرشده برای همین مسافر").setInputFiles(scan);
    }
    await issue.getByRole("button", { name: "ثبت صدور برای مسافران تأییدشده" }).click();
    await expect(staff.page.getByRole("heading", { name: "اسناد صادرشدهٔ مسافران" })).toBeVisible();
    await staff.page.goto("/admin/users/11111111-1111-4111-8111-111111111111");
    await staff.page.getByText("مسافران و اسناد صادرشدهٔ همین خرید", { exact: true }).click();
    await expect(staff.page.getByText("TEST-TICKET-1", { exact: true })).toBeVisible();
    await staff.page.screenshot({ path: "test-results/purchase-passengers-admin.png", fullPage: true });
  } finally { await staffContext.close(); }
  await page.reload();
  const issued = page.getByRole("region", { name: "اسناد صادرشدهٔ مسافران" });
  await expect(issued.getByText("TEST-TICKET-1", { exact: true })).toBeVisible();
  await expect(issued.getByText("TEST-TICKET-2", { exact: true })).toBeVisible();
  await expect(issued.getByRole("link", { name: "دریافت سند صادرشده برای این مسافر" })).toHaveCount(2);
  await page.screenshot({ path: "test-results/purchase-passengers-customer.png", fullPage: true });
});

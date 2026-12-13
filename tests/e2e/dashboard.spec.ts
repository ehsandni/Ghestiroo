import {choosePassengerDate} from "./helpers/passenger-date";
import { randomInt, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { AuthPage } from "./pages/auth.page";
import { DashboardPage } from "./pages/dashboard.page";
import { completePurchaseProfile } from "./helpers/profile";

for (const width of [1440, 390]) test(`customer finance stages wait for financial approval at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 1000 });
  const auth = new AuthPage(page);
  await auth.openRegistration();
  await auth.register("Dashboard", "User", `09${randomInt(100_000_000, 1_000_000_000)}`, `dashboard-${randomUUID()}@example.test`, "StrongPassword123");
  const dashboard = new DashboardPage(page);
  await page.route("**/api/finance/requests", route => route.fulfill({ json: { requests: [] } }));
  const financeCase = {
    id: "a".repeat(32), code: "TEST-001", title: "سفر آزمایشی اقساطی",
    state: "awaiting_deposit", state_label: "در انتظار پیش‌پرداخت",
    total: 10000000, down_payment: 3000000, fee: 0, months: 3,
    guarantee_amount: 7000000, original_required: true, terms: "شرایط پرونده آزمایشی",
    received: 0, first_due: "2027-01-01", contract_accepted: false,
    booking_state: "pending", guarantee_note: "", payments: [], installments: [], files: []
  };
  let hasCase = false;
  let receiptBody = "";
  // Financial transitions and access checks use a real database in test_admin.py.
  // These fixtures isolate the customer's display and upload behavior.
  await page.route("**/api/finance/cases", route => route.fulfill({ json: {
    cases: hasCase ? [financeCase] : [], notifications: [], bank: {}
  } }));
  await page.route(`**/api/finance/cases/${financeCase.id}/payment`, async route => {
    receiptBody = route.request().postData() || "";
    financeCase.state = "deposit_review";
    financeCase.state_label = "در انتظار بررسی مالی";
    await route.fulfill({ json: { ok: true } });
  });
  await page.goto("/dashboard?section=unpaid");
  await expect(page.getByRole("heading", { name: "خریدی در انتظار تکمیل ندارید" })).toBeVisible();
  hasCase = true;
  await page.reload();
  await expect(page.getByRole("heading", { name: financeCase.title })).toBeVisible();
  await expect(dashboard.guaranteeStep).toHaveCount(0);
  await expect(dashboard.acceptContract).toHaveCount(0);
  await expect(page.getByLabel("مبلغ واریزشده به تومان")).toHaveValue("3000000");
  await page.getByLabel("شماره پیگیری بانکی").fill("TEST-BANK-REF-123");
  await page.getByLabel("رسید واریز", { exact: true }).setInputFiles({ name: "receipt.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test fixture") });
  await page.getByRole("checkbox", { name: "شرایط پرونده و استرداد وجه را خواندم و می‌پذیرم." }).check();
  await page.getByRole("button", { name: "ثبت رسید برای بررسی مالی" }).click();
  await expect(page.getByText("مدارک ثبت شد و منتظر بررسی واحد مالی است.", { exact: true })).toBeVisible();
  expect(receiptBody).toContain("TEST-BANK-REF-123");
  expect(receiptBody).toContain("receipt.pdf");
  await expect(dashboard.guaranteeStep).toHaveCount(0);
  await expect(dashboard.acceptContract).toHaveCount(0);

  financeCase.state = "awaiting_guarantee";
  financeCase.state_label = "در انتظار ضمانت";
  financeCase.received = financeCase.down_payment;
  await page.reload();
  await expect(dashboard.guaranteeStep).toBeVisible();
  await expect(page.getByRole("heading", { name: "۱. ثبت رسید پیش‌پرداخت" })).toHaveCount(0);
  await expect(dashboard.acceptContract).toHaveCount(0);

  financeCase.state = "approved";
  financeCase.state_label = "تأیید نهایی مالی";
  await page.reload();
  await expect(dashboard.acceptContract).toBeVisible();
  await expect(dashboard.guaranteeStep).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto("/dashboard/requests");
  await expect(page.getByRole("heading", { name: "پرونده‌های خرید اقساطی من", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: financeCase.title })).toBeVisible();
});

test("customer submits a travel inquiry and revises passenger documents", async ({ page }) => {
  const auth = new AuthPage(page);
  await auth.openRegistration();
  await auth.register("Journey", "User", `09${randomInt(100_000_000, 1_000_000_000)}`, `journey-${randomUUID()}@example.test`, "StrongPassword123");
  await completePurchaseProfile(page);
  const caseId = "b".repeat(32), requestId = "c".repeat(32);
  let created = false, requestBody = "", passengerBody = "";
  const passengers = { count: 1, passport_required: false, revision: 0, status: "missing", note: "", passengers: [] as Record<string, string>[] };
  const financeCase = { id: caseId, code: "TEST-JOURNEY", title: "پیشنهاد سفر آزمون", state: "awaiting_deposit", state_label: "در انتظار پیش‌پرداخت", total: 10000000, down_payment: 3000000, fee: 0, months: 3, guarantee_amount: 7000000, original_required: true, terms: "شرایط نمونه", received: 0, first_due: "2030-01-01", contract_accepted: false, booking_state: "pending", guarantee_note: "", payments: [], installments: [], files: [], passenger_submission: passengers };
  await page.route("**/api/finance/cases", route => route.fulfill({ json: { cases: [financeCase], notifications: [], bank: {} } }));
  await page.route("**/api/finance/requests", async route => {
    if (route.request().method() === "POST") { requestBody = route.request().postData() || ""; created = true; await route.fulfill({ json: { ok: true, id: requestId } }); }
    else await route.fulfill({ json: { requests: created ? [{ id: requestId, title: "سفر خانوادگی آزمون", kind: "travel", status_label: "جدید", destination: "شیراز", travel_date: "", travelers: 2, case_id: null, messages: [{ id: "m1", author: "مشتری", author_kind: "customer", body: "شرایط سه قسط را می‌خواهم", created_at: "2026-10-05T12:00:00Z" }] }] : [] } });
  });
  await page.route(`**/api/finance/cases/${caseId}/passengers`, async route => {
    passengerBody = route.request().postData() || ""; passengers.status = "pending"; passengers.revision += 1;
    await route.fulfill({ json: { ok: true } });
  });
  await page.goto("/dashboard/requests");
  await page.getByText("ثبت درخواست سفر یا پیام پشتیبانی", { exact: true }).click();
  await page.getByLabel("موضوع", { exact: true }).fill("سفر خانوادگی آزمون");
  await page.getByLabel("مقصد", { exact: true }).fill("شیراز");
  await page.getByLabel("تعداد مسافران", { exact: true }).fill("2");
  await page.getByLabel("توضیحات", { exact: true }).fill("شرایط سه قسط را می‌خواهم");
  await page.getByRole("button", { name: "ثبت درخواست در پنل", exact: true }).click();
  await expect(page).toHaveURL(`/checkout/${requestId}`);
  expect(requestBody).toContain("submission_key"); expect(requestBody).toContain("سفر خانوادگی آزمون");
  await page.goto("/dashboard/requests");
  await page.getByText("سفر خانوادگی آزمون · جدید", { exact: true }).click();
  await expect(page.getByLabel("گفت‌وگوی سفر خانوادگی آزمون")).toContainText("شرایط سه قسط را می‌خواهم");
  await expect(page.getByRole("button", { name: "ارسال اطلاعات مسافران برای بررسی" })).toHaveCount(0);
  financeCase.state = "contracted"; financeCase.state_label = "قرارداد پذیرفته شد";
  await page.reload();
  const person = page.getByRole("group", { name: "مسافر ۱" });
  await person.getByLabel("نام", { exact: true }).fill("مسافر");
  await person.getByLabel("نام خانوادگی", { exact: true }).fill("آزمون");
  await person.locator('[name="gender_0"]').selectOption("female");
  await choosePassengerDate(page,"birth_date_0","1990-01-01");
  await person.getByLabel("شماره مدرک", { exact: true }).fill("0012345679");
  await person.getByLabel("تصویر مدرک یا PDF").setInputFiles({ name: "identity.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test fixture") });
  await page.getByRole("button", { name: "ارسال اطلاعات مسافران برای بررسی" }).click();
  await expect(page.getByText("اطلاعات مسافران ثبت شد و منتظر بررسی عملیات است.")).toBeVisible();
  expect(passengerBody).toContain('"document_number":"0012345679"'); expect(passengerBody).toContain("identity.pdf");
  await expect(page.getByRole("button", { name: "ارسال اطلاعات مسافران برای بررسی" })).toHaveCount(0);
  passengers.status = "correction"; passengers.note = "نام را مطابق مدرک اصلاح کنید";
  passengers.passengers = [{ first_name: "مسافر", last_name: "آزمون", gender: "female", nationality: "IR", birth_date: "1990-01-01", document_type: "national_id", document_number: "0012345679", file_id: "d".repeat(32) }];
  await page.reload();
  await expect(page.getByText(passengers.note, { exact: true })).toBeVisible();
  await page.getByText("تکمیل یا اصلاح اطلاعات و مدارک مسافران", { exact: true }).click();
  await expect(page.getByRole("group", { name: "مسافر ۱" })).toBeVisible();
  await page.getByRole("group", { name: "مسافر ۱" }).getByLabel("نام", { exact: true }).fill("نام اصلاح‌شده");
  await page.getByRole("button", { name: "ارسال اطلاعات مسافران برای بررسی" }).click();
  await expect(page.getByText("اطلاعات مسافران ثبت شد و منتظر بررسی عملیات است.")).toBeVisible();
  expect(passengerBody).toContain('"first_name":"نام اصلاح‌شده"'); expect(passengerBody).toContain('"file_id":"' + "d".repeat(32));
});

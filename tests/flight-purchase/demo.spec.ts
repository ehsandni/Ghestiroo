import { expect, test } from "@playwright/test";
import { FinanceReviewPage, FlightPurchasePage } from "./flow.page";

test("customer demo deposit connects real checkout, labeled staff record, cheque approval and installments", async ({ page, browser, baseURL }) => {
  const customer = new FlightPurchasePage(page);
  await customer.signIn(baseURL!);
  await customer.selectFlight();
  await customer.fillPassenger();
  await customer.continueToCheckout();
  const caseId = await customer.confirm();
  await expect(page.getByRole("button", { name: "ورود به درگاه و پرداخت پیش‌پرداخت" })).toHaveCount(0);
  await page.getByRole("checkbox", { name: "می‌دانم این پرداخت آزمایشی است و هیچ وجهی منتقل نمی‌شود." }).check();
  await page.getByRole("button", { name: "ثبت پیش‌پرداخت آزمایشی و ادامه", exact: true }).click();
  await expect(page.getByRole("button", { name: "ارسال برای بررسی مالی", exact: true })).toBeVisible();
  await expect(page.getByText("پروندهٔ آزمایشی؛ بدون پرداخت واقعی", { exact: true })).toBeVisible();
  expect(await customer.state(caseId)).toMatchObject({ state: "awaiting_guarantee", payments: 1, verified_attempts: 0, activated: false });
  const replay = await page.request.post(`/api/finance/cases/${caseId}/demo-deposit`, { headers: { Origin: baseURL! }, form: { demo_accepted: "yes" } });
  expect(replay.status()).toBe(200);
  expect((await customer.state(caseId)).payments).toBe(1);
  await customer.uploadCheque();
  const staffContext = await browser.newContext({ baseURL });
  try {
    const staff = new FinanceReviewPage(await staffContext.newPage());
    await staff.signIn();
    await staff.open(caseId);
    await expect(staff.page.getByText("پروندهٔ آزمایشی؛ بدون پرداخت واقعی", { exact: true })).toBeVisible();
    await expect(staff.page.getByText("آزمایشی؛ بدون انتقال وجه", { exact: true })).toHaveCount(2);
    const current = await customer.state(caseId);
    await staff.review(current.guarantees[0].id, "approved");
    await staff.page.screenshot({ path: "test-results/demo-deposit-admin-approved.png", fullPage: true });
  } finally { await staffContext.close(); }
  expect(await customer.state(caseId)).toMatchObject({ activated: true, payments: 1, state: "contracted" });
  await page.goto("/dashboard?section=installments");
  await expect(page.getByRole("heading", { name: "برنامه اقساط", exact: true })).toBeVisible();
  await expect(page.getByText("پروندهٔ آزمایشی؛ بدون پرداخت واقعی", { exact: true })).toBeVisible();
  await expect(page.getByText("ثبت رسید واریز قسط برای بررسی مالی", { exact: true })).toHaveCount(0);
  const data = await (await page.request.get("/api/finance/cases")).json();
  expect(data.summary).toMatchObject({ paid: 0, outstanding: 0, demo_cases: 1 });
  await page.screenshot({ path: "test-results/demo-deposit-customer-installments.png", fullPage: true });
});

test("authorized staff can simulate deposit and customer sees the unlocked cheque step", async ({ page, browser, baseURL }) => {
  const customer = new FlightPurchasePage(page);
  await customer.signIn(baseURL!, true);
  await customer.selectFlight();
  await customer.fillPassenger();
  await customer.continueToCheckout();
  const caseId = await customer.confirm();
  const staffContext = await browser.newContext({ baseURL });
  try {
    const staff = new FinanceReviewPage(await staffContext.newPage());
    await staff.signIn();
    await staff.open(caseId);
    const form = staff.page.locator(`form[action="/admin/cases/${caseId}/demo-deposit"]`);
    await form.getByRole("checkbox").check();
    await form.getByRole("button", { name: "ثبت پیش‌پرداخت آزمایشی و ادامه", exact: true }).click();
    await expect(staff.page.getByText("پروندهٔ آزمایشی؛ بدون پرداخت واقعی", { exact: true })).toBeVisible();
  } finally { await staffContext.close(); }
  await page.reload();
  await expect(page.getByRole("button", { name: "ارسال برای بررسی مالی", exact: true })).toBeVisible();
  expect(await customer.state(caseId)).toMatchObject({ payments: 1, verified_attempts: 0, activated: false });
});

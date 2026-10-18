import { expect, test } from "@playwright/test";
import { apiOrigin, FinanceReviewPage, FlightPurchasePage } from "./flow.page";

test("real flight purchase connects selection, checkout, failed/retried bank payment, cheque correction and financial activation", async ({ page, browser, baseURL }) => {
  const customer = new FlightPurchasePage(page);
  const failures: string[] = [];
  page.on("pageerror", error => failures.push(error.message));
  await customer.signIn(baseURL!);
  await customer.installBankDouble();
  await customer.selectFlight();
  if (!['localhost', '127.0.0.1'].includes(new URL(baseURL!).hostname)) {
    expect(await page.evaluate(() => window.isSecureContext)).toBe(false);
    expect(await page.evaluate(() => typeof crypto.randomUUID)).toBe("undefined");
  }
  await customer.fillPassenger();
  const requestId = await customer.continueToCheckout();
  const caseId = await customer.confirm();
  let current = await customer.state(caseId);
  expect(current).toMatchObject({ state: "awaiting_deposit", activated: false, cases: 1, payments: 0 });
  expect(current.installments).toHaveLength(0);
  await expect(page.getByRole("button", { name: "ارسال برای بررسی مالی" })).toHaveCount(0);
  const earlyCheque = await page.request.post(`/api/finance/cases/${caseId}/guarantee`, { headers: { Origin: baseURL! }, form: {} });
  expect(earlyCheque.status()).toBe(400);

  const strangerContext = await browser.newContext({ baseURL });
  try {
    const other = new FlightPurchasePage(await strangerContext.newPage());
    await other.signIn(baseURL!, true);
    expect((await other.page.request.get(`/api/finance/requests/${requestId}/checkout`)).status()).toBe(404);
  } finally { await strangerContext.close(); }

  await customer.pay("failed");
  await expect(page.getByText("پرداخت قبلی تأیید نشد و بدهی تغییر نکرده است.", { exact: false })).toBeVisible();
  current = await customer.state(caseId);
  expect(current).toMatchObject({ payments: 0, state: "awaiting_deposit", activated: false });
  const successfulAttempt = await customer.pay("paid");
  await expect(page.getByRole("button", { name: "ارسال برای بررسی مالی" })).toBeVisible();
  current = await customer.state(caseId);
  expect(current).toMatchObject({ payments: 1, verified_attempts: 1, state: "awaiting_guarantee", activated: false });
  expect(current.installments).toHaveLength(0);
  await page.request.get(`${apiOrigin}/__test/bank/${successfulAttempt}/paid`);
  expect((await customer.state(caseId)).payments).toBe(1);

  await customer.uploadCheque();
  current = await customer.state(caseId);
  expect(current).toMatchObject({ state: "guarantee_review", activated: false });
  expect(current.guarantees).toHaveLength(1);
  const financeContext = await browser.newContext({ baseURL });
  const reviewContext = await browser.newContext({ baseURL });
  try {
    const finance = new FinanceReviewPage(await financeContext.newPage());
    await finance.signIn();
    await finance.open(caseId);
    await finance.review(current.guarantees[0].id, "correction");
    await page.reload();
    await expect(page.locator(`#case-${caseId}`).getByText("نتیجه بررسی ضمانت: تصویر آزمایشی خوانا نیست؛ دوباره ارسال کنید.")).toBeVisible();
    await customer.uploadCheque();
    current = await customer.state(caseId);
    expect(current.guarantees.map(g => g.revision)).toEqual([1, 2]);
    expect(current.installments).toHaveLength(0);
    const latest = current.guarantees[1].id;
    const reviewer = new FinanceReviewPage(await reviewContext.newPage());
    await reviewer.signIn(true);
    await reviewer.open(caseId);
    expect((await reviewer.reviewViaApi(latest, baseURL!)).status()).toBe(403);
    await finance.open(caseId);
    expect((await finance.reviewViaApi(latest, baseURL!, false)).status()).toBe(400);
    expect((await customer.state(caseId)).activated).toBe(false);
    await finance.review(latest, "approved");
    current = await customer.state(caseId);
    expect(current).toMatchObject({ state: "contracted", months: 6, activated: true, cases: 1, payments: 1 });
    expect(current.installments).toHaveLength(6);
    expect(current.installments.reduce((total, row) => total + row.amount, 0)).toBe(current.total - current.down_payment);
    expect(current.installments.every(row => row.paid === 0)).toBe(true);
    const today = new Date(`${current.today}T00:00:00Z`);
    const nextMonthLastDay = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth()+2, 0)).getUTCDate();
    const firstDue = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth()+1, Math.min(today.getUTCDate(), nextMonthLastDay))).toISOString().slice(0,10);
    expect(current.first_due).toBe(firstDue);
    await finance.page.screenshot({ path: "test-results/flight-purchase-finance-approved.png", fullPage: true });
  } finally { await financeContext.close(); await reviewContext.close(); }

  await page.goto("/dashboard?section=unpaid");
  await expect(page.getByRole("button", { name: "ورود به درگاه و پرداخت پیش‌پرداخت" })).toHaveCount(0);
  await page.goto("/dashboard?section=installments");
  await expect(page.getByRole("heading", { name: "برنامه اقساط", exact: true })).toBeVisible();
  await expect(page.getByText("مراحل مالی خرید تکمیل و برنامهٔ اقساط فعال شده است.", { exact: false })).toBeVisible();
  await page.screenshot({ path: "test-results/flight-purchase-installments-active.png", fullPage: true });
  expect(failures).toEqual([]);
});

test("foreign currency flight reaches a real inquiry checkout without a false payment option", async ({ page, baseURL }) => {
  const customer = new FlightPurchasePage(page);
  await customer.signIn(baseURL!);
  await customer.selectFlight("international");
  await customer.fillPassenger(true);
  await customer.continueToCheckout();
  await expect(page.getByRole("heading", { name: "منتظر تأیید شرایط سفر" })).toBeVisible();
  await expect(page.getByRole("button", { name: "تأیید خرید و ادامهٔ پیش‌پرداخت" })).toHaveCount(0);
  await page.getByRole("link", { name: "پیگیری و گفت‌وگو با کارشناس" }).click();
  await expect(page).toHaveURL(/\/dashboard\/requests#request-/);
  await expect(page.getByText("پرواز تهران به استانبول", { exact: false }).first()).toBeVisible();
});

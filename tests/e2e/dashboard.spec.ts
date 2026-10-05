import { randomInt, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { AuthPage } from "./pages/auth.page";
import { DashboardPage } from "./pages/dashboard.page";

for (const width of [1440, 390]) test(`customer finance stages wait for financial approval at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 1000 });
  const auth = new AuthPage(page);
  await auth.openRegistration();
  await auth.register("Dashboard", "User", `09${randomInt(100_000_000, 1_000_000_000)}`, `dashboard-${randomUUID()}@example.test`, "StrongPassword123");
  const dashboard = new DashboardPage(page);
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
  await dashboard.openInstallments();
  await expect(page.getByRole("heading", { name: "هنوز پرونده‌ای به حساب تو متصل نشده" })).toBeVisible();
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

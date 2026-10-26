import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { purchaseAccount } from "./account";
import type { FinanceCase } from "../../app/dashboard/requests/finance-model";

// Browser state rendering only. Real authorization, pricing, persistence and
// gateway verification are independently exercised in the isolated Python suites.
const requestId = "c".repeat(32), caseId = "d".repeat(32);
const gateway = { available: false, reason: "درگاه پرداخت هنوز متصل نشده است." };
const plans = [3, 6, 12].map(months => {
  const monthly = months === 3 ? 2_500_000 : months === 6 ? 1_400_000 : 900_000;
  return { months, cash: 10_000_000, down_payment: 3_000_000, monthly_installment: monthly, last_installment: monthly,
    total: 3_000_000 + months * monthly, fee: 0, guarantee_amount: months * monthly, original_required: true,
    first_due: "2030-02-15", first_due_rule: "one_calendar_month_after_guarantee_approval",
    terms: "اولین قسط یک ماه پس از تأیید چک سررسید می‌شود. اصل چک باید تحویل داده شود. تأیید خرید به معنی صدور قطعی بلیط نیست." };
});
const quote = { request: { id: requestId, title: "خرید آزمایشی تور کیش", service: "tour", destination: "کیش", travel_date: "2030-01-15", travelers: 2 },
  status: "ready", payment_choice_enabled:true, deposit_adjustable:true, plans, default_months: 6, fingerprint: "approved-quote-fingerprint", currency: "IRT" };
function purchase(): FinanceCase {
  return { id: caseId, code: "QR-TEST-CHECKOUT", title: quote.request.title, state: "awaiting_deposit", state_label: "در انتظار پیش‌پرداخت",
    total: plans[2].total, down_payment: 3_000_000, fee: 0, months: 12, guarantee_amount: plans[2].guarantee_amount,
    original_required: true, terms: plans[2].terms, received: 0, first_due: plans[2].first_due, contract_accepted: false,
    booking_state: "pending", guarantee_note: "", workflow: "checkout_v1", is_unpaid: true, activated_at: null,
    stage: "deposit", gateway, can_pay_deposit: true, can_upload_guarantee: false, installments: [], payments: [], files: [] };
}
async function finance(page: Page, current: () => FinanceCase[]) {
  await page.route("**/api/finance/cases", route => route.fulfill({ json: { cases: current(), notifications: [], bank: {}, gateway } }));
}

test("term selection requires fresh consent and persists into unpaid without a fake gateway", async ({ page }) => {
  await purchaseAccount(page, "complete");
  let cases: FinanceCase[] = [];
  await finance(page, () => cases);
  await page.route(`**/api/finance/requests/${requestId}/checkout?*`, route => route.fulfill({ json: quote }));
  await page.route(`**/api/finance/requests/${requestId}/confirm`, route => {
    expect(route.request().postData()).toContain('name="months"\r\n\r\n12');
    expect(route.request().postData()).toContain(quote.fingerprint);
    expect(route.request().postData()).toContain('name="accepted"\r\n\r\nyes');
    cases = [purchase()];
    return route.fulfill({ json: { ok: true, case_id: caseId } });
  });
  await page.goto(`/checkout/${requestId}`);
  await expect(page.getByRole("heading", { name: "تأیید خرید", exact: true })).toBeVisible();
  const confirmation = page.getByRole("button", { name: "تأیید خرید و ادامهٔ پیش‌پرداخت" });
  await expect(confirmation).toBeDisabled();
  await page.getByRole("checkbox").check();
  await page.getByRole("button",{name:"۱۲ ماه",exact:true}).click();
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await expect(page.getByRole("complementary", { name: "خلاصهٔ مبلغ خرید" })).toContainText("۱۳٬۸۰۰٬۰۰۰ تومان");
  await page.getByRole("checkbox").check();
  expect((await new AxeBuilder({ page }).include("#main-content").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
  await page.screenshot({ path: "test-results/checkout-desktop.png", fullPage: true });
  await confirmation.click();
  await expect(page).toHaveURL(`/dashboard?section=unpaid#case-${caseId}`);
  await expect(page.getByRole("button", { name: "ورود به درگاه و پرداخت پیش‌پرداخت" })).toBeDisabled();
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await expect(page.getByText("درگاه پرداخت هنوز متصل نشده است.", { exact: true })).toBeVisible();
  await page.goto("/dashboard?section=installments");
  await expect(page.getByRole("heading", { name: "هنوز برنامهٔ اقساط فعالی ندارید" })).toBeVisible();
});

test("verified payment permits cheque upload, correction remains unpaid, approval activates real monthly progress", async ({ page }) => {
  await purchaseAccount(page, "complete");
  const current = purchase();
  Object.assign(current, { state: "awaiting_guarantee", stage: "guarantee", received: 3_000_000, can_pay_deposit: false, can_upload_guarantee: true });
  await finance(page, () => [current]);
  let uploads = 0;
  await page.route(`**/api/finance/cases/${caseId}/guarantee`, route => {
    uploads++;
    expect(route.request().postData()).toContain("cheque.png");
    Object.assign(current, { state: "guarantee_review", state_label: "در انتظار بررسی چک", stage: "review", can_upload_guarantee: false });
    return route.fulfill({ json: { ok: true } });
  });
  const upload = async () => {
    for (const [field, value] of Object.entries({ holder: "دارنده آزمایشی", national_id: "0012345679", bank: "بانک آزمایشی", sayad: "1234567890123456", due: "2030-02-15", beneficiary: "مجموعه آزمایشی" })) await page.locator(`input[name="${field}"]`).fill(value);
    await page.locator('input[type="file"]').setInputFiles({ name: "cheque.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jL1sAAAAASUVORK5CYII=", "base64") });
    await page.getByRole("button", { name: "ارسال برای بررسی مالی", exact: true }).click();
    await expect(page.getByRole("heading", { name: "چک شما در انتظار بررسی کارشناس است" })).toBeVisible();
    await expect(page.locator('input[type="file"]')).toHaveCount(0);
  };
  await page.goto("/dashboard?section=unpaid");
  await upload();
  await page.goto("/dashboard?section=installments");
  await expect(page.getByRole("heading", { name: "هنوز برنامهٔ اقساط فعالی ندارید" })).toBeVisible();
  Object.assign(current, { state: "correction", stage: "guarantee", can_upload_guarantee: true, guarantee_note: "تصویر چک باید خواناتر باشد." });
  await page.goto("/dashboard?section=unpaid");
  await expect(page.getByText(/نتیجه بررسی ضمانت: تصویر چک باید خواناتر باشد/)).toBeVisible();
  await upload();
  expect(uploads).toBe(2);
  Object.assign(current, { state: "contracted", stage: "installments", is_unpaid: false, activated_at: "2030-01-15T09:00:00+03:30", contract_accepted: true,
    installments: Array.from({ length: 12 }, (_, index) => ({ id: `${caseId}-${index}`, number: index + 1, due: `${2030 + Math.floor((index + 1) / 12)}-${String((index + 1) % 12 + 1).padStart(2, "0")}-15`, amount: 900_000, paid: 0, paid_at: null })) });
  await page.getByRole("button", { name: "به‌روزرسانی وضعیت" }).click();
  await expect(page.getByRole("heading", { name: "خریدی در انتظار تکمیل ندارید" })).toBeVisible();
  await page.getByRole("link", { name: "مشاهدهٔ اقساط من" }).click();
  await expect(page.getByRole("progressbar")).toHaveCount(12);
  await expect(page.getByRole("heading", { name: current.title, exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).include("#main-content").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
  await page.screenshot({ path: "test-results/installments-mobile.png", fullPage: true });
});

test("missing or changed quotes cannot be confirmed and exact manual quotes handle null cash", async ({ page }) => {
  await purchaseAccount(page, "complete");
  let stale = false;
  await page.route(`**/api/finance/requests/${requestId}/checkout?*`, route => route.fulfill({ json: stale ? { ...quote, status: "needs_quote", plans: [], message: "قیمت باید توسط کارشناس تعیین شود." }
    : { ...quote, plans: [{ ...plans[1], cash: null, last_installment: plans[1].monthly_installment + 1 }], default_months: 6 } }));
  await page.route(`**/api/finance/requests/${requestId}/confirm`, route => { stale = true; return route.fulfill({ status: 409, json: { detail: "قیمت تغییر کرده است؛ دوباره بررسی کنید." } }); });
  await page.goto(`/checkout/${requestId}`);
  await expect(page.getByRole("button", { name: "تأیید خرید و ادامهٔ پیش‌پرداخت" })).toBeDisabled();
  await expect(page.locator("main")).not.toContainText("NaN");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "تأیید خرید و ادامهٔ پیش‌پرداخت" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("قیمت تغییر کرده است");
  await expect(page.getByRole("button", { name: "تأیید خرید و ادامهٔ پیش‌پرداخت" })).toHaveCount(0);
  await page.getByRole("button", { name: "دریافت دوبارهٔ شرایط" }).click();
  await expect(page.getByRole("heading", { name: "منتظر تأیید شرایط سفر" })).toBeVisible();
});

test("a quiet expired-session refresh removes private finance details and requires login", async ({ page }) => {
  await purchaseAccount(page, "complete");
  let expired = false;
  await page.route("**/api/finance/cases", route => expired
    ? route.fulfill({ status: 401, json: { detail: "ابتدا وارد حساب خود شوید." } })
    : route.fulfill({ json: { cases: [purchase()], notifications: ["پیام مالی خصوصی آزمون"], bank: {}, gateway } }));
  await page.goto("/dashboard?section=unpaid");
  await expect(page.getByRole("heading", { name: quote.request.title, exact: true })).toBeVisible();
  expired = true;
  // A focus refresh is the same quiet path used by the twenty-second poll.
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("link", { name: "ورود دوباره برای مشاهدهٔ پرونده‌ها" })).toBeVisible();
  await expect(page.getByRole("heading", { name: quote.request.title, exact: true })).toHaveCount(0);
  await expect(page.getByText("پیام مالی خصوصی آزمون", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "ورود به درگاه و پرداخت پیش‌پرداخت" })).toHaveCount(0);
});

test("a session expiring during cheque submission clears the purchase and asks for login", async ({ page }) => {
  await purchaseAccount(page, "complete");
  const current = purchase();
  Object.assign(current, { state: "awaiting_guarantee", stage: "guarantee", received: 3_000_000, can_pay_deposit: false, can_upload_guarantee: true });
  await finance(page, () => [current]);
  await page.route(`**/api/finance/cases/${caseId}/guarantee`, route => route.fulfill({ status: 401, json: { detail: "ابتدا وارد حساب خود شوید." } }));
  await page.goto("/dashboard?section=unpaid");
  for (const [field, value] of Object.entries({ holder: "دارنده آزمایشی", national_id: "0012345679", bank: "بانک آزمایشی", sayad: "1234567890123456", due: "2030-02-15", beneficiary: "مجموعه آزمایشی" })) await page.locator(`input[name="${field}"]`).fill(value);
  await page.locator('input[type="file"]').setInputFiles({ name: "cheque.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jL1sAAAAASUVORK5CYII=", "base64") });
  await page.getByRole("button", { name: "ارسال برای بررسی مالی", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "برای ادامه وارد حساب شوید" })).toBeVisible();
  await expect(page.getByRole("heading", { name: current.title, exact: true })).toHaveCount(0);
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
});

test("an unaccepted staff proposal cannot bypass confirmation when checkout is unavailable", async ({ page }) => {
  await purchaseAccount(page, "complete");
  const current = purchase();
  Object.assign(current, { stage: "confirmation", requires_confirmation: true, request_id: requestId, can_pay_deposit: false });
  await finance(page, () => [current]);
  await page.route(`**/api/finance/requests/${requestId}/checkout?*`, route => route.fulfill({ status: 503, json: { detail: "ارتباط بخش مالی موقتاً برقرار نیست." } }));
  await page.goto("/dashboard?section=unpaid");
  await expect(page.getByRole("button", { name: "ورود به درگاه و پرداخت پیش‌پرداخت" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "پذیرش قرارداد و درخواست رزرو" })).toHaveCount(0);
  await page.getByRole("link", { name: "مرور شرایط و تأیید خرید ←" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("ارتباط بخش مالی موقتاً برقرار نیست.");
  await expect(page.getByRole("button", { name: "تأیید خرید و ادامهٔ پیش‌پرداخت" })).toHaveCount(0);
});

test("compact checkout keeps details and full terms accessible without repeating its overview", async ({ page }) => {
  await purchaseAccount(page, "complete");
  await page.route(`**/api/finance/requests/${requestId}/checkout?*`, route => route.fulfill({ json: {
    ...quote, request: { ...quote.request, service: "flight", title: "پرواز تهران به مشهد", destination: "مشهد" },
    details: { scope: "domestic", flight: { origin: "تهران", destination_text: "مشهد", departure: "2030-01-15", time: "07:40", flight_number: "IR3496", class: "economy", luggage: 20 },
      flight_intake: { passengers: [{ first_name: "مسافر", last_name: "آزمایشی", document_number: "PRIVATE_DOCUMENT" }] } },
  } }));
  await page.goto(`/checkout/${requestId}`);
  const details = page.locator("details").filter({ has: page.locator("summary", { hasText: "جزئیات سفر و مسافران" }) });
  const terms = page.locator("details").filter({ has: page.locator("summary", { hasText: "شرایط و قوانین خرید" }) });
  await expect(details).toHaveAttribute("open", "");
  await expect(terms).not.toHaveAttribute("open");
  await expect(page.getByRole("region", { name: "خلاصهٔ انتخاب سفر" })).toContainText("۲ مسافر");
  await expect(page.getByText("تعداد مسافران", { exact: true })).toHaveCount(0);
  await expect(page.getByText("مقصد", { exact: true })).toHaveCount(0);
  await details.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(details).not.toHaveAttribute("open");
  await page.keyboard.press("Enter");
  await expect(details.getByText("IR3496", { exact: true })).toBeVisible();
  await expect(details.getByText("مسافر آزمایشی", { exact: true })).toBeVisible();
  await expect(page.locator("main")).not.toContainText("PRIVATE_DOCUMENT");
  await terms.locator("summary").click();
  await expect(terms).toContainText(plans[1].terms);
  await details.locator("summary").click();
  await terms.locator("summary").click();
  for (const width of [1280, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await page.getByRole("heading", { name: "تأیید خرید", exact: true }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).include("#main-content").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
    await page.screenshot({ path: `test-results/checkout-compact-${width}.png`, fullPage: true });
  }
});

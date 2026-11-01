import { expect, test, type Page } from "@playwright/test";
import { purchaseAccount } from "./account";
import { choosePassengerDate } from "../e2e/helpers/passenger-date";

const id = "a".repeat(32);
const passengerPage = "/flights/flight-one/passengers?adults=1&children=0&infants=0&travelers=1&months=12";
const quote = {
  request: { id, title: "پرواز آزمایشی تهران به کیش", service: "flight", destination: "کیش", travel_date: "2030-01-10", travelers: 1 },
  status: "ready", default_months: 12, fingerprint: "test-only-quote", currency: "IRT",
  plans: [{ months: 12, cash: 12_000_000, fee: 0, down_payment: 3_000_000, monthly_installment: 750_000, last_installment: 750_000, total: 12_000_000, guarantee_amount: 18_000_000, original_required: true, first_due: "2030-02-10", terms: "شرایط آزمایشی خرید و ضمانت" }],
};

async function fillPassenger(page: Page) {
  await page.locator('[name="first_name_0"]').fill("مسافر");
  await page.locator('[name="last_name_0"]').fill("آزمایشی");
  await page.locator('[name="gender_0"]').selectOption("male");
  await choosePassengerDate(page, "birth_date_0", "1990-01-01");
  await page.locator('[name="document_number_0"]').fill("0012345679");
  await page.getByRole("checkbox").check();
}

test.beforeEach(async ({ page, baseURL }) => {
  await purchaseAccount(page, "complete", baseURL!);
  await page.route(`**/api/finance/requests/${id}/checkout?*`, route => route.fulfill({ json: quote }));
});

test("LAN HTTP: native crypto works without randomUUID, retry retains the key and continues to checkout", async ({ page, baseURL }) => {
  // On real LAN HTTP this is already absent. Remove it on localhost too so both paths cover the regression.
  await page.addInitScript(() => Object.defineProperty(window.crypto, "randomUUID", { value: undefined, configurable: true }));
  await page.goto(passengerPage);
  if (!new URL(baseURL!).hostname.match(/^(localhost|127\.0\.0\.1)$/)) {
    expect(await page.evaluate(() => window.isSecureContext)).toBe(false);
  }
  expect(await page.evaluate(() => typeof crypto.randomUUID)).toBe("undefined");
  expect(await page.evaluate(() => typeof crypto.getRandomValues)).toBe("function");
  await fillPassenger(page);
  let attempts = 0, key = "";
  await page.route("**/api/flights/requests", route => {
    const data = route.request().postDataJSON(); attempts++;
    expect(data.submission_key).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
    expect(data.passengers[0].document_number).toBe("0012345679");
    if (attempts === 1) { key = data.submission_key; return route.fulfill({ status: 503, json: { detail: "سرویس موقتاً در دسترس نیست" } }); }
    expect(data.submission_key).toBe(key);
    return route.fulfill({ json: { ok: true, id } });
  });
  const submit = page.getByRole("button", { name: "ادامه و بررسی شرایط خرید", exact: false });
  await submit.click();
  await expect(page.locator("main").getByRole("alert")).toContainText("سرویس موقتاً در دسترس نیست");
  await expect(submit).toBeEnabled();
  await expect(page.locator('[name="document_number_0"]')).toHaveValue("0012345679");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await submit.click();
  await expect(page).toHaveURL(`/checkout/${id}`);
  await expect(page.getByRole("heading", { name: "تأیید خرید", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "تأیید خرید و ادامهٔ پیش‌پرداخت" })).toBeDisabled();
  expect(attempts).toBe(2);
  expect(page.url()).not.toContain("0012345679");
  await page.screenshot({ path: "test-results/flight-lan-checkout.png", fullPage: true });
});

test("LAN HTTP: failure to generate a key leaves the form usable and recovery does not reload it", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window.crypto, "getRandomValues", { value: undefined, configurable: true }));
  await page.goto(passengerPage);
  await fillPassenger(page);
  let requests = 0;
  await page.route("**/api/flights/requests", route => { requests++; return route.fulfill({ json: { ok: true, id } }); });
  const submit = page.getByRole("button", { name: /ادامه و بررسی شرایط خرید/ });
  await submit.click();
  await expect(page.locator("main").getByRole("alert")).toContainText("ساخت شناسهٔ درخواست ممکن نشد");
  await expect(submit).toBeEnabled();
  await expect(page.locator('[name="first_name_0"]')).toHaveValue("مسافر");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(requests).toBe(0);
  // Restore the native prototype method in this disposable test browser.
  await page.evaluate(() => { delete (window.crypto as unknown as Record<string, unknown>).getRandomValues; });
  await submit.click();
  await expect(page).toHaveURL(`/checkout/${id}`);
  expect(requests).toBe(1);
});

test("LAN HTTP: invalid service responses preserve passenger inputs and do not show an account error", async ({ page }) => {
  await page.goto(passengerPage);
  await fillPassenger(page);
  await page.route("**/api/flights/requests", route => route.fulfill({ status: 502, contentType: "text/html", body: "<h1>Bad Gateway</h1>" }));
  const submit = page.getByRole("button", { name: /ادامه و بررسی شرایط خرید/ });
  await submit.click();
  await expect(page.locator("main").getByRole("alert")).toContainText("پاسخ معتبر از سرویس ثبت اطلاعات دریافت نشد");
  await expect(submit).toBeEnabled();
  await expect(page.locator('[name="last_name_0"]')).toHaveValue("آزمایشی");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.screenshot({ path: "test-results/flight-submission-recovery.png", fullPage: true });
});

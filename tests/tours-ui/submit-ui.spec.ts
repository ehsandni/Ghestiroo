import { expect, test, type Page } from "@playwright/test";
import { TourDetailPage } from "./tour-detail.page";

// These two tests cover client retry/consent behavior only. The real account gate is
// covered in detail.spec.ts; the authenticated request/finance boundary is covered in Python.
// No user is created and no request is written: only the action result and final POST are mocked.
test.describe.configure({ timeout: 60_000 });
const selection = "departure=D1&transport=T1&hotel=H1&months=12&travelers=1";

async function mockReadyEligibility(page: Page) {
  await page.route("**/tours/tour-10**", async route => {
    if (!route.request().headers()["next-action"]) return route.continue();
    // Retain Next's actual server-action protocol instead of constructing a synthetic RSC envelope.
    const response = await route.fetch();
    const body = await response.text();
    expect(body).toContain('"status":"unauthenticated"');
    await route.fulfill({ response, body: body.replace('"status":"unauthenticated"', '"status":"ready"') });
  });
}

test("UI-only mocked submission retries reuse the same key and display the successful tracking link", async ({ page }) => {
  const detail = new TourDetailPage(page);
  await detail.open("tour-10", selection);
  await detail.expectAmounts("۱۵٬۷۹۲٬۰۰۰");
  await mockReadyEligibility(page);
  const requests: Record<string, unknown>[] = [];
  const id = "a".repeat(32);
  await page.route("**/api/tours/requests", async route => {
    requests.push(route.request().postDataJSON());
    await route.fulfill(requests.length === 1
      ? { status: 503, json: { detail: "ارتباط موقتاً قطع شد؛ دوباره تلاش کنید." } }
      : { status: 200, json: { ok: true, id } });
  });
  await detail.acceptance.check();
  await detail.request.click();
  await expect(detail.quote.getByRole("alert")).toContainText("ارتباط موقتاً قطع شد");
  await expect(detail.acceptance).toBeChecked();
  await expect(detail.request).toBeEnabled();
  await detail.request.click();
  await expect(page.getByRole("status").filter({ hasText: "درخواست تور ثبت شد" })).toBeVisible();
  await expect(page.getByRole("link", { name: "پیگیری درخواست" })).toHaveAttribute("href", `/dashboard/requests#request-${id}`);
  expect(requests).toHaveLength(2);
  expect(requests[0]).toEqual(requests[1]);
  expect(requests[0]).toMatchObject({ tour_id: "tour-10", departure_id: "D1", transport_id: "T1", hotel_option_id: "H1", installment_months: 12, travelers: 1 });
  expect(requests[0].submission_key).toMatch(/^[a-f0-9-]{36}$/);
  expect(requests[0].accepted_fingerprint).toMatch(/^[a-f0-9]{64}$/);
  await expect(detail.request).toHaveCount(0);
});

test("UI-only mocked stale quote clears consent and requires a refreshed quote before another submission", async ({ page }) => {
  const detail = new TourDetailPage(page);
  await detail.open("tour-10", selection);
  await detail.expectAmounts("۱۵٬۷۹۲٬۰۰۰");
  await mockReadyEligibility(page);
  const requests: Record<string, unknown>[] = [];
  await page.route("**/api/tours/requests", async route => {
    requests.push(route.request().postDataJSON());
    await route.fulfill(requests.length === 1
      ? { status: 409, json: { detail: "قیمت تغییر کرده است؛ دوباره بررسی کنید." } }
      : { status: 200, json: { ok: true, id: "b".repeat(32) } });
  });
  await detail.acceptance.check();
  await detail.request.click();
  await expect(detail.quote.getByRole("alert")).toContainText("قیمت تغییر کرده است");
  await expect(detail.acceptance).not.toBeChecked();
  await expect(detail.acceptance).toBeDisabled();
  await expect(detail.request).toBeDisabled();
  await page.getByRole("button", { name: "دریافت آخرین قیمت و گزینه‌ها", exact: true }).click();
  await detail.expectAmounts("۱۵٬۷۹۲٬۰۰۰");
  await expect(detail.acceptance).not.toBeChecked();
  await expect(detail.request).toBeDisabled();
  await detail.acceptance.check();
  await detail.request.click();
  await expect(page.getByRole("status").filter({ hasText: "درخواست تور ثبت شد" })).toBeVisible();
  expect(requests).toHaveLength(2);
  expect(requests[0].submission_key).not.toBe(requests[1].submission_key);
});

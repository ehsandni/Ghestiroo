import { expect, test, type Page } from "@playwright/test";
import { choosePassengerDate } from "../e2e/helpers/passenger-date";
import AxeBuilder from "@axe-core/playwright";
import { purchaseAccount as account } from "./account";
import { completePurchaseProfile } from "../e2e/helpers/profile";

const cases = [
  ["تور", "/tours/tour-one", "بررسی ظرفیت و ادامه خرید"],
  ["هتل", "/hotels/hotel-one?date=2030-01-10&until=2030-01-12", "رزرو این اتاق"],
  ["ویزا", "/visas", "درخواست خرید اقساطی"],
  ["پرواز", "/flights", "انتخاب پرواز"],
  ["قطار", "/trains?origin=a&destination=b&date=2030-01-10", "انتخاب قطار"],
  ["اتوبوس", "/buses?travelers=2", "انتخاب سرویس"],
];
async function openServicePage(page: Page, path: string) {
  const url = new URL(path, "http://purchase.test");
  if (["/flights", "/buses"].includes(url.pathname)) url.searchParams.set("results", "1");
  await page.goto(url.pathname + url.search + url.hash);
}
async function openPurchase(page: Page, path: string, button: string) {
  await openServicePage(page, path);
  if (path === "/tours/tour-one") {
    await expect(page.getByRole("heading", { name: "تور داخلی آزمایشی", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "خرید", exact: true }).first().click();
    await expect(page.getByTestId("tour-quote")).toContainText("۱۵٬۰۳۹٬۹۹۶ تومان");
    await page.getByRole("checkbox", { name: "انتخاب‌های سفر و برآورد پرداخت را بررسی کردم.", exact: true }).check();
  }
  return page.getByRole("button", { name: button, exact: true }).first();
}
async function expectBlockedTourRequest(page: Page, status: 401 | 403) {
  const response = await page.request.get("/api/tours/tour-one/quote?departure=D1&transport=T1&hotel=H1&months=12&travelers=1");
  expect(response.ok()).toBe(true);
  const quote = await response.json();
  const rejected = await page.request.post("/api/tours/requests", {
    headers: { Origin: new URL(page.url()).origin },
    data: { tour_id: "tour-one", departure_id: "D1", transport_id: "T1", hotel_option_id: "H1", installment_months: 12,
      travelers: 1, accepted_fingerprint: quote.fingerprint, submission_key: "purchase-guard-denied-request" },
  });
  expect(rejected.status()).toBe(status);
  if (status === 403) expect(await rejected.json()).toMatchObject({ code: "PROFILE_REQUIRED" });
}
for (const [name, path, button] of cases) {
  test(`guest cannot select ${name} and gets a login popup`, async ({ page }) => {
    const trigger = await openPurchase(page, path, button); await trigger.click();
    const dialog = page.getByRole("dialog", { name: "برای ادامه وارد حساب شوید" });
    await expect(dialog).toBeVisible(); await expect(dialog).toContainText("اطلاعات حساب خود را تکمیل کنید");
    const href = await dialog.getByRole("link", { name: "ورود به حساب" }).getAttribute("href");
    expect(new URL(href!, "http://local").searchParams.get("next")).toMatch(/^\/account\?returnTo=/);
    await page.keyboard.press("Escape"); await expect(dialog).not.toBeVisible(); await expect(trigger).toBeFocused();
    if (name === "تور") await expectBlockedTourRequest(page, 401);
  });
  test(`incomplete account cannot select ${name} and sees required fields`, async ({ page }) => {
    await account(page, "incomplete"); const trigger = await openPurchase(page, path, button); await trigger.click();
    const dialog = page.getByRole("dialog", { name: "اطلاعات حساب را تکمیل کنید" });
    await expect(dialog).toBeVisible(); for (const field of ["کد ملی", "تاریخ تولد", "جنسیت", "آدرس", "کد پستی"]) await expect(dialog.getByRole("listitem").filter({ hasText: field })).toBeVisible();
    await expect(dialog.getByRole("link", { name: "تکمیل پروفایل" })).toHaveAttribute("href", /\/account\?returnTo=/);
    if (name === "تور") await expectBlockedTourRequest(page, 403);
  });
}
test("complete account selects a flight and opens passenger forms without another profile popup", async ({ page }) => {
  await account(page, "complete"); await openServicePage(page, "/flights?travelers=2&adults=1&children=1&infants=0");
  await page.getByRole("button", { name: "انتخاب پرواز", exact: true }).click();
  const selection = page.getByRole("dialog"); await expect(selection).toContainText("چند نفر همراهت هستند");
  await selection.getByRole("button", { name: /ادامه و تکمیل اطلاعات مسافران/ }).click();
  await expect(page).toHaveURL(/\/flights\/flight-one\/passengers\?travelers=2&adults=1&children=1&infants=0/);
  await expect(page.getByRole("heading", { name: "مشخصات هم‌سفرها را کامل کن" })).toBeVisible();
  await expect(page.locator('input[name^="first_name_"]')).toHaveCount(2);
});
test("direct passenger URLs are gated before rendering fields", async ({ page }) => {
  for (const path of ["/flights/flight-one/passengers?travelers=1", "/trains/passengers?legs=rail-one&adults=1&children=0&infants=0&infant_seats=0"]) {
    await openServicePage(page, path); await expect(page.getByRole("dialog", { name: "برای ادامه وارد حساب شوید" })).toBeVisible();
    await expect(page.locator('input[name^="first_name_"]')).toHaveCount(0); await expect(page.getByRole("button", { name: "تأیید و ثبت درخواست سفر" })).toHaveCount(0);
  }
});

test("checking a complete profile does not drop disabled passenger form values", async ({ page }) => {
  await account(page, "complete"); await openServicePage(page, "/flights/flight-one/passengers?travelers=1");
  for (const [key, value] of Object.entries({ first_name: "مسافر", last_name: "آزمایشی", document_number: "0012345679" })) await page.locator(`[name="${key}_0"]`).fill(value);
  await choosePassengerDate(page, "birth_date_0", "1990-01-01");
  await page.locator('[name="gender_0"]').selectOption("female"); await page.getByRole("checkbox").check();
  await page.route("**/api/flights/requests", route => {
    expect(route.request().postDataJSON().passengers[0]).toMatchObject({ first_name: "مسافر", last_name: "آزمایشی", birth_date: "1990-01-01", document_number: "0012345679", gender: "female" });
    return route.fulfill({ json: { ok: true, id: "a".repeat(32) } });
  });
  await page.getByRole("button", { name: /ادامه و بررسی شرایط خرید/ }).click();
  await expect(page).toHaveURL(`/checkout/${"a".repeat(32)}`);
});

test("bus wizard rechecks expired sessions and retains the selected service", async ({ page }) => {
  await account(page, "complete"); await openServicePage(page, "/buses?travelers=2");
  await page.getByRole("button", { name: "انتخاب سرویس", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("تعداد و ترکیب مسافران");
  await page.context().clearCookies();
  await page.getByRole("button", { name: "بررسی شرایط و ادامه", exact: true }).click();
  const gate = page.getByRole("dialog", { name: "برای ادامه وارد حساب شوید" }); await expect(gate).toBeVisible();
  const href = await gate.getByRole("link", { name: "ورود به حساب" }).getAttribute("href");
  const next = new URL(href!, page.url()).searchParams.get("next")!;
  expect(new URL(next, page.url()).searchParams.get("returnTo")).toContain("service=bus-one");
});
test("login and registration navigation preserve the selected flight and profile return", async ({ page }) => {
  await openServicePage(page, "/flights?travelers=2&adults=1&children=1&infants=0"); await page.getByRole("button", { name: "انتخاب پرواز", exact: true }).click();
  await page.getByRole("dialog").getByRole("link", { name: "ورود به حساب" }).click();
  const authNav = page.getByRole("navigation", { name: "حساب کاربری" });
  await authNav.getByRole("link", { name: "ساخت حساب" }).click(); await expect(page).toHaveURL(/register\?next=/);
  await authNav.getByRole("link", { name: "ورود به حساب" }).click();
  await page.getByRole("button", { name: "با رمز عبور" }).click(); await page.getByLabel("ایمیل یا شماره موبایل").fill("complete@example.test");
  await page.locator('input[name="password"]').fill("PurchaseTest123"); await page.getByRole("button", { name: "ورود به حساب", exact: true }).click();
  await expect(page).toHaveURL(/\/account\?returnTo=/);
  await page.getByRole("link", { name: "بازگشت به انتخاب سفر و اقدام دوباره" }).click();
  await expect(page).toHaveURL(/\/flights\/flight-one\/passengers\?travelers=2/);
});
test("session expiration is rechecked instead of trusting an earlier visit", async ({ page }) => {
  await account(page, "complete"); await openServicePage(page, "/flights"); await page.context().clearCookies();
  await page.getByRole("button", { name: "انتخاب پرواز", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "برای ادامه وارد حساب شوید" })).toBeVisible();
});
test("network failure fails closed and retry recovers without duplicate actions", async ({ page }) => {
  await openServicePage(page, "/flights");
  await page.route("**/api/account/purchase-eligibility", route => route.abort());
  await page.getByRole("button", { name: "انتخاب پرواز", exact: true }).click();
  const error = page.getByRole("dialog", { name: "بررسی اطلاعات انجام نشد" }); await expect(error).toBeVisible();
  await page.unroute("**/api/account/purchase-eligibility"); await error.getByRole("button", { name: "تلاش دوباره" }).click();
  await expect(page.getByRole("dialog", { name: "برای ادامه وارد حساب شوید" })).toBeVisible();
});
test("profile read error does not allow selection and dialogs fit mobile with accessible controls", async ({ page }) => {
  await account(page, "broken"); await openServicePage(page, "/flights"); await page.getByRole("button", { name: "انتخاب پرواز", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "بررسی اطلاعات انجام نشد" })).toBeVisible();
  await page.context().clearCookies(); await page.reload(); await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole("button", { name: "انتخاب پرواز", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "برای ادامه وارد حساب شوید" }); await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox(); expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(360);
  const axe = await new AxeBuilder({ page }).include('dialog[open], [role="dialog"]').analyze(); expect(axe.violations.filter(v => ["critical", "serious"].includes(v.impact || ""))).toEqual([]);
});

test("selection inside a details modal is gated without closing public details", async ({ page }) => {
  await openServicePage(page, "/flights"); await page.getByRole("button", { name: "جزئیات پرواز و شرایط پرداخت" }).click();
  await page.getByRole("button", { name: "انتخاب این پرواز" }).click();
  const gate = page.getByRole("dialog", { name: "برای ادامه وارد حساب شوید" }); await expect(gate).toBeVisible();
  await page.keyboard.press("Escape"); await expect(gate).not.toBeVisible();
  await expect(page.getByRole("button", { name: "انتخاب این پرواز" })).toBeFocused();
});

test("duplicate selection clicks use a single eligibility request", async ({ page }) => {
  await account(page, "complete"); await openServicePage(page, "/flights");
  let checks = 0;
  await page.route("**/api/account/purchase-eligibility", route => {
    checks++;
    return route.continue();
  });
  await page.getByRole("button", { name: "انتخاب پرواز", exact: true }).evaluate(button => { (button as HTMLButtonElement).click(); (button as HTMLButtonElement).click(); });
  await expect(page.getByRole("dialog")).toContainText("چند نفر همراهت هستند"); expect(checks).toBe(1);
});

test("dashboard travel requests are gated but support and direct profile checks are not bypassed", async ({ page }) => {
  await account(page, "incomplete"); await openServicePage(page, "/dashboard/requests");
  await page.getByText("ثبت درخواست سفر یا پیام پشتیبانی", { exact: true }).click();
  await page.getByLabel("موضوع", { exact: true }).fill("درخواست آزمایشی");
  await page.getByLabel("توضیحات", { exact: true }).fill("توضیحات آزمایشی");
  await page.getByRole("button", { name: "ثبت درخواست در پنل", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "اطلاعات حساب را تکمیل کنید" })).toBeVisible();
  await page.keyboard.press("Escape");
  const direct = await page.request.post("/api/finance/requests", { headers: { Origin: "http://127.0.0.1:3167" }, form: { kind: "travel", title: "آزمایشی", body: "آزمایشی" } });
  expect(direct.status()).toBe(403); expect(await direct.json()).toMatchObject({ code: "PROFILE_REQUIRED" });
  await page.getByRole("combobox", { name: "نوع درخواست", exact: true }).selectOption("support");
  const response = page.waitForResponse(r => r.url().endsWith("/api/finance/requests") && r.request().method() === "POST");
  await page.getByRole("button", { name: "ثبت درخواست در پنل", exact: true }).click();
  expect((await response).status()).toBe(200);
  await expect(page.getByText("درخواست شما ثبت شد؛ پاسخ کارشناس را در همین بخش می‌بینید.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("completing and saving the profile returns to the selected flight", async ({ page }) => {
  await account(page, "incomplete"); await openServicePage(page, "/flights?travelers=2&adults=2&children=0&infants=0");
  await page.getByRole("button", { name: "انتخاب پرواز", exact: true }).click();
  await page.getByRole("dialog").getByRole("link", { name: "تکمیل پروفایل" }).click();
  await expect(page).toHaveURL(/\/account\?returnTo=/);
  const returnUrl = new URL(page.url()).search;
  await completePurchaseProfile(page, `/account${returnUrl}`);
  await page.getByRole("link", { name: "بازگشت به انتخاب سفر و اقدام دوباره" }).click();
  await expect(page).toHaveURL(/flight-one\/passengers\?travelers=2/);
  await expect(page.locator('input[name^="first_name_"]')).toHaveCount(2);
});

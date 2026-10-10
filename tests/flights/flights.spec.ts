import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("domestic and international search, currency budgets, details and selection", async ({ page }) => {
  await page.goto("/flights");
  await expect(page.getByRole("button", { name: "پرواز داخلی", exact: true })).toHaveAttribute("aria-pressed", "true");
  const cards = page.locator('article[aria-label^="پرواز"]');
  await expect(cards).toHaveCount(2);
  await page.screenshot({ path: "test-results/flights-desktop.png", fullPage: true });
  await page.getByLabel("مقصد", { exact: true }).selectOption("کیش");
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("۷۵۰٬۰۰۰ تومان");
  await cards.locator("summary").click();
  await expect(cards).toContainText("۱۲ قسط برابر");
  await page.getByRole("button", { name: "انتخاب پرواز", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("تهران به کیش");
  await page.getByRole("button", { name: "ثبت درخواست این پرواز", exact: true }).click();
  await expect(page.getByRole("link", { name: "ورود و تکمیل اطلاعات", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.getByRole("button", { name: "انتخاب پرواز", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "پرواز خارجی", exact: true }).click();
  await expect(page.getByLabel("مقصد", { exact: true })).toHaveValue("");
  await expect(cards).toHaveCount(2);
  await page.getByLabel("واحد پول", { exact: true }).selectOption("USD");
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("۳۰ دلار");
  await page.getByLabel(/حداکثر مبلغ هر قسط/).fill("29");
  await expect(cards).toHaveCount(0);
  await page.getByRole("button", { name: "پاک‌کردن فیلترهای بیشتر" }).click();
  await expect(cards).toHaveCount(1);
  await page.reload();
  await expect(page.getByLabel("واحد پول", { exact: true })).toHaveValue("USD");
});

test("round-trip, empty states and mobile accessibility", async ({ page }) => {
  await page.goto("/flights?scope=domestic&trip_type=round-trip");
  const cards = page.locator('article[aria-label^="پرواز"]');
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("پرواز برگشت");
  await page.getByLabel("تاریخ برگشت", { exact: true }).fill("2030-01-16");
  await expect(page.getByRole("heading", { name: "برای این انتخاب پروازی پیدا نشد" })).toBeVisible();
  await page.getByLabel("تاریخ برگشت", { exact: true }).fill("");
  for (const width of [1440, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(cards).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  const accessibility = await new AxeBuilder({ page }).include("main").analyze();
  expect(accessibility.violations.filter(item => item.impact === "critical" || item.impact === "serious")).toEqual([]);
  await page.screenshot({ path: "test-results/flights-mobile.png", fullPage: true });
});

test("admin changes are reflected in flight offers and content", async ({ page }) => {
  const origin = "http://127.0.0.1:3144";
  const response = await page.request.get(origin + "/admin/login");
  const token = (await response.text()).match(/name="csrf" value="([^"]+)"/)![1];
  await page.request.post(origin + "/admin/login", { form: { csrf: token, username: "flighttest", password: "Flight-test-only-Password-4689" } });
  await page.goto(origin + "/admin/catalog/tickets?edit=flight-test-kish");
  await expect(page.getByLabel("مبلغ هر یک از ۱۲ قسط", { exact: false })).toBeVisible();
  await page.locator('[name="monthly_installment"]').fill("800000");
  await expect(page.locator('[name="price"]')).toHaveValue("12600000");
  await page.getByRole("button", { name: "ذخیره محتوا" }).click();
  await page.goto("/flights?scope=domestic&destination=کیش");
  await expect(page.locator('article[aria-label^="پرواز"]')).toContainText("۸۰۰٬۰۰۰ تومان");
  await page.goto(origin + "/admin/catalog/flight-content");
  await page.locator('[name="placement"]').selectOption("faq");
  await page.locator('[name="title"]').fill("پرسش آزمایشی مدیریت پرواز");
  await page.locator('[name="body"]').fill("پاسخ ثبت‌شده از پنل پرواز");
  await page.locator('[name="status"]').selectOption("published");
  await page.getByRole("button", { name: "ذخیره محتوا" }).click();
  await page.goto("/flights");
  await page.getByText("پرسش آزمایشی مدیریت پرواز", { exact: true }).click();
  await expect(page.getByText("پاسخ ثبت‌شده از پنل پرواز", { exact: true })).toBeVisible();
});

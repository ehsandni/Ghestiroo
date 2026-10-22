import { observeHomeSearch, homeSearchQuery } from "../home-inline-search";
import { expect, test, type Page } from "@playwright/test";

test.beforeEach(({ page }) => observeHomeSearch(page));

async function chooseStation(page: Page, label: "مبدأ" | "مقصد", city: string) {
  const form = page.getByRole("form", { name: "جست‌وجوی بلیط قطار" });
  await form.evaluate(element => element.addEventListener("submit", () => element.setAttribute("data-observed-submit", "true"), { once: true }));
  await form.getByRole("button", { name: new RegExp(`^${label}:`) }).click();
  const dialog = page.getByRole("dialog");
  const input = dialog.getByRole("textbox", { name: "جست‌وجوی شهر یا ایستگاه" });
  await input.fill(city);
  await input.press("Enter");
  await expect(dialog).toBeVisible();
  await expect(form).not.toHaveAttribute("data-observed-submit", "true");
  await input.press("ArrowDown");
  await dialog.getByRole("button", { name: new RegExp(city) }).press("Enter");
  await expect(dialog).not.toBeVisible();
}

test("home train form preserves scoped selections and transfers the real rail query", async ({ page }) => {
  await page.goto("/home");
  const scope = page.getByRole("group", { name: "محدودهٔ سفر", exact: true });
  await scope.getByRole("button", { name: "داخلی", exact: true }).click();
  await page.getByRole("tab", { name: "قطار", exact: true }).click();
  const form = page.getByRole("form", { name: "جست‌وجوی بلیط قطار" });
  await chooseStation(page, "مبدأ", "تهران");
  await chooseStation(page, "مقصد", "مشهد");
  await form.getByRole("checkbox", { name: "کوپه دربست می‌خواهم" }).check();
  await form.getByRole("button", { name: /^تعداد مسافران:/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "افزایش کودک", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "تأیید مسافران" }).click();
  await page.getByRole("tab", { name: "هتل", exact: true }).click();
  await page.getByRole("tab", { name: "قطار", exact: true }).click();
  await expect(form.getByRole("button", { name: /^مقصد:/ })).toContainText("مشهد");
  await scope.getByRole("button", { name: "خارجی", exact: true }).click();
  await expect(form.getByRole("button", { name: "جست‌وجو", exact: true })).toBeDisabled();
  await expect(page.getByText("در حال حاضر جست‌وجوی قطار فقط برای مسیرهای داخلی فعال است.")).toBeVisible();
  await scope.getByRole("button", { name: "داخلی", exact: true }).click();
  await expect(form.getByRole("button", { name: /^تعداد مسافران:/ })).toContainText("۲ مسافر");
  await expect(form.getByRole("checkbox", { name: "کوپه دربست می‌خواهم" })).toBeChecked();
  await expect(page).toHaveURL(/\/home$/);
  await form.getByRole("button", { name: "جست‌وجو", exact: true }).click();
  await homeSearchQuery(page);
  const query = (await homeSearchQuery(page));
  expect(Object.fromEntries(query)).toMatchObject({ origin: "rail-test-tehran", destination: "rail-test-mashhad", private: "1", adults: "1", children: "1", infants: "0", infant_seats: "0", trip: "one", months: "6" });
  await expect(page.getByRole("button", { name: /^مقصد:/ })).toContainText("مشهد");
});

test("home rail round-trip uses the existing calendar, validation and return-date query", async ({ page }) => {
  await page.goto("/home");
  await page.getByRole("group", { name: "محدودهٔ سفر", exact: true }).getByRole("button", { name: "داخلی", exact: true }).click();
  await page.getByRole("tab", { name: "قطار", exact: true }).click();
  const form = page.getByRole("form", { name: "جست‌وجوی بلیط قطار" });
  await form.getByRole("button", { name: "رفت‌وبرگشت", exact: true }).click();
  await form.getByRole("button", { name: "جست‌وجو", exact: true }).click();
  await expect(page.getByRole("region", { name: "جست‌وجوی سفر", exact: true }).getByRole("alert")).toContainText("تاریخ برگشت معتبر");
  await form.getByRole("button", { name: /^تاریخ رفت:/ }).click();
  await page.getByRole("dialog").getByRole("spinbutton", { name: "سال شمسی" }).press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(/\/home$/);
  await page.getByRole("dialog").getByLabel("ورود مستقیم تاریخ میلادی").fill("2030-01-10");
  await expect(form.getByRole("button", { name: /^تاریخ رفت:/ })).toBeFocused();
  await form.getByRole("button", { name: /^تاریخ برگشت:/ }).click();
  await expect(page.getByRole("dialog").getByLabel("ورود مستقیم تاریخ میلادی")).toHaveAttribute("min", "2030-01-10");
  await page.getByRole("dialog").getByLabel("ورود مستقیم تاریخ میلادی").fill("2030-01-15");
  await form.getByRole("button", { name: "جست‌وجو", exact: true }).click();
  await homeSearchQuery(page);
  expect(Object.fromEntries((await homeSearchQuery(page)))).toMatchObject({ trip: "round", date: "2030-01-10", return_date: "2030-01-15" });
});

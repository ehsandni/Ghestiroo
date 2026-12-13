import { observeHomeSearch, homeSearchQuery } from "../home-inline-search";
import { expect, test } from "@playwright/test";

test.beforeEach(({ page }) => observeHomeSearch(page));

for (const trip of ["one-way", "round"] as const) {
  test(`home bus ${trip} hands actual catalog place IDs and dates to bus results`, async ({ page }) => {
    await page.goto("/home");
    const search = page.getByRole("region", { name: "جست‌وجوی سفر", exact: true });
    await search.getByRole("group", { name: "محدودهٔ سفر", exact: true }).getByRole("button", { name: "داخلی", exact: true }).click();
    await search.getByRole("tab", { name: "اتوبوس", exact: true }).click();
    const form = search.getByRole("form", { name: "جست‌وجوی اتوبوس داخلی", exact: true });
    for (const [label, city] of [["مبدأ", "تهران"], ["مقصد", "اصفهان"]]) {
      await form.getByRole("button", { name: new RegExp(`^${label}:`) }).click();
      await page.getByRole("dialog").getByRole("button", { name: new RegExp(`^${city} همه پایانه‌های معتبر شهر`) }).click();
    }
    await form.getByRole("button", { name: /^تعداد مسافران(?::|$)/ }).click();
    const passengerDialog = page.getByRole("dialog", { name: "تعداد مسافران" });
    await passengerDialog.getByRole("button", { name: "افزودن مسافر", exact: true }).click();
    await passengerDialog.getByRole("button", { name: "تأیید مسافران", exact: true }).click();
    if (trip === "round") await form.getByRole("button", { name: "رفت‌وبرگشت", exact: true }).click();
    for (const [label, date] of [["تاریخ رفت", "2030-01-10"], ...(trip === "round" ? [["تاریخ برگشت", "2030-01-12"]] : [])]) {
      await form.getByRole("button", { name: new RegExp(`^${label}:`) }).click();
      await page.getByRole("dialog").getByLabel("ورود مستقیم تاریخ میلادی").fill(date);
    }
    await search.getByRole("tab", { name: "پرواز", exact: true }).click();
    await search.getByRole("tab", { name: "اتوبوس", exact: true }).click();
    await expect(form.getByRole("button", { name: /^مبدأ(?::|$)/ })).toHaveAccessibleName("مبدأ: تهران");
    await expect(form.getByText("۲ مسافر", { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/home$/);
    await form.getByRole("button", { name: "جست‌وجوی اتوبوس", exact: true }).click();
    await homeSearchQuery(page);
    const query = (await homeSearchQuery(page));
    expect(Object.fromEntries(query)).toMatchObject({
      scope: "domestic", trip, origin: "city:tehran", destination: "city:isfahan",
      date: "2030-01-10", travelers: "2", months: "6",
    });
    expect(query.get("return_date")).toBe(trip === "round" ? "2030-01-12" : null);
    await expect(page.getByRole("form", { name: "جست‌وجوی اتوبوس داخلی", exact: true }).getByRole("button", { name: /^مقصد(?::|$)/ })).toHaveAccessibleName("مقصد: اصفهان");
  });
}

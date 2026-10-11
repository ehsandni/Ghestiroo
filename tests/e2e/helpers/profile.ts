import { expect, type Page } from "@playwright/test";

export async function completePurchaseProfile(page: Page, accountUrl = "/account") {
  await page.goto(accountUrl);
  await page.locator("#profile-nationalId").fill("0012345679");
  await page.getByRole("radio", { name: "زن", exact: true }).check();
  await page.locator("#profile-address").fill("تهران، خیابان نمونه، پلاک 12");
  await page.locator("#profile-postalCode").fill("0123456789");
  await page.locator("#profile-birthDate").click();
  const calendar = page.getByRole("dialog", { name: "انتخاب تاریخ تولد", exact: true });
  await calendar.getByRole("button", { name: "انتخاب سال", exact: true }).click();
  for (let i = 0; i < 20 && !await calendar.getByRole("button", { name: "۱۳۷۵", exact: true }).count(); i++) await calendar.getByRole("button", { name: "سال‌های قبل", exact: true }).click();
  await calendar.getByRole("button", { name: "۱۳۷۵", exact: true }).click();
  await calendar.getByRole("group", { name: "ماه تولد", exact: true }).getByRole("button", { name: "شهریور", exact: true }).click();
  await calendar.getByRole("button", { name: "۱۵ شهریور ۱۳۷۵", exact: true }).click();
  await page.getByRole("button", { name: "ذخیرهٔ اطلاعات", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "پروفایل شما تکمیل و ذخیره شد" })).toBeVisible();
}

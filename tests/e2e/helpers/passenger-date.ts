import { expect, type Page } from "@playwright/test";

/** Choose the visible passenger calendar instead of filling its hidden API value. */
export async function choosePassengerDate(page: Page, name: string, iso: string) {
  const input = page.locator(`input[name="${name}"]`);
  const expiry = name.startsWith("expiry");
  const date = new Date(`${iso}T00:00:00Z`);
  const parts = new Intl.DateTimeFormat(expiry ? "en-US-u-ca-gregory-nu-latn" : "en-US-u-ca-persian-nu-latn", {
    timeZone: "UTC", year: "numeric", month: "numeric", day: "numeric",
  }).formatToParts(date);
  const part = (kind: string) => Number(parts.find(item => item.type === kind)?.value);
  const year = part("year"), month = part("month");
  const faYear = year.toLocaleString("fa-IR", { useGrouping: false });
  await input.locator("..").getByRole("button").first().click();
  const calendar = page.getByRole("dialog", { name: expiry ? "تاریخ اعتبار گذرنامه (میلادی)" : "تاریخ تولد (شمسی)", exact: true });
  await calendar.getByRole("button", { name: "انتخاب سال", exact: true }).click();
  const target = calendar.getByRole("button", { name: faYear, exact: true });
  for (let index = 0; index < 25 && !await target.count(); index++) {
    const first = await calendar.getByRole("group", { name: "سال تولد", exact: true }).getByRole("button").first().innerText();
    const firstYear = Number(first.replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 1776)));
    await calendar.getByRole("button", { name: year < firstYear ? "سال‌های قبل" : "سال‌های بعد", exact: true }).click();
  }
  await target.click();
  await calendar.getByRole("group", { name: "ماه تولد", exact: true }).getByRole("button").nth(month - 1).click();
  await calendar.locator(`button[data-day="${date.getTime()}"]`).click();
  await expect(calendar).not.toBeVisible();
  await expect(input).toHaveValue(iso);
}

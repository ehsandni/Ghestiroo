import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { FlightSearchPage } from "./search.page";

test("city dialogs search admin routes, support keyboard selection and restore focus", async ({ page }) => {
  const search = new FlightSearchPage(page);
  await search.goto();
  await search.open("مبدأ");
  await expect(search.dialog).toHaveAccessibleName("انتخاب مبدأ");
  await expect(search.cityQuery).toBeFocused();
  await search.cityQuery.fill("THR");
  await expect(search.city("تهران")).toBeVisible();
  await search.cityQuery.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(search.city("تهران")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(search.dialog).toHaveCount(0);
  await expect(search.field("مبدأ")).toBeFocused();
  await expect(search.field("مبدأ")).toContainText("تهران");
  await search.open("مقصد");
  await search.cityQuery.fill("كيش");
  await expect(search.city("کیش")).toBeVisible();
  await expect(search.city("مشهد")).toHaveCount(0);
  await search.city("کیش").click();
  await expect(search.cards).toHaveCount(1);
  await expect(page).toHaveURL(/destination=/);
  await search.open("مقصد");
  await search.cityQuery.fill("شهر ناموجود");
  await expect(search.status).toContainText("پیدا نشد");
  await search.cityQuery.press("Enter");
  await expect(search.dialog).toBeVisible();
  await search.close();
  await expect(search.field("مقصد")).toBeFocused();
  await expect(search.field("مقصد")).toContainText("کیش");
  await search.selectCity("مبدأ", "همه مبدأها");
  await expect(search.field("مقصد")).toHaveAttribute("data-filled","false");
  await search.international.click();
  await search.open("مقصد");
  await expect(search.city("استانبول")).toBeVisible();
  await expect(search.city("کیش")).toHaveCount(0);
  await search.cityQuery.fill("IST");
  await expect(search.city("استانبول")).toBeVisible();
  const axe = await new AxeBuilder({ page }).include('dialog[open], [role="dialog"]').analyze();
  expect(axe.violations.filter(v => ["critical", "serious"].includes(v.impact || ""))).toEqual([]);
  await page.screenshot({ path: "test-results/flight-city-dialog-desktop.png" });
});

test("Persian calendar validates dates and clears a return before the new departure",async({page})=>{
  const search=new FlightSearchPage(page);
  await search.goto("?trip_type=round-trip&departure=2030-01-10&return_date=2030-01-15");
  await search.open("تاریخ رفت");
  const month=search.dialog.getByRole("combobox",{name:"انتخاب ماه",exact:true});
  await expect(month).toHaveValue(String(1408*12+9));
  await search.nextMonth(); await expect(month).toHaveValue(String(1408*12+10));
  await search.previousMonth();
  await search.dialog.getByRole("button",{name:/^۲۱ دی ۱۴۰۸/}).click();
  await expect(search.field("تاریخ رفت")).toBeFocused();
  await search.setDate("تاریخ رفت","2030-01-16");
  await expect(page).not.toHaveURL(/return_date=/);
  await search.open("تاریخ برگشت");
  await expect(search.day("۲۶ دی ۱۴۰۸")).toBeDisabled();
  await expect(search.day("۲۷ دی ۱۴۰۸")).toBeEnabled();
  await search.directDate.fill("2030-01-15");
  await expect(search.alert).toBeVisible();
  await expect(search.dialog).toBeVisible();
  await search.directDate.fill("2030-01-16");
  await expect(page).toHaveURL(/return_date=2030-01-16/);
  await search.clearDate("تاریخ برگشت");
  await expect(page).not.toHaveURL(/return_date=/);
  await search.clearDate("تاریخ رفت");
  await expect(page).not.toHaveURL(/departure=/);
  await search.open("تاریخ رفت");
  await month.selectOption({index:0});
  await expect(search.dialog.getByRole("button",{name:"ماه قبل",exact:true})).toBeDisabled();
  await search.directDate.fill("2020-01-01");
  await expect(search.alert).toBeVisible();
  await search.close(); await search.open("تاریخ رفت");
  await expect(search.alert).toHaveCount(0);
});

test("search dialogs fit mobile, trap focus and close on backdrop without changing filters", async ({ page }) => {
  const search = new FlightSearchPage(page);
  await search.goto("?trip_type=round-trip&departure=2030-01-10");
  for (const width of [1440, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 800 });
    for (const label of ["مبدأ", "مقصد", "تاریخ رفت", "تاریخ برگشت", "تعداد مسافران"]) {
      await search.open(label);
      await expect(search.dialog).toBeVisible();
      expect(await search.fitsViewport()).toBe(true);
      await page.keyboard.press("Shift+Tab");
      expect(await search.focusIsInside()).toBe(true);
      await search.close();
      await expect(search.field(label)).toBeFocused();
    }
  }
  await search.open("تاریخ رفت");
  const axe = await new AxeBuilder({ page }).include('dialog[open], [role="dialog"]').analyze();
  expect(axe.violations.filter(v => ["critical", "serious"].includes(v.impact || ""))).toEqual([]);
  await page.screenshot({ path: "test-results/flight-calendar-dialog-mobile.png" });
  await search.close();
  await expect(search.dialog).toHaveCount(0);
  await expect(page).toHaveURL(/departure=2030-01-10/);
  await expect(search.field("تاریخ رفت")).toBeFocused();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await search.open("تاریخ رفت");
  await page.screenshot({ path: "test-results/flight-calendar-dialog-desktop.png" });
  await page.mouse.click(1,1);
  await expect(search.dialog).toHaveCount(0);
});

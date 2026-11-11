import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { HotelImportsPage } from "./imports.page";

function workbook(id: string, invalid = false) {
  // Application workbook generation, not a delivered spreadsheet artifact.
  return execFileSync(process.platform === "win32" ? "python" : "python3", ["-c", `import io,sys; from openpyxl import load_workbook; w=load_workbook('services/admin/assets/hotel-import-template.xlsx'); s=w['Hotels']; s.delete_rows(2,s.max_row); s.append(['${id}','هتل آزمایشی مرورگر','تهران','تهران','آدرس آزمایشی',${invalid ? 7 : 5},'لوکس','BB','Double','استخر|پارکینگ','معرفی کوتاه','','','','','منتشرشده',True,'یادداشت خصوصی']); b=io.BytesIO(); w.save(b); sys.stdout.buffer.write(b.getvalue())`]);
}

test("download, preview and confirm a hotel through the actual admin UI", async ({ page }, testInfo) => {
  const imports = new HotelImportsPage(page);
  await imports.login();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "دانلود قالب Excel هتل", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("hotel-import-template.xlsx");
  await imports.preview(workbook("HTL-browser-success"));
  await expect(page.getByText("هتل جدید", { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("preview-desktop.png"), fullPage: true });
  await imports.apply();
  await expect(page.getByText("هتل اضافه شد", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /تأیید و ثبت نهایی/ })).toHaveCount(0);
});

test("invalid rows block confirmation and the import view fits mobile", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const imports = new HotelImportsPage(page);
  await imports.login();
  await imports.preview(workbook("HTL-browser-invalid", true));
  await expect(page.getByText("نیازمند اصلاح", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /تأیید و ثبت نهایی/ })).toHaveCount(0);
  const report = page.locator("#import-preview [data-import-issues]>summary");
  await report.click();
  const popup = page.getByRole("dialog", { name: "گزارش خطای ورود Excel" });
  await expect(popup).toBeVisible();
  await expect(popup).toContainText("ردیف ۲ Excel");
  await expect(popup).toContainText("هتل آزمایشی مرورگر");
  await page.keyboard.press("Escape");
  await expect(popup).not.toBeVisible();
  await expect(report).toBeFocused();
  await expect(page.getByLabel("فایل تکمیل‌شده هتل‌ها")).toHaveValue(/hotels.xlsx$/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  await page.screenshot({ path: testInfo.outputPath("preview-mobile-error.png"), fullPage: true });
});

test("tour header errors stay under their form and show exact cells in a popup without navigation", async ({ page }) => {
  const imports = new HotelImportsPage(page);
  await imports.login();
  await page.getByLabel("تور موجود").selectOption("tour-import-browser");
  const upload = page.locator('#tour-price-import input[type="file"]');
  const invalid = execFileSync(process.platform === "win32" ? "python" : "python3", ["-c", "import io,sys; from openpyxl import Workbook; w=Workbook(); s=w.active; s.title='قیمت تور'; s.append(['departure_date','نام هتل','room','service','DBL']); s.append(['2030-01-01','هتل تست','','ALL',190]); b=io.BytesIO(); w.save(b); sys.stdout.buffer.write(b.getvalue())"]);
  await upload.setInputFiles({ name: "rates.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: invalid });
  let navigations = 0;
  page.on("framenavigated", frame => { if (frame === page.mainFrame()) navigations++; });
  await page.getByRole("button", { name: "بررسی قیمت‌ها", exact: true }).click();
  const report = page.locator('#tour-price-import [data-import-issues]>summary');
  await expect(report).toBeVisible();
  await report.click();
  const popup = page.getByRole("dialog", { name: "گزارش خطای ورود Excel" });
  await expect(popup).toContainText("سلول B1");
  await expect(popup).toContainText("hotel_name");
  await expect(page.locator('#tour-price-import select[name="tour_id"]')).toHaveValue("tour-import-browser");
  await expect(upload).toHaveValue(/rates.xlsx$/);
  await page.getByRole("button", { name: "بستن گزارش خطا" }).click();
  await expect(report).toBeFocused();
  expect(navigations).toBe(0);
  const corrected = execFileSync(process.platform === "win32" ? "python" : "python3", ["-c", "import io,sys; from openpyxl import Workbook; w=Workbook(); s=w.active; s.title='قیمت تور'; s.append(['departure_date','hotel_name','room','service','DBL']); s.append(['2030-01-01','هتل ثبت نشده','','190',190]); b=io.BytesIO(); w.save(b); sys.stdout.buffer.write(b.getvalue())"]);
  await upload.setInputFiles({ name: "corrected.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: corrected });
  await page.getByRole("button", { name: "بررسی قیمت‌ها", exact: true }).click();
  await expect(report).toHaveCount(0);
  const rowReport = page.locator('#tour-price-preview [data-import-issues]>summary');
  await rowReport.click();
  await expect(popup).toContainText("ردیف ۲ Excel");
  await expect(popup).toContainText("ستون service");
  await expect(popup).toContainText("هتل ثبت نشده");
  await page.keyboard.press("Escape");
  await expect(page.locator('#tour-price-import [role="alert"]')).toContainText("فایل دارای خطاست");
  await expect(page.getByRole("button", { name: "تأیید و ثبت قیمت‌ها", exact: true })).toHaveCount(0);
  await page.route("**/admin/imports/tour-prices/preview", route => route.abort("failed"));
  await page.getByRole("button", { name: "بررسی قیمت‌ها", exact: true }).click();
  await expect(report).toBeVisible();
  await report.click();
  await expect(popup).toBeVisible();
  await expect(upload).toHaveValue(/corrected.xlsx$/);
});

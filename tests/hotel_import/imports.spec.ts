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
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  await page.screenshot({ path: testInfo.outputPath("preview-mobile-error.png"), fullPage: true });
});

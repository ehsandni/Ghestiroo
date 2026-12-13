import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { TourAdminPage, TourDetailPage } from "./tour-detail.page";

const completeDomestic = "departure=D1&transport=T1&hotel=H1&months=12&travelers=1";

// This isolated suite runs Next in development; the first detail/quote routes compile on demand.
test.describe.configure({ timeout: 60_000 });

test("hotel, duration and traveler choices recalculate the authoritative tour quote", async ({ page }) => {
  const detail = new TourDetailPage(page);
  await detail.open();
  await expect(detail.request).toHaveCount(0);
  await detail.chooseTransport("پرواز رفت‌وبرگشت صبح");
  await detail.chooseHotel("هتل آرامش");
  await detail.expectAmounts("۳٬۱۵۰٬۰۰۰", "۱٬۰۵۳٬۵۰۰", "۱۵٬۷۹۲٬۰۰۰");
  await detail.acceptance.check();
  await expect(detail.request).toBeEnabled();
  await detail.choosePeriod("۶ ماه");
  await detail.expectAmounts("۳٬۱۵۰٬۰۰۰", "۱٬۶۶۶٬۰۰۰", "۱۳٬۱۴۶٬۰۰۰");
  await expect(detail.acceptance).not.toBeChecked();
  await expect(detail.request).toBeDisabled();
  await detail.setTravelers(2);
  await detail.expectAmounts("۶٬۳۰۰٬۰۰۰", "۳٬۳۳۲٬۰۰۰", "۲۶٬۲۹۲٬۰۰۰");
  await detail.chooseHotel("هتل چشم‌انداز");
  await detail.expectAmounts("۸٬۷۰۰٬۰۰۰", "۴٬۶۰۱٬۳۳۴", "۳۶٬۳۰۸٬۰۰۴");
  await detail.expectSelection({ departure: "D1", transport: "T1", hotel: "H2", months: "6", travelers: "2" });
});

test("changing the date clears incompatible options and a transport only exposes its hotels", async ({ page }) => {
  const detail = new TourDetailPage(page);
  await detail.open("tour-10", completeDomestic);
  await detail.expectAmounts("۱۵٬۷۹۲٬۰۰۰");
  await detail.closePayment();
  await expect(detail.hotels.locator("article").filter({hasText:"اتاق اقتصادی ویژه اتوبوس"})).toHaveCount(0);
  await detail.chooseTransport("اتوبوس رفت‌وبرگشت VIP");
  await expect(detail.request).toHaveCount(0);
  await detail.chooseHotel("هتل آرامش", "اتاق اقتصادی ویژه اتوبوس");
  await detail.expectAmounts("۱٬۹۵۰٬۰۰۰", "۶۵۲٬۱۶۷", "۹٬۷۷۶٬۰۰۴");
  await detail.closePayment();
  await detail.departures.getByRole("radio").nth(1).check();
  await expect(detail.transports.getByRole("radio", { name: /اتوبوس رفت‌وبرگشت VIP/ })).toHaveCount(0);
  await expect(detail.hotels.getByRole("radio", { name: /اتاق اقتصادی ویژه اتوبوس/ })).toHaveCount(0);
  await expect(detail.transports.getByRole("radio", { name: /پرواز ویژه نوبت دوم/ })).toBeChecked();
  await expect(detail.hotels.locator("article").filter({hasText:"اتاق دوتخته نوبت دوم"})).toHaveAttribute("data-selected","true");
  await detail.chooseHotel("هتل چشم‌انداز", "اتاق دوتخته نوبت دوم");
  await detail.expectSelection({ departure: "D2", transport: "T4", hotel: "H4" });
  await detail.expectAmounts("۵٬۲۵۰٬۰۰۰", "۱٬۷۵۵٬۸۳۳", "۲۶٬۳۱۹٬۹۹۶");
});

test("a shared tour URL restores the complete selection after reload", async ({ page }) => {
  const detail = new TourDetailPage(page);
  await detail.open("tour-10", "departure=D1&transport=T2&hotel=H2&months=4&travelers=3");
  await expect(detail.quote).toContainText("هتل چشم‌انداز");
  await expect(detail.quote).toContainText("قطار رفت‌وبرگشت چهار تخته");
  await expect(detail.periods.getByRole("radio", { name: "۴ ماه", exact: true })).toBeChecked();
  expect(new URL(page.url()).searchParams.get("travelers")).toBe("3");
  await detail.expectAmounts("۱۱٬۲۵۰٬۰۰۰", "۸٬۱۳۷٬۵۰۰", "۴۳٬۸۰۰٬۰۰۰");
  await page.reload();
  await detail.expectAmounts("۱۱٬۲۵۰٬۰۰۰", "۸٬۱۳۷٬۵۰۰", "۴۳٬۸۰۰٬۰۰۰");
  await detail.expectSelection({ departure: "D1", transport: "T2", hotel: "H2", months: "4", travelers: "3" });
});

test("international quotes itemize the visa in the tour currency without rial conversion copy", async ({ page }) => {
  const detail = new TourDetailPage(page);
  await detail.open("tour-12", "departure=D1&transport=T1&hotel=H1&months=12&travelers=1");
  await detail.expectAmounts("۲۸۵", "۹۵", "۱٬۴۲۵");
  await detail.quote.locator("summary").filter({hasText:"ریز هزینه‌های سفر"}).click();
  await expect(detail.quote).toContainText("ویزا");
  await expect(detail.quote).toContainText("۱۰۰");
  await expect(detail.quote).toContainText("یورو");
  await expect(detail.quote).toContainText("نرخ تومانی هنوز ثبت نشده");
  await expect(page.getByRole("main")).not.toContainText("ریال");
  await expect(page.getByRole("main")).not.toContainText("TEST-ONLY-PRIVATE");
  await detail.choosePeriod("۶ ماه");
  await detail.expectAmounts("۲۸۵", "۱۵۱", "۱٬۱۹۱");
});

test("request requires the existing account gate and keeps the exact tour return selection", async ({ page }) => {
  const detail = new TourDetailPage(page);
  await detail.open("tour-10", completeDomestic);
  await detail.expectAmounts("۱۵٬۷۹۲٬۰۰۰");
  await detail.acceptance.check();
  await detail.request.click();
  const gate = page.getByRole("dialog", { name: "برای ادامه وارد حساب شوید" });
  await expect(gate).toBeVisible();
  const login = gate.getByRole("link", { name: /ورود به حساب/ });
  const loginUrl = new URL(await login.getAttribute("href") || "", page.url());
  const accountUrl = new URL(loginUrl.searchParams.get("next") || "", page.url());
  const returnTo = accountUrl.searchParams.get("next") || accountUrl.searchParams.get("returnTo");
  expect(returnTo).toContain("/tours/tour-10?");
  for (const [key, value] of new URLSearchParams(completeDomestic)) {
    expect(new URL(returnTo!, page.url()).searchParams.get(key)).toBe(value);
  }
  await page.keyboard.press("Escape");
  await expect(detail.request).toBeFocused();
});

test("saving selectable package pricing in admin updates its public itemized quote", async ({ page }) => {
  const admin = new TourAdminPage(page);
  const detail = new TourDetailPage(page);
  await test.step("sign in to the disposable admin", () => admin.login());
  let editing = false;
  try {
    await test.step("open the configured domestic package", () => admin.edit("tour-10"));
    editing = true;
    await test.step("save the new service rate", () => admin.saveServices("600000"));
    await detail.open("tour-10", completeDomestic);
    await detail.expectAmounts("۶۰۰٬۰۰۰", "۳٬۱۸۰٬۰۰۰", "۱٬۰۶۳٬۵۳۳", "۱۵٬۹۴۲٬۳۹۶");
  } finally {
    // Restore even after an assertion failure; other detail tests never depend on this edit.
    if (editing && !page.isClosed()) {
      await admin.edit("tour-10");
      await admin.saveServices("500000");
    }
  }
});

for (const width of [1440, 390, 360]) {
  test(`tour detail supports accessible keyboard selection without overflow at ${width}px`, async ({ page }, info) => {
    const detail = new TourDetailPage(page);
    await page.setViewportSize({ width, height: 950 });
    await detail.open("tour-10", completeDomestic);
    await detail.expectAmounts("۱۵٬۷۹۲٬۰۰۰");
    const sixMonths = detail.periods.getByRole("radio", { name: "۶ ماه", exact: true });
    await sixMonths.focus();
    await sixMonths.press("Space");
    await expect(sixMonths).toBeChecked();
    await detail.expectAmounts("۱۳٬۱۴۶٬۰۰۰");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: info.outputPath(`tour-detail-${width}.png`), fullPage: true });
  });
}

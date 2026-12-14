import { test, expect, type Page } from "@playwright/test";
import { createHmac } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { HotelSearchPopups } from "./search-popups.page";
const detail = "/hotels/hotel-kish?date=2030-01-10&until=2030-01-13&rooms=2&travelers=4&months=6";
async function account(page: Page) {
  const payload = Buffer.from(JSON.stringify({ userId: "11111111-1111-4111-8111-111111111111", version: 0, expiresAt: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url");
  const signature = createHmac("sha256", "hotel-test-only-session-secret-at-least-32-characters").update(payload).digest("base64url");
  await page.context().addCookies([{ name: "ghestiroo_session", value: `${payload}.${signature}`, url: "http://127.0.0.1:3158", httpOnly: true, sameSite: "Lax" }]);
}
test("scope, province and country choices reflect published hotels", async ({ page }) => {
  await page.goto("/hotels");
  await page.getByRole("link", { name: /^کیش/ }).click();
  await expect(page.getByRole("article", { name: "هتل ساحل آرام", exact: true })).toBeVisible();
  await expect(page.getByRole("article", { name: "هتل باغ شیراز" })).toHaveCount(0);
  await page.goto("/hotels?scope=international");
  await page.getByRole("link", { name: /^استانبول/ }).click();
  await expect(page.getByRole("article", { name: "هتل بسفر استانبول" })).toBeVisible();
  await expect(page.getByRole("article", { name: "هتل ساحل آرام" })).toHaveCount(0);
  await page.getByRole("combobox", { name: "واحد قیمت", exact: true }).selectOption("USD");
  await expect(page).toHaveURL(url => url.searchParams.get("currency") === "USD");
  // This fixture intentionally has no published exchange rate: never invent a payable price.
  await page.getByRole("article",{name:"هتل بسفر استانبول",exact:true}).getByRole("link",{name:"هتل بسفر استانبول",exact:true}).click();
  await expect(page.getByRole("main")).toContainText("اعلام نرخ تومانی برای محاسبه و پرداخت لازم است.");
  await page.reload(); expect(new URL(page.url()).searchParams.get("scope")).toBe("international");
});
test("period changes update amounts and persist in detail navigation", async ({ page }) => {
  await page.goto("/hotels?destination=city:کیش");
  const card = page.getByRole("article", { name: "هتل ساحل آرام", exact: true });
  await expect(card).toBeVisible();
  await page.getByRole("group", { name: "تعداد اقساط", exact: true }).getByRole("button", { name: "۳ ماه", exact: true }).click();
  await expect(page.getByRole("group",{name:"تعداد اقساط",exact:true}).getByRole("button",{name:"۳ ماه",exact:true})).toHaveAttribute("aria-pressed","true");
  await card.getByRole("link", { name: "هتل ساحل آرام", exact: true }).click();
  const room=page.getByRole("article",{name:"اتاق دوتخته رو به باغ",exact:true});
  await expect(room).toContainText("۹۰۰٬۰۰۰ تومان");
  const threeMonthPrice=await room.innerText();
  await page.getByRole("group",{name:"تعداد اقساط",exact:true}).getByRole("button",{name:"۶ ماه",exact:true}).click();
  await expect(room).not.toHaveText(threeMonthPrice);
  await page.getByRole("group",{name:"تعداد اقساط",exact:true}).getByRole("button",{name:"۳ ماه",exact:true}).click();
  await expect(page).toHaveURL(url => decodeURIComponent(url.pathname).endsWith("--hotel-kish") && url.searchParams.get("months") === "3");
  await expect(page.getByRole("heading", { level: 1, name: "هتل ساحل آرام", exact: true })).toBeVisible();
  await expect(page.getByRole("group", { name: "تعداد اقساط", exact: true }).getByRole("button", { name: "۳ ماه", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.goBack();
  await expect(page).toHaveURL(url => url.pathname === "/hotels" && url.searchParams.get("months") === "3");
  await expect(card).toBeVisible();
  await expect(page.getByRole("group", { name: "تعداد اقساط", exact: true }).getByRole("button", { name: "۳ ماه", exact: true })).toHaveAttribute("aria-pressed", "true");
});
test("stay search applies dates and guest capacity", async ({ page }) => {
  const search = new HotelSearchPopups(page);
  await search.open("/hotels/hotel-kish");
  await search.enterDate("تاریخ ورود", "2030-01-10");
  await search.enterDate("تاریخ خروج", "2030-01-13");
  await search.guests.click();
  await search.counter("افزایش", "مهمان").click({ clickCount: 2 });
  await search.confirmGuests();
  await search.submit();
  await expect(page.getByRole("article", { name: "اتاق دوتخته رو به باغ", exact: true })).toHaveCount(0);
  await expect(page.getByRole("article", { name: "سوئیت خانوادگی", exact: true })).toContainText("۱ اتاق × ۳ شب");
  await page.goBack();
  await search.expectDate("تاریخ ورود", "");
  await expect(page.getByRole("article", { name: "اتاق دوتخته رو به باغ", exact: true })).toBeVisible();
  await page.goForward();
  await search.expectDate("تاریخ ورود", "2030-01-10");
  await expect(search.guests).toContainText("۴ مهمان، ۱ اتاق");
});
test("guest booking guard preserves the hotel, room, dates and period", async ({ page }) => {
  await page.goto(detail);
  const room = page.getByRole("article", { name: "اتاق دوتخته رو به باغ", exact: true });
  await room.getByRole("button", { name: "رزرو این اتاق", exact: true }).click();
  const dialog = page.getByRole("dialog"); await expect(dialog).toBeVisible();
  const href = await dialog.getByRole("link", { name: /ورود به حساب/ }).getAttribute("href");
  const accountUrl = new URL(new URL(href!, "http://local").searchParams.get("next")!, "http://local");
  const returnTo = new URL(accountUrl.searchParams.get("returnTo")!, "http://local");
  expect(returnTo.pathname).toBe("/hotels/hotel-kish"); expect(returnTo.searchParams.get("room")).toBe("double"); expect(returnTo.searchParams.get("rooms")).toBe("2");
  await page.keyboard.press("Escape"); await expect(dialog).not.toBeVisible();
  await expect(room.getByRole("button", { name: "رزرو این اتاق", exact: true })).toBeFocused();
});
test("complete account sends an authoritative hotel request and can track it", async ({ page }) => {
  await account(page); await page.goto(detail);
  await page.getByRole("article", { name: "اتاق دوتخته رو به باغ", exact: true }).getByRole("button", { name: "رزرو این اتاق", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "خلاصهٔ درخواست رزرو" }); await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("۵٬۴۰۰٬۰۰۰ تومان");
  await dialog.getByRole("button", { name: "تأیید و ارسال درخواست رزرو", exact: true }).click();
  await expect(page).toHaveURL(/\/checkout\/[a-f0-9]{32}$/);
  await expect(page.getByRole("region", { name: "خلاصهٔ انتخاب سفر" })).toContainText("رزرو هتل هتل ساحل آرام");
});
test("keyboard details and accessibility", async ({ page }) => {
  await page.goto(detail);
  await expect(page.locator("#hotel-about:visible dt").filter({ hasText: "نمای اتاق" })).toBeVisible();
  await expect(page.locator("#hotel-about:visible dd").filter({ hasText: "رو به باغ" })).toBeVisible();
  await expect(page.locator("#main-content")).not.toContainText("PRIVATE");
  const room = page.getByRole("article", { name: "اتاق دوتخته رو به باغ", exact: true });
  await room.locator("summary").filter({ hasText: "جزئیات اتاق" }).focus(); await page.keyboard.press("Enter");
  await expect(room.getByText("شرایط لغو آزمایشی؛ فقط برای بررسی رابط.", { exact: true })).toBeVisible();
  const results = await new AxeBuilder({ page }).include("#main-content").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);
});
for (const width of [1440, 1024, 768, 390, 360]) test(`hotel listing and rooms fit ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 1000 });
  const listing = "/hotels?results=1";
  for (const path of [listing, detail]) {
    await page.goto(path); await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    if(width<640 && path===listing) await page.locator("summary").filter({hasText:"فیلتر هتل‌ها"}).click();
    if(width>=640) await expect(page.getByRole("group", { name: "تعداد اقساط", exact: true }).getByRole("button", { name: "۱۲ ماه", exact: true })).toBeVisible();
    if(width<640 && path===listing) { await expect(page.getByRole("button",{name:"اعمال فیلترها"})).toBeVisible(); await page.locator("summary").filter({hasText:"فیلتر هتل‌ها"}).click(); }
    if (path === listing) {
      const cards = page.locator("article[aria-label]");
      const rows = await cards.evaluateAll(elements => elements.map(element => Math.round(element.getBoundingClientRect().top)));
      expect(rows.filter(top => top === rows[0])).toHaveLength(Math.min(rows.length,width>760?3:width>420?2:1));
      const card = page.getByRole("article", { name: "هتل ساحل آرام", exact: true });
      // Payment cards now include a deposit amount control. Check that their content
      // and action fit without clipping instead of enforcing the former summary-only height.
      expect(await card.evaluate(element => element.scrollHeight <= element.clientHeight + 1)).toBe(true);
      await expect(card).not.toContainText(/گزینهٔ اتاق|اتاق موجود/);
      const reserve = card.getByRole("link", { name: "مشاهده هتل ساحل آرام", exact: true });
      expect((await reserve.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await expect(card.getByRole("heading",{level:3})).toHaveText("هتل ساحل آرام");
      const cardBox = (await card.boundingBox())!, actionBox = (await reserve.boundingBox())!;
      expect(actionBox.y + actionBox.height).toBeLessThanOrEqual(cardBox.y + cardBox.height + 1);
      if (width === 1440 || width === 390) {
        await card.scrollIntoViewIfNeeded();
        await expect.poll(() => card.locator("img").evaluate(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0)).toBe(true);
        await card.screenshot({ path: testInfo.outputPath("hotel-card.png") });
      }
    }
    if (width === 1440 || width === 390) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await page.screenshot({ path: testInfo.outputPath(path === listing ? "hotels.png" : "rooms.png"), fullPage: true });
    }
  }
});

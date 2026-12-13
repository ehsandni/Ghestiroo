import { expect, test } from "@playwright/test";
import { HotelSearchPopups } from "./search-popups.page";

test("destination popup searches published places and respects hotel scope", async ({ page }) => {
  const search = new HotelSearchPopups(page);
  await search.open();
  await search.destination.click();
  await expect(search.destinationSearch).toBeFocused();
  await search.destinationSearch.fill("ناشناخته");
  await search.expectNoMatches();
  await search.destinationSearch.fill("كيش");
  await search.destinationSearch.press("ArrowDown");
  await page.keyboard.press("Enter");
  await search.expectDestination("کیش");
  await expect(search.destination).toBeFocused();
  await expect(page).toHaveURL(url => url.searchParams.get("destination") === "city:کیش");
  await search.destination.click();
  await search.chooseDestination("هرمزگان", "استان‌ها");
  await search.expectDestination("هرمزگان");
  await search.chooseScope("خارجی");
  await search.destination.click();
  await search.destinationSearch.fill("کیش");
  await search.expectNoMatches();
  await search.destinationSearch.fill("ترکیه");
  await search.chooseDestination("ترکیه", "کشورها");
  await search.expectDestination("ترکیه");
});

test("Persian calendar and Gregorian entry enforce hotel stay boundaries", async ({ page }) => {
  const search = new HotelSearchPopups(page);
  await search.open();
  await search.openDate("تاریخ ورود");
  const today = (await search.directDate.getAttribute("min"))!;
  const yesterday = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
  await expect(search.day(today)).toBeEnabled();
  await search.directDate.fill(yesterday);
  await expect(search.alert).toContainText("گذشته");
  await search.showMonth("1408", "10");
  await search.day("2030-01-10").click();
  await search.expectDate("تاریخ ورود", "2030-01-10");
  await search.openDate("تاریخ خروج");
  await expect(search.day("2030-01-10")).toBeDisabled();
  await expect(search.directDate).toHaveAttribute("min", "2030-01-11");
  await expect(search.directDate).toHaveAttribute("max", "2030-02-09");
  await search.directDate.fill("2030-02-10");
  await expect(search.alert).toContainText("۱ تا ۳۰ شب");
  await search.nextMonth.click();
  await expect(search.day("2030-02-10")).toBeDisabled();
  await search.day("2030-02-09").click();
  await search.expectDate("تاریخ خروج", "2030-02-09");
  await search.submit();
  await expect(page).toHaveURL(url => url.searchParams.get("date") === "2030-01-10" && url.searchParams.get("until") === "2030-02-09");
});

test("changing or clearing arrival removes an invalid departure", async ({ page }) => {
  const search = new HotelSearchPopups(page);
  await search.open();
  await search.enterDate("تاریخ ورود","2030-01-10");
  await search.enterDate("تاریخ خروج","2030-01-13");
  await search.enterDate("تاریخ ورود", "2030-02-01");
  await search.expectDate("تاریخ خروج", "");
  await search.enterDate("تاریخ خروج", "2030-02-03");
  await search.clearDate("تاریخ ورود");
  await search.expectDate("تاریخ ورود", "");
  await search.expectDate("تاریخ خروج", "");
});

test("guest popup confirms counts, cancels drafts and enforces room limits", async ({ page }) => {
  const search = new HotelSearchPopups(page);
  await search.open();
  await search.guests.click();
  await expect(search.dialog.getByRole("button",{name:/حذف اتاق/})).toHaveCount(0);
  await search.counter("افزایش","مهمان").click();
  await search.escape();
  await expect(search.guests).toContainText("۲ مهمان، ۱ اتاق");
  await search.guests.click();
  for(let i=0;i<4;i++) await search.counter("افزایش","اتاق").click();
  await expect(search.counter("افزایش","اتاق")).toBeDisabled();
  await expect(search.dialog.getByRole("button",{name:"کاهش بزرگسال اتاق 2",exact:true})).toBeDisabled();
  await search.confirmGuests();
  await expect(search.guests).toContainText("۶ مهمان، ۵ اتاق");
  await search.submit();
  await expect(page).toHaveURL(url=>url.searchParams.get("rooms")==="5" && url.searchParams.get("travelers")==="6");
});

for (const width of [1440, 360]) test(`hotel selection dialogs fit the viewport and are accessible at ${width}px`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: width === 360 ? 740 : 1000 });
  const search = new HotelSearchPopups(page);
  await search.open();
  await search.destination.click();
  await search.expectFitsViewport();
  await search.expectAccessible();
  await search.screenshot(testInfo.outputPath("destination-popup.png"));
  await search.escape();
  await expect(search.destination).toBeFocused();
  await search.openDate("تاریخ ورود");
  await search.expectFitsViewport();
  await search.expectAccessible();
  await search.screenshot(testInfo.outputPath("calendar-popup.png"));
  await search.close();
  await expect(search.date("تاریخ ورود")).toBeFocused();
  await search.guests.click();
  await search.expectFitsViewport();
  await search.expectAccessible();
  await search.screenshot(testInfo.outputPath("guests-popup.png"));
  await page.mouse.click(5, 5);
  await expect(search.dialog).toBeHidden();
  await expect(search.guests).toBeFocused();
});

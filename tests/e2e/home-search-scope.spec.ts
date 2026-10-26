import { observeHomeSearch, homeSearchQuery } from "../home-inline-search";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { HotelSearchPopups } from "../hotels/search-popups.page";

test.beforeEach(({ page }) => observeHomeSearch(page));

const domesticServices = ["پرواز", "تور", "قطار", "اتوبوس", "هتل", "پیشنهاد هوشمند"];
const internationalServices = ["پرواز", "تور", "قطار", "اتوبوس", "هتل", "ویزا", "پیشنهاد هوشمند"];

function searchControls(page: Page) {
  const search = page.getByRole("region", { name: "جست‌وجوی سفر", exact: true });
  const scope = search.getByRole("group", { name: "محدودهٔ سفر", exact: true });
  return {
    search,
    domestic: scope.getByRole("button", { name: "داخلی", exact: true }),
    international: scope.getByRole("button", { name: "خارجی", exact: true }),
    tabs: search.getByRole("tablist", { name: "نوع خدمت سفر", exact: true })
  };
}

test("home search changes available services and remembers each scope's destination", async ({ page }) => {
  await page.goto("/home");
  const { search, domestic, international, tabs } = searchControls(page);
  const destination = search.getByRole("button", { name: /^مقصد:/ });
  async function chooseDestination(value: string) {
    await destination.click();
    const input = page.getByRole("dialog", { name: "انتخاب مقصد", exact: true }).getByRole("textbox", { name: "جست‌وجوی مقصد", exact: true });
    await input.fill(value);
    await input.press("Enter");
  }

  await expect(international).toHaveAttribute("aria-pressed", "true");
  await expect(domestic).toHaveAttribute("aria-pressed", "false");
  await expect(tabs.getByRole("tab")).toHaveText(internationalServices);
  await expect(destination).toContainText("همه مقصدها");
  await chooseDestination("استانبول");
  await tabs.getByRole("tab", { name: "ویزا", exact: true }).click();
  const visaType = search.getByRole("combobox", { name: "نوع ویزا", exact: true });
  await visaType.selectOption({ label: "توریستی" });
  await expect(visaType).toHaveValue("tourist");

  await domestic.click();
  await expect(domestic).toHaveAttribute("aria-pressed", "true");
  await expect(international).toHaveAttribute("aria-pressed", "false");
  await expect(tabs.getByRole("tab")).toHaveText(domesticServices);
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText("تور");
  await expect(visaType).toHaveCount(0);
  await expect(destination).toContainText("همه مقصدها");
  await chooseDestination("شیراز");
  await tabs.getByRole("tab", { name: "هتل", exact: true }).click();

  await international.click();
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText("هتل");
  await expect(tabs.getByRole("tab")).toHaveText(internationalServices);
  await tabs.getByRole("tab", { name: "تور", exact: true }).click();
  await expect(destination).toContainText("استانبول");
  await domestic.click();
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText("تور");
  await expect(destination).toContainText("شیراز");
  await expect(page).toHaveURL(/\/home$/);
});

test("domestic hotel search retains scope and trip choices in the existing hotel route", async ({ page }) => {
  await page.goto("/home");
  const { search, domestic, tabs } = searchControls(page);
  const stay = new HotelSearchPopups(page);
  await domestic.click();
  await tabs.getByRole("tab", { name: "هتل", exact: true }).click();
  await stay.enterDate("تاریخ ورود", "2030-01-10");
  await stay.enterDate("تاریخ خروج", "2030-01-13");
  await stay.guests.click();
  await stay.counter("افزایش", "مهمان").click();
  await stay.confirmGuests();
  await expect(search.getByRole("combobox", { name: "بودجه یا نوع درخواست", exact: true })).toHaveCount(0);
  await stay.submit();

  await homeSearchQuery(page);
  expect(Object.fromEntries((await homeSearchQuery(page)))).toMatchObject({
    scope: "domestic",
    date: "2030-01-10",
    until: "2030-01-13",
    travelers: "3",
    rooms: "1",
    months: "6"
  });
});

test("home train keeps its domestic draft and explains unavailable international routes", async ({ page }) => {
  await page.goto("/home");
  const { search, domestic, international, tabs } = searchControls(page);
  await domestic.click();
  await tabs.getByRole("tab", { name: "قطار", exact: true }).click();
  const form = search.getByRole("form", { name: "جست‌وجوی بلیط قطار", exact: true });
  await form.getByRole("button", { name: "رفت‌وبرگشت", exact: true }).click();
  for (const [label, value] of [["تاریخ رفت", "2030-01-10"], ["تاریخ برگشت", "2030-01-12"]]) {
    await form.getByRole("button", { name: new RegExp(`^${label}:`) }).click();
    await page.getByRole("dialog", { name: label, exact: true }).getByLabel("ورود مستقیم تاریخ میلادی").fill(value);
  }
  await form.getByRole("button", { name: /^تعداد مسافران:/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "افزایش بزرگسال", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "تأیید مسافران", exact: true }).click();
  await international.click();
  await expect(tabs.getByRole("tab", { selected: true })).toHaveText("قطار");
  await expect(search.getByRole("status")).toContainText("جست‌وجوی قطار فقط برای مسیرهای داخلی فعال است");
  await expect(form.getByRole("button", { name: "جست‌وجو", exact: true })).toBeDisabled();
  await domestic.click();
  await expect(form.getByRole("button", { name: "رفت‌وبرگشت", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(form.getByRole("button", { name: /^تعداد مسافران:/ })).toHaveAccessibleName("تعداد مسافران: ۲ نفر");
  await expect(page).toHaveURL(/\/home$/);
  await form.getByRole("button", { name: "جست‌وجو", exact: true }).click();
  await homeSearchQuery(page);
  expect(Object.fromEntries((await homeSearchQuery(page)))).toMatchObject({ trip: "round", date: "2030-01-10", return_date: "2030-01-12", adults: "2" });
});

for (const targetScope of ["domestic", "international"] as const) {
  test(`home bus search retains the ${targetScope} draft and requires actual catalog places`, async ({ page }) => {
    await page.goto("/home");
    const { search, domestic, international, tabs } = searchControls(page);
    await tabs.getByRole("tab", { name: "اتوبوس", exact: true }).click();
    if (targetScope === "domestic") await domestic.click();
    const form = search.getByRole("form", { name: `جست‌وجوی اتوبوس ${targetScope === "domestic" ? "داخلی" : "خارجی"}`, exact: true });
    await expect(search.getByRole("combobox", { name: "تاریخ سفر", exact: true })).toHaveCount(0);
    await expect(search.getByRole("combobox", { name: "بودجه یا نوع درخواست", exact: true })).toHaveCount(0);
    await form.getByRole("button", { name: /^تعداد مسافران:/ }).click();
    const passengers = page.getByRole("dialog", { name: "تعداد مسافران", exact: true });
    await passengers.getByRole("button", { name: "افزودن مسافر", exact: true }).click();
    await passengers.getByRole("button", { name: "تأیید مسافران", exact: true }).click();
    await form.getByRole("button", { name: "رفت‌وبرگشت", exact: true }).click();
    await form.getByRole("button", { name: /^تاریخ رفت:/ }).click();
    await page.getByRole("dialog", { name: "تاریخ رفت", exact: true }).getByLabel("ورود مستقیم تاریخ میلادی").fill("2030-01-10");
    await form.getByRole("button", { name: /^تاریخ برگشت:/ }).click();
    await page.getByRole("dialog", { name: "تاریخ برگشت", exact: true }).getByLabel("ورود مستقیم تاریخ میلادی").fill("2030-01-12");
    await (targetScope === "domestic" ? international : domestic).click();
    await expect(search.locator('[data-service-search="bus"]').getByText("۱ مسافر", { exact: true })).toBeVisible();
    await (targetScope === "domestic" ? domestic : international).click();
    await expect(form.getByText("۲ مسافر", { exact: true })).toBeVisible();
    await expect(form.getByRole("button", { name: "رفت‌وبرگشت", exact: true })).toHaveAttribute("aria-pressed", "true");
    await form.getByRole("button", { name: /^تاریخ برگشت:/ }).click();
    await expect(page.getByRole("dialog", { name: "تاریخ برگشت", exact: true }).getByLabel("ورود مستقیم تاریخ میلادی")).toHaveValue("2030-01-12");
    await page.getByRole("dialog", { name: "تاریخ برگشت", exact: true }).press("Escape");
    const origin = form.getByRole("button", { name: /^مبدأ:/ });
    await origin.click();
    const places = page.getByRole("dialog", { name: "انتخاب مبدأ", exact: true });
    await places.getByRole("textbox", { name: "جست‌وجوی شهر یا پایانه", exact: true }).fill("شهر ناموجود");
    await expect(places.getByText("شهر یا پایانه‌ای برای این مسیر پیدا نشد.")).toBeVisible();
    await places.press("Escape");
    await expect(origin).toBeFocused();
    await form.getByRole("button", { name: "جست‌وجوی اتوبوس", exact: true }).click();
    await expect(form.getByRole("alert")).toHaveText("شهر یا پایانه معتبر مبدأ و مقصد را انتخاب کنید.");
    await expect(page).toHaveURL(/\/home$/);
  });
}

test("bus scope keeps date and passenger count, resets incompatible filters and supports browser history", async ({ page }) => {
  await page.goto("/buses?scope=international&date=2030-01-10&travelers=3&budget=100&company=foreign-only");
  const scope = page.getByRole("group", { name: "محدودهٔ سفر اتوبوس", exact: true });
  await expect(scope.getByRole("button", { name: "اتوبوس خارجی", exact: true })).toHaveAttribute("aria-pressed", "true");
  await scope.getByRole("button", { name: "اتوبوس داخلی", exact: true }).click();
  const query = new URL(page.url()).searchParams;
  expect(query.get("scope")).toBe("domestic");
  expect(query.get("date")).toBe("2030-01-10");
  expect(query.get("travelers")).toBe("3");
  expect(query.has("company")).toBe(false);
  expect(query.has("budget")).toBe(false);
  await page.goBack();
  await expect(scope.getByRole("button", { name: "اتوبوس خارجی", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(new URL(page.url()).searchParams.get("budget")).toBe("100");
  await page.goForward();
  await expect(scope.getByRole("button", { name: "اتوبوس داخلی", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("bus installment selection defaults to six and survives scope, reload and history", async ({ page }) => {
  await page.goto("/buses?scope=domestic&travelers=3&results=1");
  const six = page.getByRole("group", { name: "تعداد اقساط", exact: true }).getByRole("button", { name: "۶ ماه", exact: true });
  const nine = page.getByRole("group", { name: "تعداد اقساط", exact: true }).getByRole("button", { name: "۹ ماه", exact: true });
  await expect(six).toHaveAttribute("aria-pressed", "true");
  await nine.click();
  await expect(page).toHaveURL(/months=9/);
  await page.getByRole("group", { name: "محدودهٔ سفر اتوبوس", exact: true }).getByRole("button", { name: "اتوبوس خارجی", exact: true }).click();
  await expect(nine).toHaveAttribute("aria-pressed", "true");
  expect(new URL(page.url()).searchParams.get("travelers")).toBe("3");
  await page.reload();
  await expect(nine).toHaveAttribute("aria-pressed", "true");
  await six.focus();
  await six.press("Space");
  await expect(six).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/months=6/);
  await page.goBack();
  await expect(nine).toHaveAttribute("aria-pressed", "true");
  await page.goForward();
  await expect(six).toHaveAttribute("aria-pressed", "true");
});

for (const width of [1440, 360]) {
  test(`home search scope and all domestic services are keyboard accessible at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/home");
    const { search, domestic, international, tabs } = searchControls(page);
    await domestic.focus();
    await domestic.press("Space");
    await expect(domestic).toBeFocused();
    await expect(domestic).toHaveAttribute("aria-pressed", "true");
    await expect(tabs.getByRole("tab")).toHaveText(domesticServices);
    await tabs.scrollIntoViewIfNeeded();
    for (const tab of await tabs.getByRole("tab").all()) {
      await expect(tab).toBeVisible();
      await expect(tab).toBeInViewport();
      await expect(tab).toBeEnabled();
      await tab.focus();
      await tab.press("Enter");
      await expect(tab).toBeFocused();
      await expect(tab).toHaveAttribute("aria-selected", "true");
      await expect(tabs.getByRole("tab", { selected: true })).toHaveCount(1);
    }
    for (const [key, expectedLabel] of [
      ["Home", "پرواز"],
      ["ArrowLeft", "تور"],
      ["ArrowRight", "پرواز"],
      ["ArrowRight", "پیشنهاد هوشمند"],
      ["ArrowLeft", "پرواز"],
      ["End", "پیشنهاد هوشمند"]
    ] as const) {
      await tabs.getByRole("tab", { selected: true }).press(key);
      const activeTab = tabs.getByRole("tab", { name: expectedLabel, exact: true });
      await expect(activeTab).toBeFocused();
      await expect(activeTab).toHaveAttribute("aria-selected", "true");
      await expect(activeTab).toHaveAttribute("tabindex", "0");
      await expect(tabs.locator('[role="tab"][tabindex="0"]')).toHaveCount(1);
      expect(await tabs.getByRole("tab", { selected: false }).evaluateAll((elements) =>
        elements.every((element) => element.getAttribute("tabindex") === "-1")
      )).toBe(true);
    }
    expect(await tabs.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const accessibility = await new AxeBuilder({ page })
      .include("section[aria-label='جست‌وجوی سفر']")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(accessibility.violations).toEqual([]);
    await search.screenshot({
      path: testInfo.outputPath(`domestic-search-${width}.png`),
      style: "body > header, .skip-link { visibility: hidden !important; }"
    });

    await international.focus();
    await international.press("Enter");
    await expect(international).toBeFocused();
    await expect(international).toHaveAttribute("aria-pressed", "true");
    await expect(tabs.getByRole("tab")).toHaveText(internationalServices);
  });
}


for (const width of [1440, 390]) {
  test(`bus search opens matching place/date/passenger dialogs at ${width}px`, async ({ page }) => {
    await page.setViewportSize({width,height:900});
    await page.goto("/buses?scope=domestic&travelers=20");
    const search=page.getByRole("region",{name:"جست‌وجوی اتوبوس",exact:true});
    const passengerTrigger=search.getByRole("button",{name:/^تعداد مسافران:/});
    await passengerTrigger.click();
    const passengers=page.getByRole("dialog",{name:"تعداد مسافران",exact:true});
    await expect(passengers.getByRole("button",{name:"افزودن مسافر",exact:true})).toBeDisabled();
    await passengers.getByRole("button",{name:"کم‌کردن مسافر",exact:true}).click();
    await passengers.press("Escape");
    await expect(passengerTrigger).toBeFocused();
    await expect(passengerTrigger).toHaveText(/۲۰ مسافر/);
    await passengerTrigger.click();
    await passengers.getByRole("button",{name:"کم‌کردن مسافر",exact:true}).click();
    await passengers.getByRole("button",{name:"تأیید مسافران",exact:true}).click();
    await expect(passengerTrigger).toHaveText(/۱۹ مسافر/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await search.getByRole("button",{name:"رفت‌وبرگشت",exact:true}).click();
    const origin=search.getByRole("button",{name:/^مبدأ:/});
    await origin.click();
    const places=page.getByRole("dialog",{name:"انتخاب مبدأ",exact:true});
    await expect(places).toBeVisible();
    await places.getByRole("textbox",{name:"جست‌وجوی شهر یا پایانه",exact:true}).fill("شهر آزمایشی ناموجود");
    await expect(places.getByText("شهر یا پایانه‌ای برای این مسیر پیدا نشد.")).toBeVisible();
    await places.press("Escape");
    await expect(origin).toBeFocused();
    await search.getByRole("button",{name:/^مقصد:/}).click();
    await expect(page.getByRole("dialog",{name:"انتخاب مقصد",exact:true})).toBeVisible();
    await page.getByRole("button",{name:"بستن پنجره",exact:true}).click();
    await search.getByRole("button",{name:/^تاریخ رفت:/}).click();
    const dates=page.getByRole("dialog",{name:"تاریخ رفت",exact:true});
    await expect(dates).toBeVisible();
    await dates.getByLabel("ورود مستقیم تاریخ میلادی").fill("2030-01-10");
    await expect(dates).toHaveCount(0);
    await search.getByRole("button",{name:/^تاریخ برگشت:/}).click();
    const back=page.getByRole("dialog",{name:"تاریخ برگشت",exact:true});
    await expect(back.getByLabel("ورود مستقیم تاریخ میلادی")).toHaveAttribute("min","2030-01-10");
    await back.getByLabel("ورود مستقیم تاریخ میلادی").fill("2030-01-12");
    await search.getByRole("button",{name:"اتوبوس خارجی",exact:true}).click();
    expect(Object.fromEntries(new URL(page.url()).searchParams)).toMatchObject({trip:"round",date:"2030-01-10",return_date:"2030-01-12",travelers:"19",scope:"international"});
    await page.reload();
    await expect(search.getByRole("button",{name:"رفت‌وبرگشت",exact:true})).toHaveAttribute("aria-pressed","true");
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });
}

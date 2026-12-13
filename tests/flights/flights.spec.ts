import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { purchaseAccount } from "../purchase-guard/account";
import {choosePassengerDate} from "../e2e/helpers/passenger-date";
import { FlightSearchPage } from "./search.page";

test.beforeEach(async ({ page }) => {
  await purchaseAccount(page, "complete", "http://127.0.0.1:3154", "flight-test-only-session-secret-with-32-characters");
});

test("selectable flight installments update all totals and survive the passenger handoff", async ({ page }) => {
  await page.goto("/flights?trip_type=round-trip&results=1");
  const selector = page.getByRole("group", { name: "تعداد اقساط" });
  const card = page.locator('article[aria-label^="پرواز"]');
  await expect(selector.getByRole("button", { name: "۶ ماه" })).toHaveAttribute("aria-pressed", "true");
  for (const [months, monthly, total] of [[3, 2753333, 11259999], [4, 2170000, 11680000], [6, 1586667, 12520002], [9, 1197778, 13780002], [12, 1003333, 15039996]]) {
    await selector.getByRole("button", { name: `${months.toLocaleString("fa-IR")} ماه` }).click();
    await expect(card).toContainText(`${monthly.toLocaleString("fa-IR")} تومان`);
    await expect(card).toContainText(`${total.toLocaleString("fa-IR")} تومان`);
    await expect(card).toContainText("۳٬۰۰۰٬۰۰۰ تومان");
    await expect(page).toHaveURL(new RegExp(`months=${months}`));
  }
  await page.reload();
  await expect(selector.getByRole("button", { name: "۱۲ ماه" })).toHaveAttribute("aria-pressed", "true");
  await expect(card).toContainText("۱۲ قسطِ");
  await expect(card).not.toContainText("طرح ثابت");
  await selector.scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/flight-installments-desktop.png" });
  await card.getByRole("button", { name: "جزئیات پرواز و شرایط پرداخت" }).click();
  await expect(page.getByRole("dialog")).toContainText("۱۲ قسطِ");
  await page.getByRole("button", { name: "انتخاب این پرواز" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "افزایش تعداد بزرگسال" }).click();
  await expect(page.getByRole("dialog")).toContainText("۲٬۰۰۶٬۶۶۶ تومان");
  await page.getByRole("button", { name: /ادامه و تکمیل اطلاعات مسافران/ }).click();
  await expect(page).toHaveURL(/\/passengers\?.*months=12/);
  await expect(page.locator("aside")).toContainText("۱۲ قسط؛ مبلغ هر قسط مجموع");
  await expect(page.locator("aside")).toContainText("۲٬۰۰۶٬۶۶۶ تومان");
  await expect(page.locator("aside")).toContainText("۶٬۰۰۰٬۰۰۰ تومان");
  await page.goto("/flights/flight-test-shiraz/passengers?months=10");
  await expect(page.getByRole("heading", { name: "دوره اقساط این پرواز معتبر نیست" })).toBeVisible();
  await page.goto("/flights?scope=international&months=3&results=1");
  await expect(page.locator('article[aria-label^="پرواز"]').first()).toContainText("۱۶۵ دلار");
  await page.getByRole("button", { name: "پرواز داخلی", exact: true }).click();
  await expect(selector.getByRole("button", { name: "۳ ماه" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('article[aria-label^="پرواز"]').first()).toContainText("طرح ثابت:");
  for (const width of [1440, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    if(width<640 && !await page.getByRole("dialog").count()) await page.getByRole("button",{name:"فیلتر و شرایط پرداخت پرواز",exact:true}).click();
    await selector.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(selector.getByRole("button", { name: "۶ ماه" })).toBeVisible();
    await expect(selector.getByRole("button", { name: "۱۲ ماه" })).toBeVisible();
  }
  const axe = await new AxeBuilder({ page }).include('aside[aria-label="فیلترهای پرواز"]').analyze();
  expect(axe.violations.filter(item => ["critical", "serious"].includes(item.impact || ""))).toEqual([]);
  await page.screenshot({ path: "test-results/flight-installments-mobile.png" });
});

test("admin controls the default period and previews formula prices", async ({ page }) => {
  const origin = "http://127.0.0.1:3144";
  const login = await page.request.get(origin + "/admin/login");
  const token = (await login.text()).match(/name="csrf" value="([^"]+)"/)![1];
  await page.request.post(origin + "/admin/login", { form: { csrf: token, username: "flighttest", password: "Flight-test-only-Password-4689" } });
  await page.goto(origin + "/admin/settings#flight-installments");
  const flightInstallments = page.locator("#flight-installments");
  await expect(flightInstallments.locator('[name="default_months"]')).toHaveValue("6");
  await flightInstallments.locator('[name="default_months"]').selectOption("12");
  await page.getByRole("button", { name: "ذخیره پیش‌فرض پرواز" }).click();
  await page.goto("/flights?trip_type=round-trip&results=1");
  await expect(page.getByRole("button", { name: "۱۲ ماه" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('article[aria-label^="پرواز"]')).toContainText("۱٬۰۰۳٬۳۳۳ تومان");
  await page.goto(origin + "/admin/settings#flight-installments");
  await flightInstallments.locator('[name="default_months"]').selectOption("6");
  await page.getByRole("button", { name: "ذخیره پیش‌فرض پرواز" }).click();
  await page.goto(origin + "/admin/catalog/tickets?edit=flight-test-shiraz");
  await expect(page.locator('[name="cash_price"]')).toHaveValue("10000000");
  await page.locator('[name="cash_price"] + [data-display-for="amount"]').fill("11000000");
  await expect(page.locator('[name="price"]')).toHaveValue("13771998");
  await expect(page.locator('[name="monthly_installment"]')).toHaveAttribute("readonly", "");
  await expect(page.locator('[data-flight-total]')).toContainText("۳ ماهه");
  await expect(page.locator('[data-flight-total]')).toContainText("۹ ماهه");
  await expect(page.locator('[data-flight-total]')).toContainText("۱۲ ماهه: هر قسط ۱٬۱۰۳٬۶۶۷ تومان");
  await page.getByRole("button", { name: "ذخیره محتوا" }).click();
  await expect(page).toHaveURL(url=>url.pathname.startsWith("/admin/catalog/") && !!url.searchParams.get("notice"));
  await page.goto("/flights?trip_type=round-trip&results=1");
  await expect(page.locator('article[aria-label^="پرواز"]')).toContainText("۱٬۷۴۵٬۳۳۳ تومان");
});

test("family picker rules, cancel, URL handoff and compact horizontal destinations", async ({ page }) => {
  await page.goto("/flights?results=1");
  const picker = page.getByRole("button", { name: /^تعداد مسافران(?::|$)/ });
  await picker.click();
  const popup = page.getByRole("dialog", { name: /^(هم‌سفرهای شما|انتخاب مسافران)$/ });
  const adultPlus = popup.getByRole("button", { name: "افزایش تعداد بزرگسال" });
  const adultMinus = popup.getByRole("button", { name: "کاهش تعداد بزرگسال" });
  const infantPlus = popup.getByRole("button", { name: "افزایش تعداد نوزاد" });
  await expect(adultMinus).toBeDisabled();
  await infantPlus.click();
  await expect(infantPlus).toBeDisabled();
  await adultPlus.click();
  await infantPlus.click();
  await expect(adultMinus).toBeDisabled();
  await popup.getByRole("button", { name: "کاهش تعداد نوزاد" }).click();
  await expect(adultMinus).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(picker).toBeFocused();
  await expect(picker).toContainText("۱ مسافر");
  await picker.click();
  await expect(popup.getByRole("group", { name: "تعداد نوزاد", exact: true })).toContainText("۰");
  await infantPlus.click();
  for (let i = 0; i < 8; i++) await popup.getByRole("button", { name: "افزایش تعداد کودک" }).click();
  await expect(adultPlus).toBeDisabled();
  await expect(popup.getByRole("button", { name: "افزایش تعداد کودک" })).toBeDisabled();
  await expect(popup).toContainText("۱۰ مسافر");
  for (let i = 0; i < 7; i++) await popup.getByRole("button", { name: "کاهش تعداد کودک" }).click();
  const axe = await new AxeBuilder({ page }).include('dialog[open], [role="dialog"]').analyze();
  expect(axe.violations.filter(item => ["critical", "serious"].includes(item.impact || ""))).toEqual([]);
  await popup.getByRole("button", { name: /^تأیید (مسافران|تعداد مسافر)$/ }).click();
  await expect(page).toHaveURL(/travelers=3&adults=1&children=1&infants=1/);
  await page.reload();
  await expect(picker).toHaveAccessibleName("تعداد مسافران: ۱ بزرگسال، ۱ کودک، ۱ نوزاد");
  await page.setViewportSize({ width: 360, height: 800 });
  await page.locator('.search-overview[aria-expanded="false"]').click();
  await picker.click();
  const box = await popup.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(360);
  await expect.poll(async()=>{const b=(await popup.boundingBox())!;return b.y+b.height;}).toBeLessThanOrEqual(800);
  await page.screenshot({ path: "test-results/flight-family-picker-mobile.png" });
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await new FlightSearchPage(page).selectCity("مقصد", "کیش");
  if(await page.getByRole("dialog").count()) await page.keyboard.press("Escape");
  await page.getByRole("button",{name:/^(مشاهده پروازها|جست‌وجوی پرواز)$/}).click();
  await expect(picker).toContainText("۳ مسافر");
  await page.getByRole("button", { name: "انتخاب پرواز", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("۳ مسافر");
  await page.getByRole("button", { name: /ادامه و تکمیل اطلاعات مسافران/ }).click();
  await expect(page).toHaveURL(/passengers\?travelers=3&adults=1&children=1&infants=1/);
  await expect(page.locator("legend").filter({ hasText: "بزرگسال" })).toHaveCount(1);
  await expect(page.locator("legend").filter({ hasText: "کودک" })).toHaveCount(1);
  await expect(page.locator("legend").filter({ hasText: "نوزاد" })).toHaveCount(1);
  await page.goto("/flights/flight-test-kish/passengers?travelers=3&adults=1&children=0&infants=2");
  await expect(page.getByRole("heading", { name: "ترکیب مسافران معتبر نیست" })).toBeVisible();
});

test("flight details dialog, hover, count and passenger handoff", async ({ page }) => {
  await page.goto("/flights?destination=کیش&results=1");
  const card = page.locator('article[aria-label^="پرواز"]');
  const border = await card.evaluate(element => getComputedStyle(element).borderColor);
  await card.hover();
  await expect.poll(() => card.evaluate(element => getComputedStyle(element).borderColor)).not.toBe(border);
  await page.screenshot({ path: "test-results/flight-card-hover.png", fullPage: true });
  await card.getByRole("button", { name: "جزئیات پرواز و شرایط پرداخت" }).click();
  await expect(page.getByRole("dialog")).toContainText("تغییر تاریخ پس از بررسی ظرفیت");
  await expect(page.getByRole("dialog")).toContainText("این پرواز فقط در محیط آزمایش محلی وجود دارد");
  const axe = await new AxeBuilder({ page }).include("dialog").analyze();
  expect(axe.violations.filter(item => ["critical", "serious"].includes(item.impact || ""))).toEqual([]);
  await page.screenshot({ path: "test-results/flight-details-dialog.png" });
  await page.getByRole("button", { name: "انتخاب این پرواز" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("چند نفر همراهت هستند؟");
  await dialog.getByRole("button", { name: "افزایش تعداد بزرگسال" }).click();
  await dialog.getByRole("button", { name: /ادامه و تکمیل اطلاعات مسافران/ }).click();
  await expect(page).toHaveURL(/flight-test-kish\/passengers\?travelers=2/);
  await expect(page.locator('input[name^="first_name_"]')).toHaveCount(2);
  await expect(page.locator('input[name^="latin_first_name_"]')).toHaveCount(0);
  for (const width of [1440, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  const formAxe = await new AxeBuilder({ page }).include("main").analyze();
  expect(formAxe.violations.filter(item => ["critical", "serious"].includes(item.impact || ""))).toEqual([]);
  await page.screenshot({ path: "test-results/flight-passengers-mobile.png", fullPage: true });
  await page.getByRole("button", { name: "جزئیات و شرایط پرواز" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.getByRole("dialog").evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "جزئیات و شرایط پرواز" })).toBeFocused();
});

test("passport form keeps data on failure and retries the same submission", async ({ page }) => {
  await page.goto("/flights/flight-test-istanbul/passengers?travelers=2&adults=1&children=1&infants=0");
  await expect(page.locator('[name="document_type_0"]')).toHaveValue("passport");
  const fields = { first_name: "آزمون", last_name: "مسافر", birth_date: "1990-01-01", nationality: "IR", document_number: "A12345678", expiry: "2031-01-01", latin_first_name: "Test", latin_last_name: "Traveler" };
  for (const [key, value] of Object.entries(fields)) if(key==="birth_date" || key==="expiry") await choosePassengerDate(page,`${key}_0`,value); else await page.locator(`[name="${key}_0"]`).fill(value);
  await page.locator('[name="gender_0"]').selectOption("female");
  for (const [key, value] of Object.entries({ ...fields, document_number: "B12345678" })) if(key==="birth_date" || key==="expiry") await choosePassengerDate(page,`${key}_1`,value); else await page.locator(`[name="${key}_1"]`).fill(value);
  await page.locator('[name="gender_1"]').selectOption("male");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /ادامه و بررسی شرایط خرید/ }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("مسافر ۲: تاریخ تولد با گروه کودک");
  await choosePassengerDate(page,"birth_date_1","2019-01-01");
  await page.context().clearCookies();
  await page.getByRole("button", { name: /ادامه و بررسی شرایط خرید/ }).click();
  await expect(page.getByRole("dialog", { name: "برای ادامه وارد حساب شوید" })).toBeVisible();
  await page.keyboard.press("Escape");
  await purchaseAccount(page, "complete", "http://127.0.0.1:3154", "flight-test-only-session-secret-with-32-characters");
  await expect(page.locator('[name="first_name_0"]')).toHaveValue("آزمون");
  let previousKey = "", attempts = 0;
  await page.route("**/api/flights/requests", async route => {
    const body = route.request().postDataJSON(); attempts++;
    expect(body.passengers[0].document_number).toBe("A12345678");
    expect(body.passengers[1].birth_date).toBe("2019-01-01");
    expect(body.travelers).toBe(2);
    expect(body.passenger_counts).toEqual({ adults: 1, children: 1, infants: 0 });
    expect(body.quote.currency).toBe("USD");
    expect(body.installment_months).toBe(6);
    if (attempts === 1) { previousKey = body.submission_key; await route.fulfill({ status: 503, json: { detail: "خطای آزمایشی ارتباط" } }); }
    else { expect(body.submission_key).toBe(previousKey); await route.fulfill({ json: { ok: true, id: "a".repeat(32) } }); }
  });
  await page.getByRole("button", { name: /ادامه و بررسی شرایط خرید/ }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("خطای آزمایشی ارتباط");
  await expect(page.locator('[name="document_number_0"]')).toHaveValue("A12345678");
  await page.getByRole("button", { name: /ادامه و بررسی شرایط خرید/ }).click();
  await expect(page).toHaveURL(`/checkout/${"a".repeat(32)}`);
  expect(page.url()).not.toContain("A12345678");
});

test("admin currencies, international direct filter, passenger counter and selection", async ({ page }) => {
  await page.goto("/flights?results=1");
  await expect(page.getByRole("button", { name: "پرواز داخلی", exact: true })).toHaveAttribute("aria-pressed", "true");
  const cards = page.locator('article[aria-label^="پرواز"]');
  await expect(cards).toHaveCount(2);
  await expect(page.getByLabel("فقط پرواز مستقیم")).toHaveCount(0);
  await page.getByRole("button", { name: /^تعداد مسافران(?::|$)/ }).click();
  const increase = page.getByRole("button", { name: "افزایش تعداد بزرگسال" });
  const decrease = page.getByRole("button", { name: "کاهش تعداد بزرگسال" });
  await expect(decrease).toBeDisabled();
  for (let i = 1; i < 9; i++) await increase.click();
  await expect(increase).toBeDisabled();
  await expect(page.getByRole("dialog", { name: /^(هم‌سفرهای شما|انتخاب مسافران)$/ })).toContainText("۹ مسافر");
  await page.getByRole("button", { name: /^تأیید (مسافران|تعداد مسافر)$/ }).click();
  await expect(page).toHaveURL(/travelers=9/);
  await page.getByRole("button", { name: /^تعداد مسافران(?::|$)/ }).click();
  for (let i = 9; i > 1; i--) await decrease.click();
  await page.getByRole("button", { name: /^تأیید (مسافران|تعداد مسافر)$/ }).click();
  const timeChoice=page.getByRole("group",{name:"ساعت حرکت",exact:true}).getByRole("checkbox").first();
  await timeChoice.focus();
  await expect(timeChoice).toBeFocused();
  await page.screenshot({ path: "test-results/flights-desktop.png", fullPage: true });
  await new FlightSearchPage(page).selectCity("مقصد", "کیش");
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("۷۵۰٬۰۰۰ تومان");
  await page.getByLabel(/حداکثر مبلغ هر قسط/).fill("749999");
  await expect(cards).toHaveCount(0);
  await page.getByLabel(/حداکثر مبلغ هر قسط/).fill("750000");
  await expect(cards).toHaveCount(1);
  await page.getByLabel(/حداکثر مبلغ هر قسط/).fill("");
  const detailButton = cards.getByRole("button", { name: "جزئیات پرواز و شرایط پرداخت" });
  await detailButton.click();
  await expect(page.getByRole("dialog")).toContainText("۱۲ قسطِ");
  await expect(page.getByRole("dialog")).toContainText("قوانین استرداد نمونه");
  await page.keyboard.press("Escape");
  await expect(detailButton).toBeFocused();
  await page.getByRole("button", { name: "انتخاب پرواز", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("تهران به کیش");
  await page.getByRole("dialog").getByRole("button", { name: "افزایش تعداد بزرگسال" }).click();
  await expect(page.getByRole("dialog")).toContainText("۲۴٬۰۰۰٬۰۰۰ تومان");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.getByRole("button", { name: "انتخاب پرواز", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "پرواز خارجی", exact: true }).click();
  await expect(new FlightSearchPage(page).field("مقصد")).toHaveAttribute("data-filled","false");
  await expect(cards).toHaveCount(2);
  await expect(page.getByLabel("واحد پول", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel(/حداکثر مبلغ هر قسط/)).toHaveCount(0);
  await page.getByLabel("فقط پرواز مستقیم").check();
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("۹۵ دلار");
  await page.getByRole("button", { name: "پاک‌کردن فیلترهای بیشتر" }).click();
  await expect(cards).toHaveCount(2);
  await page.goto("/flights?scope=international&currency=USD&results=1");
  await expect(cards).toHaveCount(2);
  await expect(page).not.toHaveURL(/currency=/);
});

test("round-trip, empty states and mobile accessibility", async ({ page }) => {
  await page.goto("/flights?scope=domestic&trip_type=round-trip&results=1");
  const cards = page.locator('article[aria-label^="پرواز"]');
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("پرواز برگشت");
  await new FlightSearchPage(page).setDate("تاریخ برگشت", "2030-01-16");
  await expect(page.getByRole("heading", { name: "برای این انتخاب پروازی پیدا نشد" })).toBeVisible();
  await new FlightSearchPage(page).clearDate("تاریخ برگشت");
  for (const width of [1440, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(cards).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    if(width<640 && await page.locator('.search-overview[aria-expanded="false"]').count()) await page.locator('.search-overview[aria-expanded="false"]').click();
    await page.getByRole("button", { name: "یک‌طرفه", exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole("button", { name: "رفت‌وبرگشت", exact: true }).click();
  }
  const accessibility = await new AxeBuilder({ page }).include("main").analyze();
  expect(accessibility.violations.filter(item => item.impact === "critical" || item.impact === "serious")).toEqual([]);
  await page.screenshot({ path: "test-results/flights-mobile.png", fullPage: true });
  await page.goto("/home");
  const search = page.getByRole("region", { name: "جست‌وجوی سفر", exact: true });
  await search.getByRole("button", { name: "داخلی", exact: true }).click();
  await search.getByRole("tab", { name: "پرواز", exact: true }).click();
  await search.getByRole("button", { name: /^تعداد مسافران(?::|$)/ }).click();
  await page.getByRole("dialog", { name: /^(هم‌سفرهای شما|انتخاب مسافران)$/ }).getByRole("button", { name: "افزایش تعداد بزرگسال" }).click();
  await page.getByRole("dialog", { name: /^(هم‌سفرهای شما|انتخاب مسافران)$/ }).getByRole("button", { name: "افزایش تعداد کودک" }).click();
  await page.getByRole("button", { name: /^تأیید (مسافران|تعداد مسافر)$/ }).click();
  await search.getByRole("button", { name: /^(مشاهده پروازها|جست‌وجوی پرواز)$/ }).click();
  await expect(page).toHaveURL(/travelers=3/);
  await expect(page.getByRole("button", { name: /^تعداد مسافران(?::|$)/ })).toContainText("۳ مسافر");
});

test("admin changes are reflected in flight offers and content", async ({ page }) => {
  const origin = "http://127.0.0.1:3144";
  const response = await page.request.get(origin + "/admin/login");
  const token = (await response.text()).match(/name="csrf" value="([^"]+)"/)![1];
  await page.request.post(origin + "/admin/login", { form: { csrf: token, username: "flighttest", password: "Flight-test-only-Password-4689" } });
  await page.goto(origin + "/admin/catalog/tickets?edit=flight-test-kish");
  await expect(page.getByLabel("مبلغ قسط پایه پرواز", { exact: false })).toBeVisible();
  await page.locator('[name="monthly_installment"] + [data-display-for="amount"]').fill("800000");
  await expect(page.locator('[name="price"]')).toHaveValue("12600000");
  await page.getByRole("button", { name: "ذخیره محتوا" }).click();
  await expect(page).toHaveURL(url=>url.pathname.startsWith("/admin/catalog/") && !!url.searchParams.get("notice"));
  await page.goto("/flights?scope=domestic&destination=کیش&results=1");
  await expect(page.locator('article[aria-label^="پرواز"]')).toContainText("۸۰۰٬۰۰۰ تومان");
  await page.goto(origin + "/admin/catalog/flight-content");
  await page.locator('[name="placement"]').selectOption("faq");
  await page.locator('[name="title"]').fill("پرسش آزمایشی مدیریت پرواز");
  await page.locator('[name="body"]').fill("پاسخ ثبت‌شده از پنل پرواز");
  await page.locator('[name="status"]').selectOption("published");
  await page.getByRole("button", { name: "ذخیره محتوا" }).click();
  await expect(page).toHaveURL(url=>url.pathname.startsWith("/admin/catalog/") && !!url.searchParams.get("notice"));
  await page.goto("/flights?results=1");
  await page.getByText("پرسش آزمایشی مدیریت پرواز", { exact: true }).click();
  await expect(page.getByText("پاسخ ثبت‌شده از پنل پرواز", { exact: true })).toBeVisible();
});

test("updated flight conditions refresh without losing passengers and require renewed consent", async ({ page, context }) => {
  await page.goto("/flights/flight-test-kish/passengers?travelers=1");
  for (const [key, value] of Object.entries({ first_name: "آزمون", last_name: "مسافر", birth_date: "1990-01-01", document_number: "0123456789" })) {
    if(key==="birth_date") await choosePassengerDate(page,`${key}_0`,value); else await page.locator(`[name="${key}_0"]`).fill(value);
  }
  await page.locator('[name="gender_0"]').selectOption("female");
  await page.getByRole("checkbox").check();
  const admin = await context.newPage();
  const origin = "http://127.0.0.1:3144";
  const login = await admin.request.get(origin + "/admin/login");
  const token = (await login.text()).match(/name="csrf" value="([^"]+)"/)![1];
  await admin.request.post(origin + "/admin/login", { form: { csrf: token, username: "flighttest", password: "Flight-test-only-Password-4689" } });
  await admin.goto(origin + "/admin/catalog/tickets?edit=flight-test-kish");
  await admin.locator('[name="time"] + .time-control [data-display-for="time"]').click();
  await admin.getByRole("dialog").getByRole("listbox",{name:"ساعت",exact:true}).selectOption("09");
  await admin.getByRole("dialog").getByRole("listbox",{name:"دقیقه",exact:true}).selectOption("20");
  await admin.getByRole("button",{name:"تأیید ساعت",exact:true}).click();
  await expect(admin.locator('[name="time"]')).toHaveValue("09:20");
  await admin.getByRole("button", { name: "ذخیره محتوا" }).click();
  await expect(admin).toHaveURL(url=>url.pathname.startsWith("/admin/catalog/") && !!url.searchParams.get("notice"));
  await admin.close();
  let oldVersion = 0;
  await page.route("**/api/flights/requests", async route => {
    const body = route.request().postDataJSON();
    if (!oldVersion) {
      oldVersion = body.offer_version;
      await route.fulfill({ status: 409, json: { detail: "اطلاعات پرواز تغییر کرده است" } });
    } else {
      expect(body.offer_version).toBeGreaterThan(oldVersion);
      expect(body.passengers[0].first_name).toBe("آزمون");
      await route.fulfill({ json: { ok: true, id: "b".repeat(32) } });
    }
  });
  await page.getByRole("button", { name: /ادامه و بررسی شرایط خرید/ }).click();
  await page.getByRole("button", { name: "دریافت اطلاعات به‌روز پرواز" }).click();
  await expect(page.locator("aside")).toContainText("09:20");
  await expect(page.locator('[name="first_name_0"]')).toHaveValue("آزمون");
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: /ادامه و بررسی شرایط خرید/ }).click();
  await expect(page).toHaveURL(`/checkout/${"b".repeat(32)}`);
});

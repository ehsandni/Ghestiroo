import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { purchaseAccount } from "../purchase-guard/account";

test.beforeEach(async ({ page }) => {
  await purchaseAccount(page, "complete", "http://127.0.0.1:34174", "train-test-only-session-secret-with-32-characters");
});
const route =
  "/trains?origin=rail-test-tehran&destination=rail-test-mashhad&date=2030-01-10";

test("installment selector changes prices and keeps the selected period through checkout", async ({page}) => {
  await page.goto(route);
  const options = page.getByRole("group", {name:"تعداد اقساط",exact:true});
  await expect(options.getByRole("button", {name:"۶ ماه",exact:true})).toHaveAttribute("aria-pressed","true");
  const card = page.locator("article").filter({has:page.getByText("قابل درخواست",{exact:true})});
  for (const [months, monthly] of [[3,550667],[4,434000],[6,317333],[9,239556],[12,200667]]) {
    await options.getByRole("button",{name:`${months.toLocaleString("fa-IR")} ماه`,exact:true}).click();
    await expect(page).toHaveURL(new RegExp(`months=${months}(?:&|$)`));
    await expect(card).toContainText(`${monthly.toLocaleString("fa-IR")} تومان`);
    await expect(card).toContainText(`${months.toLocaleString("fa-IR")} قسط`);
  }
  await card.getByRole("button",{name:"انتخاب قطار",exact:true}).click();
  await expect(page.getByRole("dialog")).toContainText("۱۲ قسط");
  await page.getByRole("button",{name:"ادامه و اطلاعات مسافران"}).click();
  await expect(page).toHaveURL(/months=12/);
  await expect(page.getByText("دورهٔ انتخابی شما:",{exact:false})).toContainText("۱۲ ماهه");
  await page.getByRole("link",{name:"→ بازگشت به انتخاب قطار"}).click();
  await expect(options.getByRole("button",{name:"۱۲ ماه",exact:true})).toHaveAttribute("aria-pressed","true");
});
test("station suggestions, Arabic search, keyboard and date validation", async ({
  page,
}) => {
  await page.goto("/trains");
  await page.getByRole("button", { name: /^مبدأ(?::|$)/ }).click();
  await expect(page.getByRole("dialog")).toContainText("تهران");
  await page
    .getByRole("textbox", { name: /^جست‌وجوی (مبدأ|مقصد)$/ })
    .fill("تهران");
  await page
    .getByRole("textbox", { name: /^جست‌وجوی (مبدأ|مقصد)$/ })
    .press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: /^مقصد(?::|$)/ }).click();
  await page
    .getByRole("textbox", { name: /^جست‌وجوی (مبدأ|مقصد)$/ })
    .fill("يزد");
  await page.getByRole("dialog").getByRole("button", { name: /یزد/ }).click();
  await expect(page.getByRole("button", { name: /^مقصد(?::|$)/ })).toContainText(
    "یزد",
  );
  await page.getByRole("button", { name: /^تاریخ رفت(?::|$)/ }).click();
  await expect(page.getByRole("dialog").getByRole("combobox",{name:"انتخاب ماه",exact:true})).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^تاریخ رفت(?::|$)/ })).toBeFocused();
  await page.getByRole("button", { name: "جست‌وجو", exact: true }).click();
  await expect(page).toHaveURL(/destination=rail-test-yazd/);
  await page.goto("/trains?date=2020-01-01");
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "تاریخ رفت",
  );
  await page.goto("/trains?date=2030-02-10");
  await expect(
    page.getByRole("heading", { name: "برنامه‌ای با این انتخاب‌ها پیدا نشد" }),
  ).toBeVisible();
});
test("rail passenger picker, limits, details and price summary", async ({
  page,
}) => {
  await page.goto(route);
  await page.getByRole("button", { name: /^تعداد مسافران(?::|$)/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", { name: "افزایش کودک", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "افزایش نوزاد با جایگاه", exact: true })
    .click();
  await dialog.getByRole("button", { name: "تأیید مسافران" }).click();
  await page.getByRole("button", { name: "جست‌وجو", exact: true }).click();
  await expect(page).toHaveURL(/children=1&infants=0&infant_seats=1/);
  const card = page
    .getByRole("article", { name: "قطار قطار سپید · نمونه به مشهد" })
    .filter({ has: page.getByText("قابل درخواست", { exact: true }) })
    .first();
  const box = await card.boundingBox();
  await card.hover();
  expect((await card.boundingBox())!.height).toBe(box!.height);
  await card.getByRole("button", { name: "جزئیات و شرایط سفر" }).click();
  await expect(dialog).toContainText("۱ روز بعد");
  await expect(dialog).toContainText("سمنان");
  const axe = await new AxeBuilder({ page }).include("dialog").analyze();
  expect(
    axe.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact || ""),
    ),
  ).toEqual([]);
  await page.screenshot({ path: "test-results/trains-details.png" });
  await page.keyboard.press("Escape");
  await card.getByRole("button", { name: "انتخاب قطار", exact: true }).click();
  await expect(dialog).toContainText("جمع ۳ مسافر");
  await dialog.getByRole("button", { name: "ادامه و اطلاعات مسافران" }).click();
  await expect(page).toHaveURL(/trains\/passengers/);
  await expect(page.locator("legend")).toContainText([
    "بزرگسال",
    "کودک",
    "نوزاد با جایگاه",
  ]);
  expect(
    await page
      .locator('[id^="train-birth-"]')
      .evaluateAll((nodes) => new Set(nodes.map((node) => node.id)).size),
  ).toBe(6);
  await expect(page).not.toHaveURL(/document_number|birth_date/);
  await page.context().clearCookies();
  await page.reload();
  const gate = page.getByRole("dialog", { name: "برای ادامه وارد حساب شوید" });
  await expect(gate).toBeVisible();
  const login = new URL(
    (await page
      .getByRole("dialog", { name: "برای ادامه وارد حساب شوید" })
      .getByRole("link", { name: "ورود به حساب" })
      .getAttribute("href")) || "",
    page.url(),
  );
  const account = new URL(login.searchParams.get("next")!, page.url());
  expect(account.pathname).toBe("/account");
  expect(account.searchParams.get("returnTo")).toContain("/trains/passengers?");
  expect(account.searchParams.get("returnTo")).toContain("infant_seats=1");
  await purchaseAccount(page, "complete", "http://127.0.0.1:34174", "train-test-only-session-secret-with-32-characters");
  await page.reload();
  await page.getByRole("link", { name: "→ بازگشت به انتخاب قطار" }).click();
  await expect(
    page.getByRole("button", { name: /^تعداد مسافران(?::|$)/ }),
  ).toContainText("۳ مسافر");
});

test("passenger form verifies birthdays and upfront extras against the server", async ({
  page,
}) => {
  await page.goto(route);
  await page
    .getByRole("button", { name: "انتخاب قطار", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "ادامه و اطلاعات مسافران" }).click();
  await page.getByLabel("نام", { exact: true }).fill("مسافر");
  await page.getByLabel("نام خانوادگی", { exact: true }).fill("آزمایشی");
  await page.getByRole("combobox", { name: /^جنسیت/ }).selectOption("female");
  await page.getByLabel("کد ملی", { exact: true }).fill("0123456789");
  await page.getByRole("button", { name: /تاریخ تولد مسافر ۱/ }).click();
  const calendar = page.getByRole("dialog", {
    name: "انتخاب تاریخ تولد",
    exact: true,
  });
  await calendar
    .getByRole("button", { name: "انتخاب سال", exact: true })
    .click();
  for (
    let i = 0;
    i < 8 &&
    !(await calendar
      .getByRole("button", { name: "۱۳۷۰", exact: true })
      .count());
    i++
  )
    await calendar
      .getByRole("button", { name: "سال‌های قبل", exact: true })
      .click();
  await calendar.getByRole("button", { name: "۱۳۷۰", exact: true }).click();
  await calendar.getByRole("button", { name: "فروردین", exact: true }).click();
  await calendar
    .getByRole("button", { name: "۱ فروردین ۱۳۷۰", exact: true })
    .click();
  await page.getByRole("checkbox", { name: /وعده غذا/ }).check();
  const response = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/trains/quote") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "بررسی قیمت و شرایط" }).click();
  const data = await (await response).json();
  expect(data.age_verified).toBe(true);
  expect(data.quote).toMatchObject({
    principal: 2000000,
    upfront_extras: 200000,
    down_payment: 800000,
    monthly_installment: 317333,
    months: 6,
    total: 2703998,
  });
  await expect(
    page.getByRole("heading", { name: "خلاصهٔ بررسی‌شده سفر" }),
  ).toBeVisible();
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  await page.screenshot({
    path: "test-results/trains-passengers.png",
    fullPage: true,
  });
  await page.getByLabel("نام", { exact: true }).fill("نام اصلاح‌شده");
  await expect(
    page.getByRole("heading", { name: "خلاصهٔ بررسی‌شده سفر" }),
  ).toHaveCount(0);
});
test("round trip selects distinct legs and private compartments", async ({
  page,
}) => {
  await page.goto(route + "&trip=round&return_date=2030-01-15&private=1");
  await page
    .getByRole("button", { name: "انتخاب قطار", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("region", { name: "رفت انتخاب‌شده" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "قطارهای برگشت" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "انتخاب قطار", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("۲ مسیر با کوپه دربست");
  await expect(page.getByRole("dialog")).toContainText("۳ جایگاه خالی");
  await page.getByRole("button", { name: "ادامه و اطلاعات مسافران" }).click();
  await expect(page).toHaveURL(/legs=rail-test-out%2Crail-test-back/);
  await expect(page.getByRole("complementary")).toContainText("برگشت");
});
test("inquiry, closed inventory, mobile layout and accessibility", async ({
  page,
}) => {
  await page.goto(route);
  await expect(page.getByText("پیش‌نویس مخفی")).toHaveCount(0);
  const sold = page
    .locator("article")
    .filter({ has: page.getByText("تکمیل ظرفیت", { exact: true }) });
  await expect(
    sold.getByRole("button", { name: "انتخاب قطار", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "درخواست استعلام", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "قیمت قطعی نمایش داده نمی‌شود",
  );
  await page.keyboard.press("Escape");
  for (const width of [1440, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.locator(".search-overview").click();
  await page.getByRole("button", { name: /^تعداد مسافران(?::|$)/ }).click();
  const box = await page.getByRole("dialog").boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(360);
  await page.screenshot({ path: "test-results/trains-picker-mobile.png" });
  await page.keyboard.press("Escape");
  await page.screenshot({
    path: "test-results/trains-mobile.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({
    path: "test-results/trains-desktop.png",
    fullPage: true,
  });
  await page.screenshot({ path: "test-results/trains-desktop-top.png" });
  await page.evaluate(() => window.scrollTo(0, 700));
  await page.screenshot({ path: "test-results/trains-results.png" });
  const axe = await new AxeBuilder({ page }).include("main").analyze();
  expect(
    axe.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact || ""),
    ),
  ).toEqual([]);
});

test("admin rail defaults, conditional fields and published fares reach the website", async ({
  page,
}) => {
  const origin = "http://127.0.0.1:34164";
  const response = await page.request.get(origin + "/admin/login");
  const token = (await response.text()).match(
    /name="csrf" value="([^"]+)"/,
  )![1];
  await page.request.post(origin + "/admin/login", {
    form: {
      csrf: token,
      username: "traintest",
      password: "Train-test-only-Password-4689",
    },
  });
  await page.goto(origin + "/admin/catalog/train-policies");
  await expect(page.locator('[name="deposit_bps"]')).toHaveValue("3000");
  await expect(page.locator('[name="interest_bps"]')).toHaveValue("600");
  await page.goto(
    origin + "/admin/catalog/train-vehicles?edit=rail-test-vehicle",
  );
  await page.locator('[name="wagon"]').selectOption("saloon");
  await expect(page.locator('[name="beds"]')).toBeHidden();
  await page.goto(origin + "/admin/catalog/trains?edit=rail-test-out");
  await page.locator('[name="private_compartment"]').uncheck();
  await expect(page.locator('[name="empty_fare"] + [data-display-for="amount"]')).toBeHidden();
  await page.locator('[name="private_compartment"]').check();
  await expect(page.locator('[name="empty_fare"] + [data-display-for="amount"]')).toBeVisible();
  await page.locator('[name="adult_fare"] + [data-display-for="amount"]').fill("3000000");
  for (const fare of ["child_fare", "infant_fare", "infant_seat_fare"]) {
    await page.locator(`[name="${fare}"] + [data-display-for="amount"]`).fill("");
  }
  await page.getByRole("button", { name: "ذخیره محتوا", exact: true }).click();
  await expect(page).toHaveURL(url=>url.pathname.startsWith("/admin/catalog/") && !!url.searchParams.get("notice"));
  await expect(page).not.toHaveURL(/save$/);
  await page.goto(route);
  const card = page
    .locator("article")
    .filter({ has: page.getByText("قابل درخواست", { exact: true }) });
  await expect(card).toContainText("۴۷۶٬۰۰۰ تومان");
  await card.getByRole("button", { name: "انتخاب قطار", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("جمع ۱ مسافر");
  await expect(page.getByRole("dialog")).not.toContainText("این ترکیب نیازمند استعلام است");
  await page.keyboard.press("Escape");
  const initialInquiries = await page.getByRole("button", { name: "درخواست استعلام", exact: true }).count();
  for (const group of ["children", "infants", "infant_seats"]) {
    await page.goto(`${route}&${group}=1`);
    await expect(page.getByRole("button", { name: "درخواست استعلام", exact: true })).toHaveCount(initialInquiries + 1);
    await expect(page.getByText("قابل درخواست", { exact: true })).toHaveCount(0);
  }
  await page.goto(route);
  await expect(card).toContainText("۴۷۶٬۰۰۰ تومان");
});

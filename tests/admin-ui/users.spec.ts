import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  const login = await page.request.get("/admin/login");
  const csrf = (await login.text()).match(/name="csrf" value="([^"]+)"/)![1];
  await page.request.post("/admin/login", { form: { csrf, username: "uitest", password: "UI-test-only-Password-4689" } });
  await page.goto("/admin/users");
});

test("search, filters, history, reset, pagination and browser Back update only results", async ({ page }) => {
  let navigations = 0;
  page.on("request", request => { if (request.isNavigationRequest()) navigations++; });
  const rows = page.locator("#users-results tbody tr");
  await expect(rows).toHaveCount(30);
  await page.getByRole("link", { name: "بعدی", exact: true }).click();
  await expect(rows).toHaveCount(4);
  await page.goBack();
  await expect(rows).toHaveCount(30);
  await page.getByRole("searchbox").fill("sample00");
  await page.getByRole("button", { name: "جست‌وجو", exact: true }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Test00");
  await page.getByRole("radio", { name: "سابقهٔ ورود", exact: true }).check();
  await expect(rows).toHaveCount(2);
  await expect(page.getByRole("columnheader", { name: "زمان ورود موفق" })).toBeVisible();
  await page.getByRole("combobox", { name: "بازهٔ ورود" }).selectOption("48h");
  await expect(page).toHaveURL(/activity=48h/);
  await expect(rows).toHaveCount(2);
  await expect(rows.locator("time").first()).not.toHaveText(/2026-/);
  await page.getByRole("link", { name: "پاک‌کردن فیلترها" }).click();
  await expect(rows).toHaveCount(30);
  await expect(page.getByRole("radio", { name: "حساب‌های ثبت‌شده", exact: true })).toBeChecked();
  await expect(page.getByRole("searchbox")).toHaveValue("");
  expect(navigations).toBe(0);
});

test("network failure preserves results and supports retry; session expiry does not insert login HTML", async ({ page }) => {
  const rows = page.locator("#users-results tbody tr");
  await page.route("**/admin/users?**", route => route.abort());
  await page.getByRole("searchbox").fill("sample00");
  await page.getByRole("button", { name: "جست‌وجو", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("ارتباط با سرور برقرار نشد");
  await expect(rows).toHaveCount(30);
  await page.unroute("**/admin/users?**");
  await page.getByRole("button", { name: "تلاش دوباره" }).click();
  await expect(rows).toHaveCount(1);
  await page.context().clearCookies();
  await page.getByRole("button", { name: "جست‌وجو", exact: true }).click();
  await expect(page.getByRole("link", { name: "ورود دوباره به پنل" })).toBeVisible();
  await expect(rows).toHaveCount(1);
  await expect(page).toHaveURL(/admin\/users/);
  await expect(page.getByRole("heading", { name: "کاربران سایت", exact: true })).toBeVisible();
});

test("registration filters have their own dates, options and URL; switching views and Back restore the right controls", async ({ page }) => {
  let navigations = 0;
  page.on("request", request => { if (request.isNavigationRequest()) navigations++; });
  const rows = page.locator("#users-results tbody tr");
  const registration = page.getByRole("combobox", { name: "بازهٔ ثبت‌نام" });
  const loginRange = page.getByRole("combobox", { name: "بازهٔ ورود" });
  await expect(registration.locator("option")).toHaveText(["همهٔ زمان‌ها", "۲۴ ساعت اخیر", "۴۸ ساعت اخیر", "۱ هفتهٔ اخیر", "۱ ماه اخیر (۳۰ روز)"]);
  await expect(loginRange).toHaveCount(0);
  await expect(page.getByRole("columnheader", { name: "تاریخ ثبت‌نام", exact: true })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "آخرین ورود", exact: true })).toBeVisible();
  for (const [period, count] of [["24h", 1], ["48h", 2], ["7d", 7], ["30d", 30]] as const) {
    await registration.selectOption(period);
    await expect(page).toHaveURL(new RegExp(`registered=${period}$`));
    await expect(rows).toHaveCount(count);
  }
  await expect(rows.filter({ hasText: "Test02" })).toContainText("ثبت نشده"); // No login is required to match registration.
  await page.getByRole("radio", { name: "سابقهٔ ورود", exact: true }).check();
  await expect(page).toHaveURL(/\/admin\/users\?view=history$/);
  await expect(registration).toHaveCount(0);
  await expect(loginRange.locator("option")).toHaveText(["همهٔ ورودهای نگهداری‌شده (۷ روز)", "امروز از نیمه‌شب", "۴۸ ساعت اخیر", "۷ روز اخیر"]);
  await expect(page.getByRole("columnheader", { name: "تاریخ ثبت‌نام", exact: true })).toHaveCount(0);
  await expect(rows).toHaveCount(2);
  await loginRange.selectOption("today");
  await expect(page).toHaveURL(/activity=today/);
  await page.getByRole("radio", { name: "حساب‌های ثبت‌شده", exact: true }).check();
  await expect(page).toHaveURL(/\/admin\/users$/);
  await expect(registration).toHaveValue("");
  await expect(rows).toHaveCount(30);
  await page.goBack();
  await expect(loginRange).toHaveValue("today");
  await page.goBack();
  await expect(loginRange).toHaveValue("");
  await page.goBack();
  await expect(registration).toHaveValue("30d");
  await expect(rows).toHaveCount(30);
  await page.goForward();
  await expect(loginRange).toHaveValue("");
  await expect(rows).toHaveCount(2);
  expect(navigations).toBe(0);
});

test("direct registration links and filters work without JavaScript", async ({ browser, page }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, storageState: await page.context().storageState() });
  try {
    const fallback = await context.newPage();
    await fallback.goto("http://127.0.0.1:3141/admin/users?registered=48h");
    await expect(fallback.getByRole("combobox", { name: "بازهٔ ثبت‌نام" })).toHaveValue("48h");
    await expect(fallback.locator("#users-results tbody tr")).toHaveCount(2);
    await fallback.getByRole("radio", { name: "سابقهٔ ورود", exact: true }).check();
    await fallback.getByRole("button", { name: "جست‌وجو", exact: true }).click();
    await expect(fallback.getByRole("combobox", { name: "بازهٔ ورود" })).toHaveValue("");
    await expect(fallback.locator("#users-results tbody tr")).toHaveCount(2);
  } finally { await context.close(); }
});

test("a newer search wins when an earlier request is still pending", async ({ page }) => {
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  let started!: () => void;
  const pending = new Promise<void>(resolve => { started = resolve; });
  let delivered!: () => void;
  const completed = new Promise<void>(resolve => { delivered = resolve; });
  await page.route("**/admin/users?q=sample00", async route => {
    const response = await route.fetch(); started();
    await blocked;
    await route.fulfill({ response }).catch(() => {});
    delivered();
  });
  await page.getByRole("searchbox").fill("sample00");
  await page.getByRole("button", { name: "جست‌وجو", exact: true }).click();
  await pending;
  await page.getByRole("searchbox").fill("sample01");
  await page.getByRole("button", { name: "جست‌وجو", exact: true }).click();
  await expect(page.locator("#users-results tbody tr")).toHaveCount(1);
  await expect(page.locator("#users-results tbody tr")).toContainText("Test01");
  release();
  await completed;
  await expect(page.getByRole("status")).toContainText("نمایش داده شد");
  await expect(page.getByRole("searchbox")).toHaveValue("sample01");
  await expect(page).toHaveURL(/q=sample01/);
});

test("changing the range while a view loads cancels stale results and preserves unsent search text", async ({ page }) => {
  let release!: () => void, started!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const pending = new Promise<void>(resolve => { started = resolve; });
  await page.route("**/admin/users?view=history", async route => {
    const response = await route.fetch(); started(); await blocked;
    await route.fulfill({ response });
  });
  await page.getByRole("radio", { name: "سابقهٔ ورود", exact: true }).check();
  await pending;
  await page.getByRole("combobox", { name: "بازهٔ ورود" }).selectOption("today");
  await page.getByRole("searchbox").fill("sample00");
  release();
  await expect(page.getByRole("status")).toContainText("نمایش داده شد");
  await expect(page.getByRole("combobox", { name: "بازهٔ ورود" })).toHaveValue("today");
  await expect(page.getByRole("searchbox")).toHaveValue("sample00");
  await expect(page).toHaveURL(/\/admin\/users\?activity=today&view=history$/);
  await expect(page.locator("[data-users-query-hint]")).toBeVisible();
  await page.getByRole("button", { name: "جست‌وجو", exact: true }).click();
  await expect(page).toHaveURL(/q=sample00&activity=today/);
});

test("automatic ranges preserve submitted search, keep draft text unapplied, and restart pagination", async ({ page }) => {
  const search = page.getByRole("searchbox");
  const range = page.getByRole("combobox", { name: "بازهٔ ثبت‌نام" });
  const rows = page.locator("#users-results tbody tr");
  await page.getByRole("link", { name: "بعدی", exact: true }).click();
  await expect(page).toHaveURL(/page=2$/);
  await search.fill("sample00");
  await range.selectOption("48h");
  await expect(page).toHaveURL(/\/admin\/users\?registered=48h$/);
  await expect(rows).toHaveCount(2);
  await expect(search).toHaveValue("sample00");
  await expect(page.locator("[data-users-query-hint]")).toBeVisible();
  await search.press("Enter");
  await expect(page).toHaveURL(/q=sample00&registered=48h$/);
  await expect(rows).toHaveCount(1);
  await expect(page.locator("[data-users-query-hint]")).toBeHidden();
  await search.fill("sample01");
  await range.selectOption("7d");
  await expect(page).toHaveURL(/q=sample00&registered=7d$/);
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Test00");
  await expect(search).toHaveValue("sample01");
  await page.getByRole("button", { name: "جست‌وجو", exact: true }).click();
  await expect(page).toHaveURL(/q=sample01&registered=7d$/);
  await expect(rows).toContainText("Test01");
  await search.fill("draft");
  await page.getByRole("link", { name: "پاک‌کردن فیلترها" }).click();
  await expect(page).toHaveURL(/\/admin\/users$/);
  await expect(search).toHaveValue("");
  await expect(range).toHaveValue("");
  await expect(page.locator("[data-users-query-hint]")).toBeHidden();
});

test("a range change uses the pending submitted search and ignores an older response", async ({ page }) => {
  let release!: () => void, started!: () => void, delivered!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const pending = new Promise<void>(resolve => { started = resolve; });
  const completed = new Promise<void>(resolve => { delivered = resolve; });
  await page.route("**/admin/users?q=sample01", async route => {
    const response = await route.fetch(); started(); await blocked;
    await route.fulfill({ response }).catch(() => {}); delivered();
  });
  const search = page.getByRole("searchbox");
  const range = page.getByRole("combobox", { name: "بازهٔ ثبت‌نام" });
  await search.fill("sample01");
  await search.press("Enter");
  await pending;
  await search.fill("sample00");
  await range.selectOption("24h");
  await expect(page).toHaveURL(/q=sample01&registered=24h$/);
  await expect(page.locator("#users-results tbody tr")).toHaveCount(0);
  await range.selectOption("48h");
  await expect(page).toHaveURL(/q=sample01&registered=48h$/);
  await expect(page.locator("#users-results tbody tr")).toContainText("Test01");
  release(); await completed;
  await expect(search).toHaveValue("sample00");
  await expect(range).toHaveValue("48h");
  await expect(page).toHaveURL(/q=sample01&registered=48h$/);
});

test("small screens keep the document within the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.getByRole("radio", { name: "سابقهٔ ورود", exact: true })).toBeAttached();
});

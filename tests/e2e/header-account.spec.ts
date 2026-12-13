import { randomInt, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { AuthPage } from "./pages/auth.page";
import { smsCode,elapseOtpCooldown } from "./helpers/sms";

test("a new traveler can sign in with an SMS from the account dialog", async ({ page }) => {
  const phone = `09${randomInt(100_000_000, 1_000_000_000)}`;
  await page.goto("/guide");
  await page.locator("header").getByRole("link", { name: "ورود / ثبت‌نام", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "ورود یا ثبت‌نام" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("شماره موبایل").fill(phone);
  await dialog.getByRole("button", { name: "دریافت کد تأیید" }).click();
  await dialog.getByLabel("کد پیامک").fill(await smsCode("passenger", phone));
  await dialog.getByRole("button", { name: "تأیید و ادامه" }).click();
  await dialog.getByLabel("نام", {exact:true}).fill("Travel");
  await dialog.getByLabel("نام خانوادگی", {exact:true}).fill("User");
  await dialog.getByRole("button", {name:"ذخیره و ادامه",exact:true}).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("header").getByRole("link", { name: "داشبورد Travel User" })).toHaveAttribute("href", "/dashboard");
  await expect(page).toHaveURL(/\/guide$/);
});

test("account endpoint never caches or exposes private user fields", async ({ page }) => {
  const guest = await page.request.get("/api/auth/me");
  expect(guest.status()).toBe(200);
  expect(guest.headers()["cache-control"]).toContain("no-store");
  expect(await guest.json()).toEqual({ user: null });
  const auth = new AuthPage(page);
  await auth.openRegistration();
  await auth.register("Header", "User", `09${randomInt(100_000_000, 1_000_000_000)}`, `header-${randomUUID()}@example.test`, "StrongPassword123");
  const current = await page.request.get("/api/auth/me");
  expect(await current.json()).toEqual({ user: { name: "Header User" } });
  const account = page.locator("header").getByRole("link", { name: "داشبورد Header User", exact: true });
  await expect(account).toHaveAttribute("href", "/dashboard");
  await expect(account).toHaveText("Header User");
  await page.request.post("/api/auth/logout");
  await page.evaluate(() => window.dispatchEvent(new Event("ghestiroo:auth-change")));
  await expect(page.locator("header").getByRole("link", { name: "ورود / ثبت‌نام", exact: true })).toHaveAttribute("href", "/login");
  expect(await (await page.request.get("/api/auth/me")).json()).toEqual({ user: null });
});

test("header updates after password and SMS login without a full reload", async ({ page }) => {
  const auth = new AuthPage(page);
  const email = `header-login-${randomUUID()}@example.test`;
  const phone = `09${randomInt(100_000_000, 1_000_000_000)}`;
  await auth.openRegistration();
  await auth.register("Login", "User", phone, email, "StrongPassword123");
  await page.request.post("/api/auth/logout");
  await auth.openLogin();
  await auth.login(email, "StrongPassword123");
  await expect(page.locator("header").getByRole("link", { name: "داشبورد Login User", exact: true })).toHaveAttribute("href", "/dashboard");
  await page.request.post("/api/auth/logout");
  await auth.openLogin();
  await elapseOtpCooldown(phone);
  await page.getByLabel("شماره موبایل").fill(phone);
  await page.getByRole("button", { name: "دریافت کد ورود" }).click();
  await page.getByLabel("کد پیامک").fill(await smsCode("login", phone));
  await page.getByRole("button", { name: "تأیید و ادامه" }).click();
  await expect(page.locator("header").getByRole("link", { name: "داشبورد Login User", exact: true })).toHaveAttribute("href", "/dashboard");
  const session = (await page.context().cookies()).find((cookie) => cookie.name === "ghestiroo_session")!;
  await page.context().addCookies([{ ...session, expires: 1 }]);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator("header").getByRole("link", { name: "ورود / ثبت‌نام", exact: true })).toHaveAttribute("href", "/login");
});

test("a stale lookup cannot replace the latest account and blank names have a fallback", async ({ page }) => {
  let release: (() => void) | undefined;
  const delayed = new Promise<void>((resolve) => { release = resolve; });
  let calls = 0;
  await page.route("**/api/auth/me", async (route) => {
    calls += 1;
    if (calls === 1) {
      await delayed;
      await route.fulfill({ json: { user: { name: "Stale User" } } }).catch(() => undefined);
    } else {
      await route.fulfill({ json: { user: { name: "  " } } });
    }
  });
  await page.goto("/guide");
  await expect.poll(() => calls).toBeGreaterThan(0);
  await page.evaluate(() => window.dispatchEvent(new Event("ghestiroo:auth-change")));
  const account = page.locator("header").getByRole("link", { name: "داشبورد حساب کاربری", exact: true });
  await expect(account).toHaveAttribute("href", "/dashboard");
  release!();
  await expect(account).toBeVisible();
  await expect(page.locator("header").getByText("Stale User")).toHaveCount(0);
});

test("invalid sessions are guests and failed lookups recover on focus", async ({ page }) => {
  const invalid = await page.request.get("/api/auth/me", { headers: { Cookie: "ghestiroo_session=invalid.signature" } });
  expect(await invalid.json()).toEqual({ user: null });
  let failed = true;
  await page.route("**/api/auth/me", (route) => route.fulfill({ status: failed ? 503 : 200, json: { user: failed ? null : { name: "Recovered User" } } }));
  await page.goto("/guide");
  await expect(page.locator("header").getByRole("link", { name: "ورود / ثبت‌نام", exact: true })).toBeVisible();
  failed = false;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator("header").getByRole("link", { name: "داشبورد Recovered User", exact: true })).toBeVisible();
});

test("loading and long account names retain desktop width and fit mobile", async ({ page }) => {
  const name = "کاربر آزمایشی با نام خانوادگی بسیار طولانی برای بررسی نمایش";
  let release: (() => void) | undefined;
  const ready = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/auth/me", async (route) => {
    await ready;
    await route.fulfill({ json: { user: { name } } });
  });
  await page.goto("/guide");
  const loading = page.locator("header").getByRole("status");
  await expect(loading).toBeVisible();
  const initial = await loading.boundingBox();
  await expect(page.locator("header").getByRole("link", { name: "ورود / ثبت‌نام", exact: true })).toHaveCount(0);
  release!();
  const account = page.locator("header").getByRole("link", { name: `داشبورد ${name}`, exact: true });
  await expect(account).toHaveAttribute("title", name);
  expect((await account.boundingBox())!.width).toBe(initial!.width);
  await expect(account.locator("span")).toHaveCSS("text-overflow", "ellipsis");
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator("header").getByRole("button", { name: "باز کردن منو", exact: true }).click();
    const mobile = page.getByRole("dialog").getByRole("link", { name: `داشبورد ${name}`, exact: true });
    await expect(mobile).toHaveAttribute("href", "/dashboard");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("dialog").getByRole("button", { name: "بستن منو", exact: true }).click();
  }
});

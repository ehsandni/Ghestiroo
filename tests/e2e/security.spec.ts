import { randomInt, randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { AuthPage } from "./pages/auth.page";

const currentPassword = "SecurityPassword123";
const newPassword = "ChangedPassword456";
const changePath = "/api/auth/password/change";

async function registerSecurityUser(page: Page) {
  const auth = new AuthPage(page);
  const email = `security-${randomUUID()}@example.test`;
  await auth.openRegistration();
  await auth.register("Security", "User", `09${randomInt(100_000_000, 1_000_000_000)}`, email, currentPassword);
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/dashboard/security");
  await expect(page.getByRole("heading", { level: 1, name: "امنیت حساب" })).toBeVisible();
  return { auth, email };
}

test("security page and password changes require an authenticated session", async ({ page, request }) => {
  await page.goto("/dashboard/security");
  await expect(page).toHaveURL(/\/login$/);

  const response = await request.post(changePath, {
    data: { currentPassword, password: newPassword, confirmPassword: newPassword, expectedUserId: randomUUID() }
  });
  expect(response.status()).toBe(401);
});

test("changing a password logs out the user and invalidates the old password and session", async ({ page, request }) => {
  const { auth, email } = await registerSecurityUser(page);
  const form = page.getByRole("form", { name: "تغییر رمز عبور", exact: true });
  const current = form.getByLabel("رمز عبور فعلی", { exact: true });
  const next = form.getByLabel("رمز عبور جدید", { exact: true });
  const confirmation = form.getByLabel("تکرار رمز عبور جدید", { exact: true });
  const submit = form.getByRole("button", { name: "تغییر رمز و خروج", exact: true });
  const originalSession = (await page.context().cookies()).find((cookie) => cookie.name === "ghestiroo_session");
  expect(originalSession).toBeDefined();
  if (!originalSession) throw new Error("Registration did not create a session");

  await current.fill(currentPassword);
  await next.fill(newPassword);
  await confirmation.fill("DifferentPassword789");
  await submit.click();
  await expect(form.getByRole("alert")).toContainText(/تکرار|یکسان|مطابقت/);
  await expect(page).toHaveURL(/\/dashboard\/security$/);
  expect(await (await page.request.get("/api/auth/me")).json()).toEqual({ user: { name: "Security User" } });

  await current.fill("IncorrectPassword123");
  await confirmation.fill(newPassword);
  const rejectedChange = page.waitForResponse((response) => response.url().endsWith(changePath) && response.request().method() === "POST");
  await submit.click();
  expect((await rejectedChange).status()).toBe(400);
  await expect(form.getByRole("alert")).toContainText(/درست|فعلی/);
  await expect(page).toHaveURL(/\/dashboard\/security$/);
  expect(await (await page.request.get("/api/auth/me")).json()).toEqual({ user: { name: "Security User" } });

  await current.fill(currentPassword);
  await next.fill(newPassword);
  await confirmation.fill(newPassword);
  const acceptedChange = page.waitForResponse((response) => response.url().endsWith(changePath) && response.request().method() === "POST");
  await submit.click();
  const changed = await acceptedChange;
  expect(changed.status()).toBe(200);
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { level: 1, name: "ورود یا ثبت‌نام" })).toBeVisible();
  expect((await page.context().cookies()).filter((cookie) => ["ghestiroo_session", "ghestiroo_reset"].includes(cookie.name))).toEqual([]);
  expect(await (await page.request.get("/api/auth/me")).json()).toEqual({ user: null });

  const oldCookie = `${originalSession.name}=${originalSession.value}`;
  const staleSession = await request.get("/api/auth/me", { headers: { Cookie: oldCookie } });
  expect(await staleSession.json()).toEqual({ user: null });
  const protectedPage = await request.get("/dashboard/security", { headers: { Cookie: oldCookie }, maxRedirects: 0 });
  expect(protectedPage.status()).toBe(307);
  expect(protectedPage.headers().location).toBe("/login");

  await auth.login(email, currentPassword);
  await expect(page.getByRole("alert").filter({ hasText: "درست نیست" })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  await auth.login(email, newPassword);
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/dashboard/security");
  await expect(form).toBeVisible();
});

test("the password-change form fits responsive widths and exposes accessible password inputs", async ({ page }, testInfo) => {
  await registerSecurityUser(page);
  await expect(page.getByRole("heading", { name: "احراز هویت چندمرحله‌ای" })).toHaveCount(0);
  await expect(page.locator("#password-requirements")).not.toContainText(/128|۱۲۸/);
  const form = page.getByRole("form", { name: "تغییر رمز عبور", exact: true });
  const current = form.getByLabel("رمز عبور فعلی", { exact: true });
  const next = form.getByLabel("رمز عبور جدید", { exact: true });
  const confirmation = form.getByLabel("تکرار رمز عبور جدید", { exact: true });

  for (const width of [1440, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(form).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `horizontal overflow at ${width}px`).toBe(true);
    if (width === 1440 || width === 390) {
      await page.screenshot({ path: testInfo.outputPath(width === 1440 ? "security-desktop.png" : "security-mobile.png"), fullPage: true });
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });

  for (const field of [current, next, confirmation]) {
    await expect(field).toBeVisible();
    await expect(field).toHaveAttribute("type", "password");
  }
  await expect(current).toHaveAttribute("autocomplete", "current-password");
  await expect(next).toHaveAttribute("autocomplete", "new-password");
  await expect(confirmation).toHaveAttribute("autocomplete", "new-password");

  await current.focus();
  await page.keyboard.type(currentPassword);
  await expect(current).toHaveValue(currentPassword);
  await page.keyboard.press("Tab");
  await expect(next).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(confirmation).toBeFocused();
  await page.keyboard.press("Tab");
  const reveal = form.getByRole("checkbox", { name: "نمایش رمزها", exact: true });
  await expect(reveal).toBeFocused();
  await page.keyboard.press("Space");
  await expect(reveal).toBeChecked();
  for (const field of [current, next, confirmation]) await expect(field).toHaveAttribute("type", "text");
  await page.keyboard.press("Space");
  await expect(reveal).not.toBeChecked();
  for (const field of [current, next, confirmation]) await expect(field).toHaveAttribute("type", "password");

  const accessibility = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const seriousViolations = accessibility.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join("; ")}`);
  expect(seriousViolations).toEqual([]);
});

test("server and network failures keep the session and allow retrying the password change", async ({ page }) => {
  await registerSecurityUser(page);
  const form = page.getByRole("form", { name: "تغییر رمز عبور", exact: true });
  const current = form.getByLabel("رمز عبور فعلی", { exact: true });
  const next = form.getByLabel("رمز عبور جدید", { exact: true });
  const confirmation = form.getByLabel("تکرار رمز عبور جدید", { exact: true });
  const submit = form.getByRole("button", { name: "تغییر رمز و خروج", exact: true });
  const serverError = "تغییر رمز موقتاً در دسترس نیست. دوباره تلاش کنید.";
  let attempts = 0;

  await page.route(`**${changePath}`, async (route) => {
    attempts += 1;
    if (attempts === 1) {
      await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: serverError }) });
    } else {
      await route.abort("failed");
    }
  });

  for (const expectedError of [serverError, "پاسخ دریافت نشد."]) {
    await current.fill(currentPassword);
    await next.fill(newPassword);
    await confirmation.fill(newPassword);
    await submit.click();
    await expect(form.getByRole("alert")).toContainText(expectedError);
    await expect(form).toHaveAttribute("aria-busy", "false");
    await expect(submit).toBeEnabled();
    for (const field of [current, next, confirmation]) await expect(field).toBeEnabled();
    await expect(page).toHaveURL(/\/dashboard\/security$/);
    expect(await (await page.request.get("/api/auth/me")).json()).toEqual({ user: { name: "Security User" } });
  }
  expect(attempts).toBe(2);
});

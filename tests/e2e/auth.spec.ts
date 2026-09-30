import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { AuthPage } from "./pages/auth.page";

test("unauthenticated visitors are redirected from the dashboard", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("a new user starts registration and reaches phone verification", async ({ page }) => {
  const auth = new AuthPage(page);
  await auth.openRegistration();
  await auth.register("CI", "User", `browser-${randomUUID()}@example.test`, `09${Math.floor(100000000 + Math.random() * 900000000)}`, "StrongPassword123");

  await expect(page.getByLabel("کد پیامک")).toBeVisible();
  await expect(page.getByText(/کد شش‌رقمی برای/)).toBeVisible();
});

test("invalid credentials show an error without leaving the login page", async ({ page }) => {
  const auth = new AuthPage(page);
  await auth.openLogin();
  await auth.login("absent@example.test", "wrong-password");

  await expect(page.getByRole("alert").filter({ hasText: "درست نیست" })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

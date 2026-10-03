import { randomInt, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { AuthPage } from "./pages/auth.page";

test("unauthenticated visitors are redirected from the dashboard", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("a new user can register and reach the dashboard", async ({ page }) => {
  const auth = new AuthPage(page);
  await auth.openRegistration();
  await auth.register("CI", "User", `09${randomInt(100_000_000, 1_000_000_000)}`, `browser-${randomUUID()}@example.test`, "StrongPassword123");

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("سفرهای من");
  await expect(page.getByRole("complementary", { name: "حساب شخصی" }).getByRole("heading", { name: "CI User", exact: true })).toBeVisible();
});

test("invalid credentials show an error without leaving the login page", async ({ page }) => {
  const auth = new AuthPage(page);
  await auth.openLogin();
  await auth.login("absent@example.test", "wrong-password");

  await expect(page.getByRole("alert").filter({ hasText: "درست نیست" })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

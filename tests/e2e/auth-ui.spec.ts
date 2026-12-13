import { expect, test } from "@playwright/test";

test("SMS is the right-hand default login method and extra copy is removed", async ({ page }) => {
  await page.goto("/login");
  const sms = page.getByRole("button", { name: "با کد پیامکی" });
  const password = page.getByRole("button", { name: "با رمز عبور" });
  await expect(sms).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("شماره موبایل")).toBeVisible();
  const smsBox = await sms.boundingBox();
  const passwordBox = await password.boundingBox();
  expect(smsBox!.x).toBeGreaterThan(passwordBox!.x);
  await expect(page.getByText(/سفر بعدی از اینجا|برای پیگیری سفرها/)).toHaveCount(0);
  await password.click();
  await expect(page.getByLabel("ایمیل یا شماره موبایل")).toBeVisible();
  await page.goto("/register");
  await expect(page.getByText(/حساب خودتان را بسازید|چند اطلاعات ضروری/)).toHaveCount(0);
  await expect(page.getByText("رمز باید حداقل ۸ کاراکتر و شامل حرف و عدد باشد.")).toBeVisible();
});

test("password strength remains sequential regardless of the first character", async ({ page }) => {
  await page.goto("/register");
  const input = page.locator('input[name="password"]');
  const segments = page.locator('span[data-on]');
  for (const [password, lit] of [["", 0], ["!ABCDEFGHIJK", 1], ["1", 1], ["Abcdefg1", 2], ["!Abcdefghij1", 3], ["1jihgfedcbA!", 3]] as const) {
    await input.fill(password);
    for (let index = 0; index < 3; index += 1) {
      await expect(segments.nth(index)).toHaveAttribute("data-on", String(index < lit));
    }
  }
});

test("WebP slideshow advances while hovered, supports selection and explicit pause", async ({ page }) => {
  await page.goto("/register");
  const slideshow = page.locator('aside[aria-label="تصاویر سفر"]');
  await expect(slideshow).toBeVisible();
  for (const img of await slideshow.locator("img").all()) {
    await expect(img).toHaveAttribute("src", /(?:istanbul-terrace|amalfi-terrace|swiss-lake-terrace)/);
  }
  const webp = await page.request.get("/auth/istanbul-terrace.webp");
  expect(webp.headers()["content-type"]).toContain("image/webp");
  await slideshow.hover();
  await expect(slideshow.getByRole("button", { name: "نمایش تصویر ساحل آمالفی" })).toHaveAttribute("aria-pressed", "true", { timeout: 15000 });
  await slideshow.getByRole("button", { name: "توقف اسلایدشو" }).click();
  await slideshow.getByRole("button", { name: "نمایش تصویر دریاچهٔ برینز" }).click();
  await expect(slideshow.getByRole("button", { name: "نمایش تصویر دریاچهٔ برینز" })).toHaveAttribute("aria-pressed", "true");
  await expect(slideshow.getByRole("button", { name: "ادامه اسلایدشو" })).toBeVisible();
});

test.describe("reduced motion preference", () => {
test.use({ reducedMotion: "reduce" });

test("pauses autoplay by default", async ({ page }) => {
  await page.goto("/register");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await page.evaluate(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
  await expect(page.locator('aside[aria-label="تصاویر سفر"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "ادامه اسلایدشو" })).toBeVisible({ timeout: 15000 });
});
});

test("registration fits a mobile screen without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/register");
  await expect(page.getByLabel("نام خانوادگی")).toBeVisible();
  await expect(page.locator('aside[aria-label="تصاویر سفر"]')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

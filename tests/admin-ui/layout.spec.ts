import { expect, test } from "@playwright/test";

async function login(page: import("@playwright/test").Page) {
  const form = await page.request.get("/admin/login");
  const csrf = (await form.text()).match(/name="csrf" value="([^"]+)"/)![1];
  await page.request.post("/admin/login", { form: { csrf, username: "uitest", password: "UI-test-only-Password-4689" } });
}

test.beforeEach(async ({ page }) => { await login(page); });

test("full-width RTL shell and right-aligned headings work across administration sections", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const pages = ["/admin", "/admin/users", "/admin/customers", "/admin/cases", "/admin/queue/deposits",
    "/admin/installments", "/admin/settings", "/admin/reports", "/admin/staff", "/admin/imports",
    "/admin/catalog/tickets?transport=flight", "/admin/catalog/trains", "/admin/catalog/hotels",
    "/admin/catalog-fields/tickets", "/admin/buses/services", "/admin/media"];
  for (const url of pages) {
    const response = await page.goto(url);
    expect(response?.status(), url).toBe(200);
    await expect(page.locator("main h1").first(), url).toBeVisible();
    const metrics = await page.evaluate(() => {
      const shell = document.querySelector(".workspace")!.getBoundingClientRect();
      const sidebar = document.querySelector(".sidebar")!.getBoundingClientRect();
      const heading = document.querySelector("main h1")!;
      return { left: shell.left, right: shell.right, sidebarRight: sidebar.right, width: innerWidth,
        headingAlignment: getComputedStyle(heading).textAlign, overflow: document.documentElement.scrollWidth > innerWidth };
    });
    expect(metrics.left, url).toBe(0);
    expect(metrics.right, url).toBe(metrics.width);
    expect(metrics.sidebarRight, url).toBe(metrics.width);
    expect(metrics.headingAlignment, url).toBe("right");
    expect(metrics.overflow, url).toBe(false);
  }
  await page.goto("/admin");
  await expect(page.locator(".module-grid")).toHaveCount(0);
  await page.screenshot({ path: "test-results/admin-redesign-desktop.png", fullPage: true });
});

test("the grouped navigation exposes the dedicated travel editors and their base data", async ({ page }) => {
  await page.goto("/admin/catalog/tickets?transport=flight");
  const travel = page.locator('[data-nav-group="travel"]');
  await expect(travel).toHaveAttribute("open", "");
  await expect(travel.getByRole("link", { name: "بلیط هواپیما", exact: true })).toHaveAttribute("aria-current", "page");
  await travel.getByRole("link", { name: "بلیط قطار", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/catalog\/trains$/);
  await page.locator('[data-nav-group="travel"]').getByRole("link", { name: "بلیط اتوبوس", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/buses\/services$/);
  const reference = page.locator('[data-nav-group="reference"]');
  await reference.locator("summary").click();
  await reference.getByRole("link", { name: "چیدمان صندلی", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/buses\/layouts$/);
  await expect(page.locator('[data-nav-group="reference"]')).toHaveAttribute("open", "");
});

test("flight fields, automatic title and live preview remain usable after the cleanup", async ({ page }) => {
  await page.goto("/admin/catalog/tickets?transport=flight");
  await expect(page.getByText("فرم متناسب با سفر شما", { exact: true })).toHaveCount(0);
  await expect(page.locator(".scope-guide")).toHaveCount(0);
  await page.locator('select[name="scope"]').first().selectOption("domestic");
  await page.locator('input[name="origin"]').fill("تهران");
  await page.locator('input[name="destination_text"]').fill("مشهد");
  const title = page.locator('input[name="title"]');
  await expect(title).toHaveAttribute("readonly", "");
  await expect(title).toHaveValue(/تهران.*مشهد/);
  await page.getByRole("checkbox", { name: "ویرایش دستی عنوان", exact: true }).check();
  await title.fill("عنوان انتخابی مدیر");
  await page.locator('input[name="origin"]').fill("اصفهان");
  await expect(title).toHaveValue("عنوان انتخابی مدیر");
  await expect(page.locator('[data-editor-section="identity"] [data-preview-origin]')).toHaveText("اصفهان");
  await expect(page.getByRole("button", { name: "ذخیره محتوا", exact: true })).toBeVisible();
});

test("mobile navigation opens, traps keyboard focus, closes and leaves pages without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/users");
  const toggle = page.getByRole("button", { name: "نمایش منوی مدیریت", exact: true });
  await expect(page.locator(".sidebar")).toHaveAttribute("inert", "");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".sidebar")).not.toHaveAttribute("inert", "");
  await expect(page.locator("main")).toHaveAttribute("inert", "");
  await page.locator(".sidebar-close").focus();
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator(".menu-backdrop")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();
  await expect(page.locator("main")).not.toHaveAttribute("inert", "");
  await expect(page.locator(".sidebar")).toHaveAttribute("inert", "");
  await page.getByRole("radio", { name: "سابقهٔ ورود", exact: true }).check();
  await expect(page.locator("#users-results tbody tr")).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/admin-redesign-mobile.png", fullPage: true });
});

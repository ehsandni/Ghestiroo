import { mockHomeStaySearch } from "./helpers/home-search-data";
import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

function requestGate() {
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  return { wait, release };
}

test("service loading replaces empty inputs, respects reduced motion and can retry", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const first = requestGate();
  let attempts = 0;
  await page.route("**/api/home/search?service=visa", async route => {
    if (++attempts === 1) {
      await first.wait;
      return route.fulfill({ status: 400, json: { error: "خطا" } });
    }
    await route.fulfill({ json: { visa: { countries: [], types: [] } } });
  });
  await page.goto("/home?service=visa", { waitUntil: "domcontentloaded" });
  const panel = page.getByRole("tabpanel");
  try {
    await expect(panel.getByRole("status")).toContainText("ویزا");
    await expect(panel.locator(".load-fields i").last()).toHaveCSS("animation-name", "none");
    await expect(panel.getByRole("button", { name: "جست‌وجوی ویزا" })).toHaveCount(0);
  } finally { first.release(); }
  await panel.getByRole("button", { name: "تلاش دوباره" }).click();
  await expect(panel.getByRole("button", { name: "جست‌وجوی ویزا" })).toBeVisible();
  await expect(panel).toHaveAttribute("aria-busy", "false");
  await expect(panel.getByRole("alert")).toHaveCount(0);
});

test("only the submitted search stays busy until navigation commits", async ({ page }) => {
  const request = requestGate();
  await page.route("**/tours?view=all**", async route => {
    await request.wait;
    await route.continue();
  });
  await page.goto("/home?service=tour", { waitUntil: "domcontentloaded" });
  const button = page.locator('[data-service-search="tour"] button[type=submit]:visible');
  try {
    await button.tap();
    await expect(page.locator(".route-feedback span")).toBeVisible();
    await expect(page.locator("[data-search-pending]")).toHaveCount(1);
    await expect(button).toHaveCSS("cursor", "progress");
  } finally { request.release(); }
  await expect(page).toHaveURL(/\/tours\?view=all/);
  await expect(page.locator(".route-feedback span, [data-search-pending]")).toHaveCount(0);
});

test.beforeEach(async ({ page }) => { await mockHomeStaySearch(page); });

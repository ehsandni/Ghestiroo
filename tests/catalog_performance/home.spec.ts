import { test, expect } from "@playwright/test";

const backend = "http://127.0.0.1:34571";
test.beforeEach(async ({ request }) => { await request.get(`${backend}/__reset`); });
test.afterEach(async ({ request }) => { await request.get(`${backend}/__release`); });

test("home stays interactive while tour inventory is blocked, and loads controls on selection", async ({ page, request }) => {
  await page.goto("/home", { waitUntil: "domcontentloaded", timeout: 12000 });
  await expect(page.getByRole("tab", { name: "تور", exact: true })).toBeVisible();
  await expect(page.getByRole("form", { name: "جست‌وجوی تور خارجی", exact: true })).toBeVisible();
  await expect.poll(async () => (await (await request.get(`${backend}/__requests`)).json())
    .includes("/internal/catalog/tours")).toBe(true);
  const initial: string[] = await (await request.get(`${backend}/__requests`)).json();
  expect(initial).toContain("/internal/home-search/tour");
  for (const path of ["/internal/hotels", "/internal/trains", "/internal/buses/catalog", "/internal/home-search/hotel"])
    expect(initial).not.toContain(path);

  await page.getByRole("tab", { name: "هتل", exact: true }).click();
  await expect(page.getByRole("region", { name: "انتخاب مقصد و اقامت", exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "تور", exact: true }).click();
  await expect(page.getByRole("form", { name: "جست‌وجوی تور خارجی", exact: true })).toBeVisible();
  const after: string[] = await (await request.get(`${backend}/__requests`)).json();
  expect(after.filter(p => p === "/internal/home-search/tour")).toHaveLength(1);
  expect(after).toContain("/internal/home-search/hotel");
});

test("failed search metadata can be retried without blocking other tabs", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/home/search?service=tour", async route => {
    attempts++;
    if (attempts === 1) return route.fulfill({ status: 503, json: { error: "آزمون خطای موقت" } });
    return route.fulfill({ json: { tour: { today: "2030-01-10", unavailable: false,
      optionsByScope: { international: { destinations: ["استانبول"], origins: ["تهران"], carriers: [] },
        domestic: { destinations: [], origins: [], carriers: [] } } } } });
  });
  await page.goto("/home", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("alert").filter({ hasText: "آزمون خطای موقت" })).toBeVisible();
  await page.getByRole("button", { name: "تلاش دوباره", exact: true }).click();
  await expect(page.getByRole("form", { name: "جست‌وجوی تور خارجی", exact: true })).toBeVisible();
  expect(attempts).toBe(2);
  await page.getByRole("tab", { name: "هتل", exact: true }).click();
  await expect(page.getByRole("region", { name: "انتخاب مقصد و اقامت", exact: true })).toBeVisible();
});

test("a stalled request times out and can be retried", async ({ page }) => {
  await page.clock.install();
  let attempts = 0;
  await page.route("**/api/home/search?service=tour", async route => {
    attempts++;
    if (attempts === 1) return; // Intentionally leave this request pending.
    return route.fulfill({ json: { tour: { today: "2030-01-10", unavailable: false,
      optionsByScope: { international: { destinations: [], origins: [], carriers: [] },
        domestic: { destinations: [], origins: [], carriers: [] } } } } });
  });
  await page.goto("/home", { waitUntil: "domcontentloaded" });
  await expect.poll(() => attempts).toBe(1);
  await page.clock.fastForward(12001);
  await expect(page.getByRole("alert").filter({ hasText: "بیش از حد طول کشید" })).toBeVisible();
  await page.getByRole("button", { name: "تلاش دوباره", exact: true }).click();
  await expect(page.getByRole("form", { name: "جست‌وجوی تور خارجی", exact: true })).toBeVisible();
  expect(attempts).toBe(2);
});

test("switching tabs cancels pending controls without leaking an error", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/home/search?service=tour", async route => {
    attempts++;
    if (attempts === 1) return;
    return route.continue();
  });
  await page.goto("/home", { waitUntil: "domcontentloaded" });
  await expect.poll(() => attempts).toBe(1);
  await page.getByRole("tab", { name: "هتل", exact: true }).click();
  await expect(page.getByRole("region", { name: "انتخاب مقصد و اقامت", exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "تور", exact: true }).click();
  await expect(page.getByRole("form", { name: "جست‌وجوی تور خارجی", exact: true })).toBeVisible();
  expect(attempts).toBe(2);
  await expect(page.getByRole("tabpanel").getByRole("alert")).toHaveCount(0);
});

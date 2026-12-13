import { recordPath } from "../../lib/readable-record-path";
import { test, expect } from "@playwright/test";

test("serves a crawlable robots file and a sitemap of real canonical pages", async ({ request }) => {
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(robots.headers()["content-type"]).toContain("text/plain");
  expect(await robots.text()).toContain("Allow: /api/catalog/media/");
  expect(await robots.text()).toContain("Sitemap: https://ghestiroo.ir/sitemap.xml");
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  expect(sitemap.headers()["content-type"]).toContain("xml");
  const xml = await sitemap.text();
  expect(xml).toContain(`<loc>https://ghestiroo.ir${recordPath("hotels","hotel-369","هتل آزمون 369")}</loc>`);
  expect(xml).toContain("<loc>https://ghestiroo.ir/home</loc>");
  expect(xml).not.toMatch(/localhost|www\.ghestiroo|\/login|\/concept|\/privacy|<lastmod>/);
});

test("redirects www permanently while preserving nested paths and queries", async ({ request }) => {
  const response = await request.get("/hotels/hotel-0?date=2030-02-01&travelers=2", { headers: { Host: "www.ghestiroo.ir" }, maxRedirects: 0 });
  expect(response.status()).toBe(308);
  expect(response.headers().location).toBe("https://ghestiroo.ir/hotels/hotel-0?date=2030-02-01&travelers=2");
});

test("applies noindex headers to private and prototype pages only", async ({ request }) => {
  for (const path of ["/login", "/register", "/forgot-password", "/reset-password", "/concept", "/concept/luxury-minimal", "/search-box-preview/home", "/privacy", "/dashboard", "/trains/passengers"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.headers()["x-robots-tag"], path).toContain("noindex");
  }
  const response = await request.get("/home");
  expect(response.headers()["x-robots-tag"]).toBeUndefined();
  expect(await response.text()).toContain('rel="canonical" href="https://ghestiroo.ir/home"');
});

test("does not serialize unused rates or other hotel details on the listing", async ({ request }) => {
  const response = await request.get("/hotels");
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).not.toContain("linked-ratelinked-rate");
  expect(html).not.toContain("توضیحات کامل هتل");
  expect(Buffer.byteLength(html)).toBeLessThan(850000);
  expect(html).toContain('rel="canonical" href="https://ghestiroo.ir/hotels"');
  expect(html).toContain("هتل‌های داخلی و خارجی");
});

test("preserves the selected hotel's full details and generates its own metadata", async ({ request }) => {
  const response = await request.get("/hotels/hotel-0");
  const html = await response.text();
  expect(response.status()).toBe(200);
  expect(html).toContain("<title>هتل آزمون 0 | قسطی روو</title>");
  expect(html).toContain("توضیحات کامل هتل");
  expect(html).not.toContain('data-dgst=');
  expect(html).not.toContain("هتل آزمون 369");
  expect(html).toContain(`rel="canonical" href="https://ghestiroo.ir${recordPath("hotels","hotel-0","هتل آزمون 0")}"`);
  const filtered = await request.get("/hotels?months=6&rooms=1&travelers=2");
  expect(await filtered.text()).toContain('name="robots" content="noindex, follow"');
});

test("hotel discovery remains usable after hydration and scope changes", async ({ page }) => {
  await page.goto("/hotels");
  await expect(page.getByRole("heading", { level: 1, name: "هتل‌های داخلی و خارجی" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "هتل‌های کدام شهر را ببینیم؟" })).toBeVisible();
  await page.goto("/hotels?scope=international");
  await expect(page).toHaveURL(/scope=international/);
  await expect(page.getByRole("heading", { name: "هتل‌های کدام شهر را ببینیم؟" })).toBeVisible();
  await page.goto("/hotels?scope=domestic");
  await expect(page).toHaveURL(/scope=domestic/);
  await expect(page.getByRole("heading", { name: "هتل‌های کدام شهر را ببینیم؟" })).toBeVisible();
});
